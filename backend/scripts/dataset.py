"""Leitura comum de conjuntos de faces recortadas para calibrar/avaliar."""
from __future__ import annotations

import json
import tempfile
import subprocess
from pathlib import Path
from typing import Iterator

import cv2
import numpy as np

from analyzers.imaging import extract_features, extract_heatmap, to_gray
from analyzers.config import SETTINGS

IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
VIDEO_EXT = {".mp4", ".mov", ".mkv", ".avi", ".webm"}


def _augment(frame: np.ndarray, mode: str) -> np.ndarray:
    if mode == "clean":
        mode = f"jpeg{SETTINGS.jpeg_quality}"
    if frame.shape[:2] != (384, 384):
        frame = cv2.resize(frame, (384, 384), interpolation=cv2.INTER_AREA)
    if mode == "noise":
        rng = np.random.default_rng(702)
        return np.clip(frame.astype(np.float32) + rng.normal(0, 5, frame.shape), 0, 255).astype(np.uint8)
    if mode == "blur":
        return cv2.GaussianBlur(frame, (5, 5), 1.0)
    if mode.startswith("resize"):
        size = int(mode[6:]) if mode[6:].isdigit() else 128
        small = cv2.resize(frame, (size, size), interpolation=cv2.INTER_AREA)
        return cv2.resize(small, (384, 384), interpolation=cv2.INTER_LINEAR)
    if mode.startswith("jpeg"):
        quality = int(mode[4:])
        ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, quality])
        if ok:
            return cv2.imdecode(buf, cv2.IMREAD_COLOR)
    return frame


def _frames(path: Path, sample_every_s: float) -> Iterator[np.ndarray]:
    if path.suffix.lower() in IMAGE_EXT:
        image = cv2.imread(str(path), cv2.IMREAD_COLOR)
        if image is not None:
            yield image
        return
    cap = cv2.VideoCapture(str(path))
    if not cap.isOpened():
        return
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    stride = max(1, int(round(fps * sample_every_s)))
    index = 0
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            if index % stride == 0:
                yield frame
            index += 1
    finally:
        cap.release()


def _read_sidecar(path: Path) -> dict | None:
    sidecar = path.with_suffix(".json")
    if not sidecar.exists():
        return None
    return json.loads(sidecar.read_text(encoding="utf-8"))


def sidecar_landmarks(path: Path) -> dict | None:
    """Sidecar opcional <nome>.json com polígonos normalizados usados pelo front."""
    payload = _read_sidecar(path)
    return None if payload is None else payload.get("landmarks", payload)


def _video_landmarks(path: Path, frame_index: int) -> dict | None:
    """Sidecar por frame: <video_sem_ext>/<índice_sequencial_de_amostra>.json."""
    sidecar = path.with_suffix("") / f"{frame_index:06d}.json"
    if not sidecar.exists():
        return None
    payload = json.loads(sidecar.read_text(encoding="utf-8"))
    return payload.get("landmarks", payload)


def _scale_landmarks(landmarks: dict | None, width: int, height: int, size: int = 384) -> dict | None:
    if not isinstance(landmarks, dict):
        return landmarks
    result = {}
    for name, value in landmarks.items():
        if not isinstance(value, list) or not value:
            continue
        nested = bool(isinstance(value[0], list) and value[0]
                      and isinstance(value[0][0], (list, tuple)))
        polygons = value if nested else [value]
        scaled = [[[float(p[0]) * size / width, float(p[1]) * size / height] for p in poly]
                  for poly in polygons]
        result[name] = scaled if nested else scaled[0]
    return result


