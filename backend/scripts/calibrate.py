"""Treina modelo leve com GroupKFold e calibração Platt em predições out-of-fold.

Entrada: dados/{real,fake}/ contendo recortes de rosto (JPEG/PNG) ou vídeos de
recortes. Um sidecar opcional mesmo_nome.json pode conter polígonos landmarks.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2
import joblib
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import roc_auc_score

from analyzers.config import SETTINGS
from analyzers.imaging import extract_heatmap
from scripts.dataset import iter_dataset


def calibrate_thresholds(real_probabilities: np.ndarray, warning_far: float,
                         warning_release_far: float, deep_far: float,
                         deep_release_far: float) -> dict[str, float]:
    """Limiares calculados das probabilidades reais OOF; FARs vêm dos argumentos."""
    if not 0 < deep_far < deep_release_far < warning_far < warning_release_far < 1:
        raise ValueError("Exija 0 < deep_far < deep_release_far < warning_far < warning_release_far < 1")
    q = lambda far: float(np.quantile(real_probabilities, 1.0 - far, method="higher"))
    warning_on = q(warning_far)
    warning_off = q(warning_release_far)
    deep_on = max(q(deep_far), warning_on)
    deep_off = max(q(deep_release_far), warning_off)
    deep_off = min(deep_off, deep_on)
    warning_off = min(warning_off, warning_on)
    return {"warning_on": warning_on, "warning_off": warning_off,
            "deep_on": deep_on, "deep_off": deep_off}


def rolling_probability(probabilities: np.ndarray, groups: np.ndarray, window: int) -> np.ndarray:
    """Agrega logits em janela por vídeo; grupos nunca compartilham histórico."""
    result = np.empty_like(probabilities, dtype=np.float64)
    history: dict[str, list[float]] = {}
    for i, (probability, group) in enumerate(zip(probabilities, groups)):
        values = history.setdefault(str(group), [])
        values.append(float(np.clip(probability, 1e-5, 1 - 1e-5)))
        del values[:-window]
        logits = np.log(np.asarray(values) / (1 - np.asarray(values)))
        mean = float(np.mean(logits))
        result[i] = 1 / (1 + np.exp(-mean))
    return result


def train_localizer(root: Path, folds: int) -> dict | None:
    """Treina classificador por célula só com sidecars fake contendo mask: caminho."""
    samples: list[np.ndarray] = []
    labels: list[np.ndarray] = []
    groups: list[str] = []
    names = ["blur", "seam", "texture", "srm_frequency", "color_light", "temporal"]
    for path in sorted((root / "fake").rglob("*")):
        if path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp", ".bmp"}:
            continue
        sidecar_path = path.with_suffix(".json")
        if not sidecar_path.is_file():
            continue
        sidecar = json.loads(sidecar_path.read_text(encoding="utf-8"))
        mask_ref = sidecar.get("mask")
        if not isinstance(mask_ref, str):
            continue
        image = cv2.imread(str(path), cv2.IMREAD_COLOR)
        mask_path = Path(mask_ref)
        mask = cv2.imread(str(mask_path if mask_path.is_absolute() else sidecar_path.parent / mask_path),
                          cv2.IMREAD_GRAYSCALE)
        if image is None or mask is None:
            continue
        local = extract_heatmap(image, sidecar.get("landmarks"))
        x = np.column_stack([np.asarray(local["signals"][name]).ravel() for name in names])
        target = cv2.resize(mask, (local["size"], local["size"]), interpolation=cv2.INTER_AREA).ravel() >= 128
        if target.any() and (~target).any():
            samples.append(x); labels.append(target.astype(np.int32))
            relative_group = str(path.parent.relative_to(root / "fake"))
            groups.extend([path.stem if relative_group == "." else relative_group] * len(target))
    if not samples:
        return None
    x = np.vstack(samples); y = np.concatenate(labels); group_array = np.asarray(groups)
    n_splits = min(folds, len(np.unique(group_array)))
    if n_splits < 2 or set(np.unique(y)) != {0, 1}:
        raise ValueError("Localização supervisionada exige máscaras e dois grupos com células positivas e negativas.")
    oof = np.full(len(y), np.nan)
    for train, valid in GroupKFold(n_splits=n_splits).split(x, y, group_array):
        if len(np.unique(y[train])) < 2:
            raise ValueError("Cada fold do localizador precisa de células positivas e negativas no treino.")
        fold_model = Pipeline([("scale", StandardScaler()),
                               ("logistic", LogisticRegression(max_iter=2000, class_weight="balanced"))])
        fold_model.fit(x[train], y[train])
        oof[valid] = fold_model.decision_function(x[valid])
    calibrator = LogisticRegression(max_iter=2000).fit(oof.reshape(-1, 1), y)
    model = Pipeline([("scale", StandardScaler()),
                      ("logistic", LogisticRegression(max_iter=2000, class_weight="balanced"))]).fit(x, y)
    return {"feature_names": names, "model": model, "calibrator": calibrator,
            "metadata": {"images_with_masks": len(samples), "groups": int(len(np.unique(group_array)),),
                         "group_folds": n_splits, "calibration": "Platt OOF"}}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path, help="Raiz contendo real/ e fake/")
    parser.add_argument("--output", type=Path, default=Path("models/deepfake_calibrated.joblib"))
    parser.add_argument("--folds", type=int, default=5)
    parser.add_argument("--sample-every-s", type=float, default=1.0)
    parser.add_argument("--warning-far", type=float, default=0.10)
    parser.add_argument("--warning-release-far", type=float, default=0.20)
    parser.add_argument("--deep-far", type=float, default=0.01)
    parser.add_argument("--deep-release-far", type=float, default=0.05)
    parser.add_argument("--report", type=Path, default=Path("calibration_report.json"))
    parser.add_argument("--localization-masks", action="store_true",
                        help="Treina localizador com sidecars fake contendo mask: caminho de uma máscara binária")
    args = parser.parse_args()

    rows = [row for row in iter_dataset(args.dataset, args.sample_every_s)
            if row[7].get("usable") and row[7].get("landmark_features_valid")]
    if len(rows) < 10:
        raise SystemExit("Dataset insuficiente: forneça pelo menos 10 amostras de face.")
    candidate_names = sorted(rows[0][6].keys())
    candidate_x = np.asarray([[row[6].get(name, 0.0) for name in candidate_names] for row in rows], dtype=np.float64)
    active = np.nanstd(candidate_x, axis=0) > 1e-8
    feature_names = [name for name, keep in zip(candidate_names, active) if keep]
    x = candidate_x[:, active]
    if not feature_names:
        raise SystemExit("Nenhuma feature varia no conjunto após o gate de qualidade.")
    y = np.asarray([row[1] for row in rows], dtype=np.int32)
    groups = np.asarray([row[3] for row in rows])
    if set(np.unique(y)) != {0, 1}:
        raise SystemExit("Dataset precisa conter real e fake.")
    n_splits = min(args.folds, len(np.unique(groups)))
    if n_splits < 2:
        raise SystemExit("GroupKFold exige pelo menos dois grupos independentes.")
    splitter = GroupKFold(n_splits=n_splits)
    oof_score = np.full(len(y), np.nan)
    for train_idx, valid_idx in splitter.split(x, y, groups):
        if len(np.unique(y[train_idx])) < 2 or len(np.unique(y[valid_idx])) < 2:
            raise SystemExit("Cada fold precisa ter exemplos real e fake; adicione grupos por classe.")
        fold_model = Pipeline([("scale", StandardScaler()),
                               ("logistic", LogisticRegression(max_iter=2000, class_weight="balanced"))])
        fold_model.fit(x[train_idx], y[train_idx])
        oof_score[valid_idx] = fold_model.decision_function(x[valid_idx])
    if not np.isfinite(oof_score).all():
        raise SystemExit("Predições OOF incompletas.")

    calibrator = LogisticRegression(max_iter=2000)
    calibrator.fit(oof_score.reshape(-1, 1), y)
    oof_prob = calibrator.predict_proba(oof_score.reshape(-1, 1))[:, 1]
    video_groups = np.asarray([str(row[0]) for row in rows])
    aggregated_oof = rolling_probability(oof_prob, video_groups, SETTINGS.aggregation_window_frames)
    real_prob = aggregated_oof[y == 0]
    thresholds = calibrate_thresholds(real_prob, args.warning_far, args.warning_release_far,
                                      args.deep_far, args.deep_release_far)
    model = Pipeline([("scale", StandardScaler()),
                      ("logistic", LogisticRegression(max_iter=2000, class_weight="balanced"))])
    model.fit(x, y)
    localizer = train_localizer(args.dataset, args.folds) if args.localization_masks else None
    artifact = {"version": 1, "model": model, "calibrator": calibrator,
                "feature_names": feature_names, "thresholds": thresholds,
                "localizer": localizer,
                "metadata": {"training_rows": len(rows), "groups": int(len(np.unique(groups))),
                             "group_folds": n_splits, "oof_auc": float(roc_auc_score(y, oof_prob)),
                             "aggregated_oof_auc": float(roc_auc_score(y, aggregated_oof)),
                             "thresholds_source": "real OOF probabilities", "calibration": "Platt",
                             "localizer_trained": localizer is not None}}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, args.output)
    report = {"version": 1, "rows": len(rows), "groups": int(len(np.unique(groups))),
              "group_folds": n_splits, "oof_auc": artifact["metadata"]["oof_auc"],
              "aggregated_oof_auc": artifact["metadata"]["aggregated_oof_auc"],
              "thresholds": thresholds, "feature_names": feature_names,
              "quality_thresholds_provisional": True,
              "localizer_trained": localizer is not None,
              "warning": "Dados sem sidecar usam fallback geométrico e não devem misturar-se com landmarks em produção."}
    args.report.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
