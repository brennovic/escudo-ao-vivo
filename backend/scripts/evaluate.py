"""Avalia features, ablações, robustez sintética e generalização entre geradores.

As pastas real/ e fake/ devem conter recortes faciais, ou vídeos que já mostrem
apenas o recorte enviado pelo frontend. Arquivos por pessoa/vídeo devem ficar em
pastas próprias para GroupKFold evitar vazamento entre frames.
"""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score, roc_curve
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from analyzers.imaging import extract_heatmap
from scripts.dataset import sidecar_landmarks

from analyzers.config import SETTINGS
from scripts.dataset import iter_dataset


def eer_and_tpr(y: np.ndarray, score: np.ndarray) -> tuple[float, float, float]:
    fpr, tpr, _ = roc_curve(y, score)
    fnr = 1.0 - tpr
    eer_index = int(np.argmin(np.abs(fpr - fnr)))
    eligible = np.flatnonzero(fpr <= 0.01)
    tpr_at_one = float(tpr[eligible[-1]]) if len(eligible) else 0.0
    return float((fpr[eer_index] + fnr[eer_index]) / 2), tpr_at_one, float(roc_auc_score(y, score))


def _model() -> Pipeline:
    return Pipeline([("scale", StandardScaler()),
                     ("logistic", LogisticRegression(max_iter=2000, class_weight="balanced"))])


def localization_metrics(score_grid: np.ndarray, mask_grid: np.ndarray) -> dict[str, float]:
    """Mede IoU no mesmo número de células positivas, pointing game e AUC espacial."""
    scores = np.asarray(score_grid, dtype=np.float64).ravel()
    labels = np.asarray(mask_grid, dtype=bool).ravel()
    positives = int(labels.sum())
    if positives == 0 or positives == len(labels):
        raise ValueError("A máscara precisa conter células positivas e negativas.")
    selected = np.zeros_like(labels)
    selected[np.argsort(scores)[-positives:]] = True
    union = int(np.count_nonzero(selected | labels))
    return {"iou": float(np.count_nonzero(selected & labels) / max(union, 1)),
            "pointing_game": float(labels[int(np.argmax(scores))]),
            "cell_auc": float(roc_auc_score(labels, scores))}


def grouped_oof(x: np.ndarray, y: np.ndarray, groups: np.ndarray, folds: int):
    n_splits = min(folds, len(np.unique(groups)))
    if n_splits < 2:
        raise ValueError("São necessários ao menos dois grupos para validação por grupo.")
    scores = np.full(len(y), np.nan)
    split_records = []
    splitter = GroupKFold(n_splits=n_splits)
    for train, valid in splitter.split(x, y, groups):
        if len(np.unique(y[train])) != 2 or len(np.unique(y[valid])) != 2:
            raise ValueError("Cada fold deve conter exemplos real e fake.")
        model = _model().fit(x[train], y[train])
        scores[valid] = model.decision_function(x[valid])
        split_records.append((train, valid, model))
    return scores, split_records


