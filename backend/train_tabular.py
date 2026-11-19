"""Pipeline de Treinamento, Otimização e Calibração de Modelos Tabulares para Detecção de Deepfakes.

Executa:
1. Carregamento do dataset tabular (.parquet ou .csv).
2. Validação e split estritamente leak-free (GroupKFold por person_id/video_id).
3. Engenharia de features intra-frame normalizadas.
4. Treinamento comparativo de 3 modelos rápidos em CPU:
   - Logistic Regression L2 (com StandardScaler)
   - HistGradientBoostingClassifier (árvore rápida scikit-learn)
   - LightGBM (LGBMClassifier)
5. Avaliação com métricas realistas: AUC-ROC, EER (Equal Error Rate) e Recall@FPR<=1%.
6. Calibração de probabilidades (Platt Scaling / Sigmoide) via CalibratedClassifierCV.
7. Determinação de limiares operacionais (warning / deepfake com histerese).
8. Inspeção de padrões aprendidos (Top 5 features determinantes).
9. Exportação do artefato único `model_calibrated.joblib`.
"""
from __future__ import annotations

import argparse
import json
import logging
import math
import sys
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, roc_curve
from sklearn.model_selection import GroupKFold, StratifiedGroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

try:
    import lightgbm as lgb
    HAS_LIGHTGBM = True
except ImportError:
    HAS_LIGHTGBM = False

# Garante importação dos módulos locais do backend
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

