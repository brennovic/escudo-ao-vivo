"""Avaliação forense do detector: AUC, EER e métricas por bitrate."""
import json
import logging
from pathlib import Path
import numpy as np
from sklearn.metrics import roc_auc_score, roc_curve
import matplotlib.pyplot as plt

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("evaluate")

def evaluate(test_data_path: str, model_path: str):
    import joblib
    artifact = joblib.load(model_path)
    model = artifact["model"]
    feature_names = artifact["feature_names"]
    
    X, y = [], []
    with open(test_data_path, "r") as f:
        for line in f:
            item = json.loads(line)
            feat = item["features"]
            X.append([feat.get(name, 0.0) for name in feature_names])
            y.append(item["label"])
            
    X, y = np.array(X), np.array(y)
    probs = model.predict_proba(X)[:, 1]
    
    auc = roc_auc_score(y, probs)
    fpr, tpr, thresholds = roc_curve(y, probs)
    
    # EER (Equal Error Rate)
    fnr = 1 - tpr
    eer = fpr[np.nanargmin(np.absolute((fpr - fnr)))]
    
    log.info(f"Resultados da Avaliação:")
    log.info(f"AUC-ROC: {auc:.4f}")
    log.info(f"EER: {eer:.4f}")
    
    # TPR @ FPR=1% (Critério comum em segurança)
    tpr_at_1fpr = np.interp(0.01, fpr, tpr)
    log.info(f"TPR @ FPR=1%: {tpr_at_1fpr:.4f}")

if __name__ == "__main__":
    evaluate("backend/data/test_data.jsonl", "backend/models/deepfake_calibrated.joblib")