def iter_dataset(root: Path, sample_every_s: float = 1.0,
                 augmentations: tuple[str, ...] = ("clean",)):
    """Yield (path,label,generator,group,variant,features,quality) per sampled frame."""
    with tempfile.TemporaryDirectory(prefix="escudo_eval_") as temp_dir:
        for label_name, label in (("real", 0), ("fake", 1)):
            base = root / label_name
            if not base.is_dir():
                raise FileNotFoundError(f"Pasta obrigatória ausente: {base}")
            for path in sorted(p for p in base.rglob("*") if p.suffix.lower() in IMAGE_EXT | VIDEO_EXT):
                relative = path.relative_to(base)
                generator = relative.parts[0] if label and len(relative.parts) > 1 else ("unknown" if label else "real")
                relative_parent = path.parent.relative_to(base)
                group = relative_parent.name if str(relative_parent) != "." else path.stem
                landmarks = sidecar_landmarks(path) if path.suffix.lower() in IMAGE_EXT else None
                still_annotation = _read_sidecar(path) if path.suffix.lower() in IMAGE_EXT else None
                inputs = [(path, "clean")]
                for variant in augmentations:
                    if variant.startswith("h264_"):
                        if path.suffix.lower() not in VIDEO_EXT:
                            continue
                        kbps = int(variant.split("_", 1)[1])
                        encoded = Path(temp_dir) / f"{label}_{abs(hash(str(path)))}_{kbps}.mp4"
                        command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(path),
                                   "-vf", "scale=384:384:flags=area", "-c:v", "libx264", "-b:v", f"{kbps}k",
                                   "-maxrate", f"{kbps}k", "-bufsize", f"{2 * kbps}k", "-preset", "veryfast",
                                   "-an", str(encoded)]
                        try:
                            subprocess.run(command, check=True, capture_output=True, timeout=120)
                            inputs.append((encoded, variant))
                        except (FileNotFoundError, subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
                            raise RuntimeError("Falha na transcodificação H.264; instale ffmpeg e confira os vídeos") from exc
                    elif variant != "clean":
                        inputs.append((path, variant))
                for source, variant in inputs:
                    previous_gray = None
                    for frame_index, frame in enumerate(_frames(source, sample_every_s)):
                        source_h, source_w = frame.shape[:2]
                        modified = _augment(frame, "clean") if variant.startswith("h264_") else _augment(frame, variant)
                        frame_landmarks = landmarks if landmarks is not None else (
                            _video_landmarks(path, frame_index) if path.suffix.lower() in VIDEO_EXT else None)
                        frame_landmarks = _scale_landmarks(frame_landmarks, source_w, source_h)
                        features, quality = extract_features(modified, landmarks=frame_landmarks,
                                                             previous_gray=previous_gray,
                                                             dt_s=sample_every_s if previous_gray is not None else None)
                        local_map = np.asarray(extract_heatmap(modified, frame_landmarks, previous_gray)["grid"])
                        features["heatmap_mean"] = float(np.mean(local_map))
                        features["heatmap_p95"] = float(np.percentile(local_map, 95))
                        annotation = still_annotation
                        if path.suffix.lower() in VIDEO_EXT:
                            sidecar = path.with_suffix("") / f"{frame_index:06d}.json"
                            annotation = json.loads(sidecar.read_text(encoding="utf-8")) if sidecar.exists() else None
                        temporal = annotation if isinstance(annotation, dict) else {}
                        blink = temporal.get("blink", {}) if isinstance(temporal.get("blink", {}), dict) else {}
                        observed_s = float(blink.get("observed_s", 0) or 0)
                        bpm = blink.get("bpm")
                        blink_valid = bpm is not None and observed_s >= SETTINGS.min_blink_observed_s
                        features.update({
                            "face_px": float(temporal.get("face_px", 256)),
                            "landmark_jitter": float(temporal.get("landmark_jitter", 0) or 0),
                            "landmark_jitter_valid": float(temporal.get("landmark_jitter") is not None),
                            "blink_bpm": float(bpm) if blink_valid else 0.0,
                            "blink_valid": float(blink_valid),
                            "blink_observed_s": observed_s,
                        })
                        previous_gray = to_gray(modified) if quality.get("usable") else None
                        yield path, label, generator, group, frame_index, variant, features, quality