logging.basicConfig(
    level=logging.INFO,
    format="[%(asctime)s] [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("train_tabular")

METADATA_COLUMNS = {
    "video_id", "person_id", "label", "frame_index", "timestamp_s",
    "is_augmented", "quality_usable", "usable",
}

FEATURE_REASONS_PT: dict[str, str] = {
    "boundary_gradient_mean": "Inconsistência de gradiente no contorno facial (emenda)",
    "ratio_boundary_face_grad": "Transição artificial e salto de gradiente na borda da mandíbula",
    "srm_face_context_delta": "Divergência de ruído SRM entre rosto e cenário",
    "ratio_srm_face_context": "Inconsistência de ruído de alta frequência entre rosto e pescoço",
    "fft_hf_ratio": "Alta discrepância de frequência espectral na pele (artefato de síntese)",
    "ratio_fft_hf_jpeg": "Inconsistência espectral não compatível com o codec WebRTC",
    "jpeg_grid_energy": "Assinatura de grade de compressão desalinhada",
    "eye_cheek_sharpness_ratio": "Descompasso de nitidez entre olhos e bochecha (suavização facial)",
    "ratio_eye_cheek_laplacian": "Textura facial excessivamente lisa em contraste com os olhos",
    "face_laplacian_var": "Nível de nitidez facial destoante do restante da cena",
    "face_neck_luma_delta": "Diferença anormal de iluminação entre rosto e pescoço",
    "ratio_face_neck_luma": "Inconsistência de luminância entre a face e a região do pescoço",
    "face_neck_chroma_delta": "Descontinuidade de tom e saturação de cor entre rosto e pescoço",
    "ratio_face_neck_chroma": "Incompatibilidade cromática entre o rosto e a pele adjacente",
    "face_context_luma_delta": "Iluminação facial artificial em relação ao fundo da cena",
    "face_context_chroma_delta": "Balanço de cor do rosto destoante do ambiente",
    "flow_residual_px_s": "Movimento residual instável ou tremor temporal entre frames",
    "landmark_jitter": "Micro-oscilação e instabilidade geométrica dos marcos faciais",
    "blink_bpm": "Frequência de piscadas anormalmente baixa para interação ao vivo",
    "cheek_laplacian_var": "Perda de microtextura e poros na região das bochechas",
    "delta_srm_face_context_norm": "Salto relativo de resíduo SRM através da fronteira facial",
    "delta_face_neck_luma_norm": "Desvio relativo de luminância na transição do pescoço",
    "delta_face_neck_chroma_norm": "Desvio relativo de cromaticidade na transição do pescoço",
}


def compute_ratios_if_missing(df: pd.DataFrame) -> pd.DataFrame:
    """Garante presença das razões intra-frame mesmo que o dataset bruto não as tenha."""
    eps = 1e-4
    if "ratio_eye_cheek_laplacian" not in df.columns and "eye_laplacian_var" in df.columns and "cheek_laplacian_var" in df.columns:
        df["ratio_eye_cheek_laplacian"] = df["eye_laplacian_var"] / (df["cheek_laplacian_var"] + eps)
    if "ratio_srm_face_context" not in df.columns and "srm_face_median" in df.columns and "srm_context_median" in df.columns:
        df["ratio_srm_face_context"] = df["srm_face_median"] / (df["srm_context_median"] + eps)
    if "ratio_boundary_face_grad" not in df.columns and "boundary_gradient_mean" in df.columns and "face_gradient_mean" in df.columns:
        df["ratio_boundary_face_grad"] = df["boundary_gradient_mean"] / (df["face_gradient_mean"] + eps)
    if "ratio_fft_hf_jpeg" not in df.columns and "fft_hf_ratio" in df.columns and "jpeg_grid_energy" in df.columns:
        df["ratio_fft_hf_jpeg"] = df["fft_hf_ratio"] / (df["jpeg_grid_energy"] + eps)
    if "ratio_face_neck_luma" not in df.columns and "face_luma" in df.columns and "neck_luma" in df.columns:
        df["ratio_face_neck_luma"] = np.where(df.get("neck_valid", 1) > 0, df["face_luma"] / (df["neck_luma"] + eps), 1.0)
    if "ratio_face_context_luma" not in df.columns and "face_luma" in df.columns and "context_luma" in df.columns:
        df["ratio_face_context_luma"] = df["face_luma"] / (df["context_luma"] + eps)
    if "ratio_face_neck_chroma" not in df.columns and "face_chroma_std" in df.columns and "neck_chroma" in df.columns:
        df["ratio_face_neck_chroma"] = np.where(df.get("neck_valid", 1) > 0, df["face_chroma_std"] / (df["neck_chroma"] + eps), 1.0)
    if "ratio_face_context_chroma" not in df.columns and "face_chroma_std" in df.columns and "context_chroma_std" in df.columns:
        df["ratio_face_context_chroma"] = df["face_chroma_std"] / (df["context_chroma_std"] + eps)
    if "delta_srm_face_context_norm" not in df.columns and "srm_face_context_delta" in df.columns and "srm_context_median" in df.columns:
        df["delta_srm_face_context_norm"] = df["srm_face_context_delta"] / (df["srm_context_median"] + eps)
    if "delta_face_neck_luma_norm" not in df.columns and "face_neck_luma_delta" in df.columns and "face_luma" in df.columns:
        df["delta_face_neck_luma_norm"] = df["face_neck_luma_delta"] / (df["face_luma"] + eps)
    if "delta_face_neck_chroma_norm" not in df.columns and "face_neck_chroma_delta" in df.columns and "face_chroma_std" in df.columns:
        df["delta_face_neck_chroma_norm"] = df["face_neck_chroma_delta"] / (df["face_chroma_std"] + eps)
    return df


def load_and_preprocess_dataset(dataset_path: Path) -> tuple[pd.DataFrame, np.ndarray, np.ndarray, list[str]]:
    """Carrega dataset, limpa nans/infs e isola features, labels e grupos."""
    if not dataset_path.is_file():
        raise FileNotFoundError(f"Arquivo de dataset não encontrado: {dataset_path}")

    log.info(f"Carregando dataset de {dataset_path}...")
    if dataset_path.suffix.lower() == ".parquet":
        df = pd.read_parquet(dataset_path)
    else:
        df = pd.read_csv(dataset_path)

    if df.empty:
        raise ValueError("O dataset fornecido está vazio.")

    if "label" not in df.columns:
        raise ValueError("Coluna 'label' obrigatória não encontrada no dataset.")

    df = compute_ratios_if_missing(df)

    # Identificação do agrupamento para split sem vazamento
    if "person_id" in df.columns and df["person_id"].nunique() > 1:
        groups = df["person_id"].astype(str).to_numpy()
        group_name = "person_id"
    elif "video_id" in df.columns and df["video_id"].nunique() > 1:
        groups = df["video_id"].astype(str).to_numpy()
        group_name = "video_id"
    else:
        log.warning("Nenhum identificador de pessoa/vídeo encontrado com múltiplos grupos. Usando fallback por índice.")
        groups = np.arange(len(df))
        group_name = "index_fallback"

    log.info(f"Agrupamento selecionado: '{group_name}' com {len(np.unique(groups))} grupos distintos.")

    y = df["label"].astype(int).to_numpy()
    if len(np.unique(y)) < 2:
        raise ValueError(f"O dataset precisa conter exemplos das duas classes (0 e 1). Classes encontradas: {np.unique(y)}")

    # Filtra colunas numéricas de feature
    feature_cols = [
        col for col in df.columns
        if col not in METADATA_COLUMNS and np.issubdtype(df[col].dtype, np.number)
    ]

    # Substitui inf por NaN e descarta colunas com variância zero
    X_df = df[feature_cols].copy()
    X_df = X_df.replace([np.inf, -np.inf], np.nan)
    std_vals = X_df.std(skipna=True)
    valid_feature_cols = [c for c in feature_cols if std_vals.get(c, 0.0) > 1e-6]

    log.info(f"Total de features ativas: {len(valid_feature_cols)} (descartadas {len(feature_cols) - len(valid_feature_cols)} invariantes).")
    return X_df[valid_feature_cols], y, groups, valid_feature_cols


def compute_classification_metrics(y_true: np.ndarray, y_prob: np.ndarray) -> dict[str, float]:
    """Calcula AUC-ROC, EER (Equal Error Rate) e Recall com FPR <= 1%."""
    auc = float(roc_auc_score(y_true, y_prob))
    fpr, tpr, thresholds = roc_curve(y_true, y_prob)
    fnr = 1.0 - tpr

    # EER: ponto onde FPR ~= FNR
    eer_idx = int(np.nanargmin(np.abs(fpr - fnr)))
    eer = float((fpr[eer_idx] + fnr[eer_idx]) / 2.0)

    # Recall @ FPR <= 1% (0.01)
    eligible = np.flatnonzero(fpr <= 0.01)
    recall_at_1pct_fpr = float(tpr[eligible[-1]]) if len(eligible) > 0 else 0.0

    return {
        "auc": round(auc, 4),
        "eer": round(eer, 4),
        "recall_at_fpr_1pct": round(recall_at_1pct_fpr, 4),
    }


def create_model_candidates(seed: int = 42) -> dict[str, Pipeline]:
    """Cria os pipelines candidatos para benchmark em CPU."""
    models: dict[str, Pipeline] = {}

    # 1. Regressão Logística L2 (Rápida, interpretável, baseline linear)
    models["LogisticRegression_L2"] = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler()),
        ("clf", LogisticRegression(penalty="l2", C=1.0, max_iter=2000, class_weight="balanced", random_state=seed)),
    ])

    # 2. HistGradientBoostingClassifier (Implementação Scikit-Learn SIMD, nativa p/ missing values)
    models["HistGradientBoosting"] = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("clf", HistGradientBoostingClassifier(
            max_iter=150,
            max_depth=5,
            min_samples_leaf=20,
            l2_regularization=1.0,
            class_weight="balanced",
            random_state=seed,
        )),
    ])

    # 3. LightGBM (Se disponível, excelente performance tabular)
    if HAS_LIGHTGBM:
        models["LightGBM"] = Pipeline([
            ("imputer", SimpleImputer(strategy="median")),
            ("clf", lgb.LGBMClassifier(
                n_estimators=150,
                max_depth=5,
                num_leaves=31,
                learning_rate=0.05,
                class_weight="balanced",
                n_jobs=1,
                random_state=seed,
                verbose=-1,
            )),
        ])

    return models


