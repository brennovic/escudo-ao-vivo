import numpy as np

from scripts.calibrate import calibrate_thresholds
from scripts.evaluate import eer_and_tpr, localization_metrics


def test_calibration_thresholds_are_derived_and_hysteretic():
    real = np.linspace(0.01, 0.30, 1000)
    thresholds = calibrate_thresholds(real, 0.10, 0.20, 0.01, 0.05)
    assert thresholds["warning_off"] <= thresholds["warning_on"]
    assert thresholds["deep_off"] <= thresholds["deep_on"]
    assert thresholds["warning_on"] <= thresholds["deep_on"]


def test_metrics_perfect_ranking():
    y = np.asarray([0, 0, 1, 1])
    score = np.asarray([0.1, 0.2, 0.8, 0.9])
    eer, tpr, auc = eer_and_tpr(y, score)
    assert auc == 1.0 and tpr == 1.0 and eer == 0.0


def test_localization_metrics_perfect_map():
    mask = np.zeros((4, 4), dtype=bool)
    mask[1:3, 1:3] = True
    result = localization_metrics(mask.astype(float), mask)
    assert result == {"iou": 1.0, "pointing_game": 1.0, "cell_auc": 1.0}