def main() -> None:
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset", type=Path)
    parser.add_argument("--output", type=Path, default=Path("evaluation"))
    parser.add_argument("--folds", type=int, default=5)
    parser.add_argument("--sample-every-s", type=float, default=1.0)
    parser.add_argument("--h264-bitrates-kbps", type=int, nargs="*", default=list(SETTINGS.h264_bitrates_kbps))
    parser.add_argument("--localization-masks", action="store_true",
                        help="Avalia heatmaps de imagens fake com sidecar JSON contendo mask: caminho da máscara binária")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    variants = ("noise", "blur", "resize128", "resize96", "resize64", "jpeg30", "jpeg50", "jpeg70",
                *(f"h264_{rate}" for rate in args.h264_bitrates_kbps))
    all_rows = list(iter_dataset(args.dataset, args.sample_every_s, variants))
    gate_rows: list[dict] = []
    for variant in sorted({row[5] for row in all_rows}):
        candidates = [row for row in all_rows if row[5] == variant]
        accepted = [row for row in candidates if row[7].get("usable") and row[7].get("landmark_features_valid")]
        gate_rows.append({"metric": "quality_gate", "condition": variant, "n": len(candidates),
                          "auc": "", "eer": "", "tpr_at_fpr_1pct": "",
                          "detail": f"aceitos={len(accepted)} rejeitados={len(candidates)-len(accepted)}"})
    rows = [row for row in all_rows if row[7].get("usable") and row[7].get("landmark_features_valid")]
    clean = [row for row in rows if row[5] == "clean"]
    if len(clean) < 10 or {row[1] for row in clean} != {0, 1}:
        raise SystemExit("Poucas amostras limpas: inclua pelo menos 10 faces e ambas as classes.")
    candidate_names = sorted(clean[0][6].keys())
    candidate_x = np.asarray([[row[6].get(name, 0.0) for name in candidate_names] for row in clean], dtype=np.float64)
    active = np.nanstd(candidate_x, axis=0) > 1e-8
    feature_names = [name for name, keep in zip(candidate_names, active) if keep]
    y = np.asarray([row[1] for row in clean], dtype=np.int32)
    groups = np.asarray([row[3] for row in clean])
    x = candidate_x[:, active]
    oof, folds = grouped_oof(x, y, groups, args.folds)
    output_rows: list[dict] = list(gate_rows)

    def add(metric: str, condition: str, labels: np.ndarray, scores: np.ndarray, detail: str = "") -> None:
        if len(np.unique(labels)) < 2:
            return
        eer, tpr1, auc = eer_and_tpr(labels, scores)
        output_rows.append({"metric": metric, "condition": condition, "n": len(labels), "auc": auc,
                            "eer": eer, "tpr_at_fpr_1pct": tpr1, "detail": detail})

    add("overall_oof", "front_jpeg_quality", y, oof)
    sample_scores: list[dict] = []
    # Mêmes modèles group-fold: transformação/bitrate é aplicada apenas a grupos de teste.
    for fold_number, (_, valid, model) in enumerate(folds):
        valid_groups = set(groups[valid])
        for row in rows:
            if row[3] not in valid_groups:
                continue
            vec = np.asarray([[row[6].get(name, 0.0) for name in feature_names]], dtype=np.float64)
            score = float(model.decision_function(vec)[0])
            sample_scores.append({"path": str(row[0]), "label": row[1], "generator": row[2],
                                  "group": row[3], "frame": row[4], "variant": row[5],
                                  "score": score, "quality_usable": row[7]["usable"], "fold": fold_number})
    variants_found = sorted({record["variant"] for record in sample_scores})
    for variant in variants_found:
        subset = [r for r in sample_scores if r["variant"] == variant]
        add("robustness", variant, np.asarray([r["label"] for r in subset]),
            np.asarray([r["score"] for r in subset]))

    # AUC por feature (direção aprendida dentro do próprio OOF) e ablação leave-one-out.
    feature_auc: dict[str, float] = {}
    for index, name in enumerate(feature_names):
        one_score, _ = grouped_oof(x[:, [index]], y, groups, args.folds)
        auc = float(roc_auc_score(y, one_score))
        feature_auc[name] = max(auc, 1.0 - auc)
        add("feature_auc", name, y, one_score, "direção original; AUC publicada usa max(AUC,1-AUC)")
        if len(feature_names) > 1:
            keep = [i for i in range(len(feature_names)) if i != index]
            ablated, _ = grouped_oof(x[:, keep], y, groups, args.folds)
            add("ablation_drop_one", name, y, ablated, f"AUC completa={roc_auc_score(y, oof):.5f}")

    # Generalização: treina real + gerador A e avalia em pessoas reais disjuntas + gerador B.
    generators = sorted({r[2] for r in clean if r[1] == 1 and r[2] != "unknown"})
    real_ids = [i for i, row in enumerate(clean) if y[i] == 0]
    real_groups = sorted(set(groups[real_ids]))
    for source in generators:
        for target in generators:
            if source == target:
                continue
            target_people = {row[3] for row in clean if row[1] == 1 and row[2] == target}
            heldout_real_groups = set(real_groups[1::2]) | (set(real_groups) & target_people)
            train_real_groups = set(real_groups) - heldout_real_groups
            train_idx = [i for i, row in enumerate(clean) if (row[1] == 0 and row[3] in train_real_groups)
                         or (row[1] == 1 and row[2] == source and row[3] not in target_people)]
            if len(set(y[train_idx])) < 2:
                continue
            model = _model().fit(x[train_idx], y[train_idx])
            test_idx = [i for i, row in enumerate(clean) if (row[1] == 0 and row[3] in heldout_real_groups)
                        or (row[1] == 1 and row[2] == target)]
            if len({y[i] for i in test_idx}) < 2:
                continue
            add("cross_generator", f"train={source};test={target}", y[test_idx], model.decision_function(x[test_idx]))

    metrics_path = args.output / "metrics.csv"
    with metrics_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["metric", "condition", "n", "auc", "eer", "tpr_at_fpr_1pct", "detail"])
        writer.writeheader(); writer.writerows(output_rows)
    samples_path = args.output / "sample_scores.csv"
    with samples_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(sample_scores[0].keys()))
        writer.writeheader(); writer.writerows(sample_scores)

    fig, axes = plt.subplots(1, 2, figsize=(14, 5))
    robustness = [r for r in output_rows if r["metric"] == "robustness"]
    axes[0].bar([r["condition"] for r in robustness], [r["auc"] for r in robustness])
    axes[0].set_title("AUC por transformação / bitrate"); axes[0].tick_params(axis="x", rotation=45)
    top = sorted(feature_auc.items(), key=lambda item: item[1], reverse=True)[:15]
    axes[1].barh([k for k, _ in top][::-1], [v for _, v in top][::-1])
    axes[1].set_title("AUC individual por feature")
    fig.tight_layout(); fig.savefig(args.output / "evaluation.png", dpi=150); plt.close(fig)
    if args.localization_masks:
        localization_rows = []
        for image_path in sorted((args.dataset / "fake").rglob("*")):
            if image_path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp", ".bmp"}:
                continue
            sidecar_path = image_path.with_suffix(".json")
            if not sidecar_path.is_file():
                continue
            sidecar = json.loads(sidecar_path.read_text(encoding="utf-8"))
            mask_path = sidecar.get("mask")
            if not isinstance(mask_path, str):
                continue
            import cv2
            image = cv2.imread(str(image_path), cv2.IMREAD_COLOR)
            mask_file = Path(mask_path)
            mask = cv2.imread(str(mask_file if mask_file.is_absolute() else sidecar_path.parent / mask_file),
                              cv2.IMREAD_GRAYSCALE)
            if image is None or mask is None:
                continue
            local_map = extract_heatmap(image, sidecar_landmarks(image_path))
            grid = np.asarray(local_map["grid"], dtype=np.float32)
            target = cv2.resize(mask, (grid.shape[1], grid.shape[0]), interpolation=cv2.INTER_AREA) >= 128
            try:
                row = {"path": str(image_path), **localization_metrics(grid, target)}
            except ValueError:
                continue
            localization_rows.append(row)
        if localization_rows:
            with (args.output / "localization.csv").open("w", newline="", encoding="utf-8") as f:
                writer = csv.DictWriter(f, fieldnames=list(localization_rows[0].keys()))
                writer.writeheader(); writer.writerows(localization_rows)
        else:
            print("Sem sidecars de máscara legíveis; localization.csv não foi gerado.")
    print(f"Métricas: {metrics_path}\nPredições: {samples_path}\nGráfico: {args.output / 'evaluation.png'}")


if __name__ == "__main__":
    main()