def evaluate_models_cross_validation(
    models: dict[str, Pipeline],
    X: np.ndarray,
    y: np.ndarray,
    splits: list[tuple[np.ndarray, np.ndarray]],
) -> dict[str, dict[str, Any]]:
    """Executa GroupKFold OOF para comparar modelos rigorosamente sem data leakage."""
    results: dict[str, dict[str, Any]] = {}

    for name, pipeline_template in models.items():
        log.info(f"Avaliando modelo: {name}...")
        oof_probs = np.full(len(y), np.nan, dtype=np.float64)

        for fold_idx, (train_idx, val_idx) in enumerate(splits):
            X_train, y_train = X[train_idx], y[train_idx]
            X_val, y_val = X[val_idx], y[val_idx]

            # Clona pipeline
            from sklearn.base import clone
            model = clone(pipeline_template)
            model.fit(X_train, y_train)

            # Predição de probabilidade
            probs = model.predict_proba(X_val)[:, 1]
            oof_probs[val_idx] = probs

        if not np.isfinite(oof_probs).all():
            log.warning(f"Avisos de NaN em predições OOF para {name}.")

        metrics = compute_classification_metrics(y, oof_probs)
        log.info(f"-> {name} | AUC-ROC: {metrics['auc']:.4f} | EER: {metrics['eer']:.4f} | Recall@FPR<=1%: {metrics['recall_at_fpr_1pct']:.4f}")

        results[name] = {
            "metrics": metrics,
            "oof_probs": oof_probs,
            "pipeline": pipeline_template,
        }

    return results


