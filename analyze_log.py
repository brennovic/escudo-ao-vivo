"""Calcula o AUC de cada feature (real vs fake), geral e por faixa de pose.

Uso: python analyze_log.py backend/logs/*.csv
AUC ~0.5 = não separa; >0.75 ou <0.25 = separa (o sinal pode estar invertido).
"""
import sys

import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

files = sys.argv[1:]
if not files:
    sys.exit("Passe um ou mais CSVs: python analyze_log.py logs/*.csv")

df = pd.concat([pd.read_csv(f) for f in files], ignore_index=True)
df = df[df["label"].isin(["real", "fake"])].copy()
if "warmup_elapsed_s" in df:
    df = df[df["warmup_elapsed_s"] >= 2.0]  # descarta o aquecimento
df["y"] = (df["label"] == "fake").astype(int)

yaw = df["yaw_proxy"].abs()
df["pose_bin"] = pd.cut(yaw, [-1, 0.06, 0.15, 10], labels=["frontal", "medio", "perfil"])

print(f"Frames: {len(df)} | real={int((df.y == 0).sum())} fake={int((df.y == 1).sum())}")
print(df.groupby(["pose_bin", "label"], observed=True).size().unstack(fill_value=0), "\n")

skip = {"y", "ts", "frame", "seq"}
num_cols = [c for c in df.select_dtypes("number").columns if c not in skip and df[c].nunique() > 3]


def auc(sub: pd.DataFrame, col: str) -> float:
    if sub["y"].nunique() < 2 or len(sub) < 30:
        return float("nan")
    return roc_auc_score(sub["y"], sub[col].fillna(0))


rows = []
for col in num_cols:
    row = {"feature": col, "AUC_geral": auc(df, col)}
    for b in ["frontal", "medio", "perfil"]:
        row[f"AUC_{b}"] = auc(df[df["pose_bin"] == b], col)
    rows.append(row)

res = pd.DataFrame(rows)
res["forca"] = (res["AUC_geral"] - 0.5).abs()
print(res.sort_values("forca", ascending=False).drop(columns="forca").head(25).round(3).to_string(index=False))
