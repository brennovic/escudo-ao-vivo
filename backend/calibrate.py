"""Calibração do detector usando regressão logística sobre as features extraídas."""
import json
import logging
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
import joblib

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("calibrate")

def calibrate(data_path: str, output_path: str):
    """
    Treina um modelo leve para converter features em probabilidades de deepfake.
    O dado esperado é um JSONL onde cada linha tem {"features": {...}, "label": 0|1}.
    """
    data_file = Path(data_path)
    if not data_file.exists():
        log.error(f"Arquivo de dados não encontrado: {data_path}")
        return

    X, y = [], []
    feature_names = None
    
    with open(data_file, "r") as f:
        for line in f:
            item = json.loads(line)
            feat = item["features"]
            if feature_names is None:
                feature_names = sorted(feat.keys())
            X.append([feat[name] for name in feature_names])
            y.append(item["label"])

    X = np.array(X)
    y = np.array(y)

    log.info(f"Treinando com {len(y)} amostras ({np.sum(y)} fakes)...")

    # Pipeline: Normalização + Regressão Logística (interpretável e leve)
    model = Pipeline([
        ("scale", StandardScaler()),
        ("logistic", LogisticRegression(penalty="l2", C=1.0))
    ])
    
    model.fit(X, y)
    
    # Artefato final para o backend
    artifact = {
        "version": 1,
        "feature_names": feature_names,
        "model": model,
        "calibrator": model.named_steps["logistic"], # Simplificação: a própria logística já dá proba
        "thresholds": {
            "warning_on": 0.35,
            "warning_off": 0.30,
            "deep_on": 0.65,
            "deep_off": 0.60
        }
    }
    
    joblib.dump(artifact, output_path)
    log.info(f"Modelo salvo em {output_path}")

if __name__ == "__main__":
    # Exemplo de uso: python calibrate.py --data train_data.jsonl
    calibrate("backend/data/train_data.jsonl", "backend/models/deepfake_calibrated.joblib")