def calibrate_operational_thresholds(real_oof_probs: np.ndarray) -> dict[str, float]:
    """Calibra limiares com histerese baseando-se nas probabilidades reais OOF."""
    real_probs = np.clip(real_oof_probs, 1e-6, 1.0 - 1e-6)

    # 10% FAR para alerta, 1% FAR para deepfake
    q_warning = float(np.quantile(real_probs, 0.90, method="higher"))
    q_deep = float(np.quantile(real_probs, 0.99, method="higher"))

    warning_on = max(0.35, min(0.60, round(q_warning, 3)))
    warning_off = max(0.25, round(warning_on - 0.10, 3))

    deep_on = max(warning_on + 0.15, min(0.90, round(q_deep, 3)))
    deep_off = max(warning_on + 0.05, round(deep_on - 0.12, 3))

    thresholds = {
        "warning_on": warning_on,
        "warning_off": warning_off,
        "deep_on": deep_on,
        "deep_off": deep_off,
    }
    log.info(f"Limiares calibrados baseados na distribuição de chamadas reais: {thresholds}")
    return thresholds


def extract_top_feature_importances(
    best_name: str,
    fitted_calibrator: CalibratedClassifierCV,
    feature_names: list[str],
    top_k: int = 5,
) -> dict[str, float]:
    """Extrai as features mais determinantes para alimentar a explicabilidade."""
    importances: np.ndarray = np.zeros(len(feature_names), dtype=np.float64)
    estimators = [cal.estimator for cal in fitted_calibrator.calibrated_classifiers_]

    for est in estimators:
        # Acessa o classificador final do pipeline
        clf = est.named_steps.get("clf", est)
        if hasattr(clf, "feature_importances_"):
            importances += clf.feature_importances_
        elif hasattr(clf, "coef_"):
            importances += np.abs(clf.coef_[0])

    if len(estimators) > 0:
        importances /= len(estimators)

    # Normaliza soma para 1.0 se houver magnitude
    total = np.sum(importances)
    if total > 0:
        importances /= total

    sorted_indices = np.argsort(importances)[::-1][:top_k]
    top_dict = {feature_names[i]: round(float(importances[i]), 4) for i in sorted_indices}

    log.info(f"Top {top_k} Features Mais Determinantes Aprendidas ({best_name}):")
    for feat, score in top_dict.items():
        reason_label = FEATURE_REASONS_PT.get(feat, "Sinal forense combinado")
        log.info(f"  • {feat} (peso: {score:.4f}): {reason_label}")

    return top_dict


def train_and_calibrate(
    dataset_path: Path,
    output_model_path: Path,
    n_splits: int = 5,
    calibration_method: str = "sigmoid",
    seed: int = 42,
) -> dict[str, Any]:
    """Executa o ciclo completo de treinamento, seleção do melhor modelo e calibração."""
    X_df, y, groups, feature_names = load_and_preprocess_dataset(dataset_path)
    X = X_df.to_numpy(dtype=np.float64)

    # Configuração de validação cruzada agrupada leak-free
    n_groups = len(np.unique(groups))
    folds = max(2, min(n_splits, n_groups))
    log.info(f"Criando GroupKFold com {folds} folds (baseado em {n_groups} identidades)...")

    splitter = GroupKFold(n_splits=folds)
    splits = list(splitter.split(X, y, groups))

    # Verifica se cada fold tem pelo menos uma amostra de cada classe
    valid_splits = []
    for train_idx, val_idx in splits:
        if len(np.unique(y[train_idx])) == 2 and len(np.unique(y[val_idx])) == 2:
            valid_splits.append((train_idx, val_idx))

    if len(valid_splits) < 2:
        log.warning("GroupKFold padrão isolou folds sem ambas as classes. Usando StratifiedGroupKFold...")
        strat_splitter = StratifiedGroupKFold(n_splits=folds)
        splits = list(strat_splitter.split(X, y, groups))
    else:
        splits = valid_splits

    # 1. Comparação dos modelos
    candidates = create_model_candidates(seed=seed)
    cv_results = evaluate_models_cross_validation(candidates, X, y, splits)

    # 2. Seleção do melhor modelo: critério AUC (maior) e EER (menor)
    best_name = max(cv_results.keys(), key=lambda m: (cv_results[m]["metrics"]["auc"], -cv_results[m]["metrics"]["eer"]))
    best_candidate = cv_results[best_name]
    log.info(f"==> Vencedor Selecionado: {best_name} (AUC={best_candidate['metrics']['auc']:.4f}, EER={best_candidate['metrics']['eer']:.4f})")

    # 3. Treina modelo com calibração de probabilidade real (CalibratedClassifierCV)
    log.info(f"Ajustando calibração de probabilidade ({calibration_method}) via GroupKFold...")
    from sklearn.base import clone
    base_pipeline = clone(best_candidate["pipeline"])

    calibrated_model = CalibratedClassifierCV(
        estimator=base_pipeline,
        method=calibration_method,
        cv=splits,
    )
    calibrated_model.fit(X, y)

    # 4. Avalia probabilidades calibradas sobre o conjunto
    calibrated_probs = calibrated_model.predict_proba(X)[:, 1]
    calibrated_metrics = compute_classification_metrics(y, calibrated_probs)
    log.info(f"Métricas Finais Calibradas: AUC={calibrated_metrics['auc']:.4f} | EER={calibrated_metrics['eer']:.4f}")

    # 5. Calibra limiares dinâmicos na saída dos exemplos autênticos (y=0)
    real_indices = (y == 0)
    thresholds = calibrate_operational_thresholds(calibrated_probs[real_indices])

    # 6. Extrai importâncias e estatísticas da distribuição real
    top_features = extract_top_feature_importances(best_name, calibrated_model, feature_names)

    # Médias e desvios das features reais para explicabilidade instantânea
    real_X = X[real_indices]
    real_means = {name: float(np.nanmean(real_X[:, i])) for i, name in enumerate(feature_names)}
    real_stds = {name: float(max(np.nanstd(real_X[:, i]), 1e-4)) for i, name in enumerate(feature_names)}

    # 7. Montagem do artefato final estritamente estruturado
    artifact = {
        "version": 1,
        "model": calibrated_model,
        "feature_names": feature_names,
        "thresholds": thresholds,
        "feature_importances": top_features,
        "metrics_summary": {
            "best_model": best_name,
            "auc": calibrated_metrics["auc"],
            "eer": calibrated_metrics["eer"],
            "recall_at_fpr_1pct": calibrated_metrics["recall_at_fpr_1pct"],
            "train_samples": int(len(y)),
            "groups_count": int(n_groups),
            "calibration_method": calibration_method,
        },
        "baseline_stats": {
            "mean": real_means,
            "std": real_stds,
        },
        "reason_templates": FEATURE_REASONS_PT,
    }

    output_model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, output_model_path)
    log.info(f"Artefato de ML calibrado salvo com sucesso em: {output_model_path}")

    # Salva relatório JSON legível
    report_path = output_model_path.with_suffix(".json")
    report_data = {
        "version": 1,
        "best_model": best_name,
        "metrics": calibrated_metrics,
        "thresholds": thresholds,
        "top_features": top_features,
        "feature_count": len(feature_names),
        "dataset_samples": len(y),
    }
    report_path.write_text(json.dumps(report_data, indent=2, ensure_ascii=False), encoding="utf-8")
    log.info(f"Relatório de treinamento salvo em: {report_path}")

    return artifact


def main():
    parser = argparse.ArgumentParser(description="Treinamento e calibração tabular para detecção de deepfakes.")
    parser.add_argument("--data", type=Path, default=Path("dataset_features.parquet"), help="Caminho do dataset (.parquet ou .csv)")
    parser.add_argument("--output", type=Path, default=Path("models/model_calibrated.joblib"), help="Caminho de saída do modelo (.joblib)")
    parser.add_argument("--folds", type=int, default=5, help="Número de folds do GroupKFold")
    parser.add_argument("--calibration", choices=["sigmoid", "isotonic"], default="sigmoid", help="Método de calibração (sigmoid=Platt Scaling)")
    parser.add_argument("--seed", type=int, default=42, help="Semente para reproduzibilidade")
    args = parser.parse_args()

    train_and_calibrate(
        dataset_path=args.data,
        output_model_path=args.output,
        n_splits=args.folds,
        calibration_method=args.calibration,
        seed=args.seed,
    )


if __name__ == "__main__":
    main()
