"""Script de Coleta e Extração de Features para Treinamento Tabular.

Processa vídeos/imagens de `data/raw/real/` e `data/raw/fake/`, extrai o vetor
de métricas forenses e biométricas via `imaging.py`, aplica data augmentation
forense (compressão JPEG 50-90 e ruído gaussiano) e salva o dataset estruturado
em formato Parquet e/ou CSV.
"""
from __future__ import annotations

import argparse
import json
import logging
import math
import sys
from pathlib import Path
from typing import Any, Iterator

import cv2
import numpy as np
import pandas as pd

# Garante importação dos módulos locais do backend
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from analyzers.imaging import extract_features, to_gray
from analyzers.config import SETTINGS

logging.basicConfig(
    level=logging.INFO,
    format="[%(asctime)s] [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("collect_dataset")

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
VIDEO_EXTENSIONS = {".mp4", ".mov", ".mkv", ".avi", ".webm"}


def parse_person_id(file_path: Path, relative_to_class: Path, sidecar_meta: dict[str, Any] | None) -> str:
    """Extrai identificador de pessoa para agrupamento leak-free.

    Prioridade:
    1. Campo 'person_id' ou 'subject' no sidecar JSON.
    2. Subpasta sob a classe (ex.: data/raw/real/person01/video1.mp4 -> person01).
    3. Prefixo do arquivo antes do delimitador '_' ou '-' (ex.: p01_vid.mp4 -> p01).
    4. Fallback: o próprio stem do arquivo.
    """
    if sidecar_meta:
        for key in ("person_id", "person", "subject", "identity"):
            if key in sidecar_meta and sidecar_meta[key]:
                return str(sidecar_meta[key])

    parts = relative_to_class.parts
    if len(parts) > 1:
        # Existe subdiretório de agrupamento (ex: real/pessoa_joao/video1.mp4)
        return str(parts[0])

    stem = file_path.stem
    for sep in ("_", "-"):
        if sep in stem:
            prefix = stem.split(sep, 1)[0]
            if len(prefix) >= 2:
                return prefix

    return stem


def load_sidecar(path: Path) -> dict[str, Any] | None:
    """Tenta carregar o sidecar JSON com landmarks ou metadados."""
    sidecar_path = path.with_suffix(".json")
    if sidecar_path.is_file():
        try:
            return json.loads(sidecar_path.read_text(encoding="utf-8"))
        except Exception as exc:
            log.warning(f"Erro ao ler sidecar {sidecar_path}: {exc}")
    return None


def load_video_frame_landmarks(video_path: Path, frame_idx: int) -> dict[str, Any] | None:
    """Tenta carregar sidecar por frame se existir (pasta_video/000001.json)."""
    frame_json = video_path.with_suffix("") / f"{frame_idx:06d}.json"
    if frame_json.is_file():
        try:
            return json.loads(frame_json.read_text(encoding="utf-8"))
        except Exception:
            pass
    return None


def read_frames(video_or_image_path: Path, sample_every_s: float, max_frames: int | None = None) -> Iterator[tuple[int, float, np.ndarray]]:
    """Gera tuplas (frame_idx, timestamp_s, imagem_bgr)."""
    suffix = video_or_image_path.suffix.lower()
    if suffix in IMAGE_EXTENSIONS:
        img = cv2.imread(str(video_or_image_path), cv2.IMREAD_COLOR)
        if img is not None:
            yield 0, 0.0, img
        return

    cap = cv2.VideoCapture(str(video_or_image_path))
    if not cap.isOpened():
        log.warning(f"Não foi possível abrir o vídeo: {video_or_image_path}")
        return

    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    stride = max(1, int(round(fps * sample_every_s)))
    frame_count = 0
    yielded_count = 0

    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            if frame_count % stride == 0:
                ts_s = frame_count / fps
                yield frame_count, ts_s, frame
                yielded_count += 1
                if max_frames and yielded_count >= max_frames:
                    break
            frame_count += 1
    finally:
        cap.release()


def apply_forensic_augmentation(img: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Aplica degradações realistas de videochamada WebRTC/H.264:

    1. Compressão JPEG com qualidade aleatória de 50 a 90.
    2. Leve ruído gaussiano (simulando sensor de webcam e iluminação ruim).
    """
    out = img.copy()

    # 1. Ruído gaussiano aditivo leve (sigma 2.0 a 5.0)
    if rng.random() > 0.3:
        sigma = rng.uniform(2.0, 5.5)
        noise = rng.normal(0, sigma, out.shape).astype(np.float32)
        out = np.clip(out.astype(np.float32) + noise, 0, 255).astype(np.uint8)

    # 2. Compressão de bloco / JPEG (qualidade 50 a 90)
    q = int(rng.integers(50, 91))
    ok, buf = cv2.imencode(".jpg", out, [cv2.IMWRITE_JPEG_QUALITY, q])
    if ok:
        decoded = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if decoded is not None:
            out = decoded

    return out


def compute_intra_frame_ratios(feats: dict[str, float]) -> dict[str, float]:
    """Engenharia de features: razões intra-frame para anular compressão e iluminação global."""
    face_luma = feats.get("face_luma", 0.0)
    neck_luma = feats.get("neck_luma", 0.0)
    context_luma = feats.get("context_luma", 0.0)
    face_chroma = feats.get("face_chroma_std", 0.0)
    neck_chroma = feats.get("neck_chroma", 0.0)
    context_chroma = feats.get("context_chroma_std", 0.0)

    eye_lap = feats.get("eye_laplacian_var", 0.0)
    cheek_lap = feats.get("cheek_laplacian_var", 0.0)

    srm_face = feats.get("srm_face_median", 0.0)
    srm_ctx = feats.get("srm_context_median", 0.0)

    grad_boundary = feats.get("boundary_gradient_mean", 0.0)
    grad_face = feats.get("face_gradient_mean", 0.0)

    fft_hf = feats.get("fft_hf_ratio", 0.0)
    jpeg_grid = feats.get("jpeg_grid_energy", 0.0)

    eps = 1e-4

    ratios = {
        # Razões de textura e nitidez
        "ratio_eye_cheek_laplacian": float(eye_lap / (cheek_lap + eps)),
        "ratio_srm_face_context": float(srm_face / (srm_ctx + eps)),
        "ratio_boundary_face_grad": float(grad_boundary / (grad_face + eps)),
        "ratio_fft_hf_jpeg": float(fft_hf / (jpeg_grid + eps)),

        # Razões de iluminação (Luma)
        "ratio_face_neck_luma": float(face_luma / (neck_luma + eps)) if feats.get("neck_valid", 0.0) > 0 else 1.0,
        "ratio_face_context_luma": float(face_luma / (context_luma + eps)),
        "delta_face_neck_luma_norm": float(feats.get("face_neck_luma_delta", 0.0) / (face_luma + eps)),
        "delta_face_context_luma_norm": float(feats.get("face_context_luma_delta", 0.0) / (face_luma + eps)),

        # Razões de crominância (Chroma)
        "ratio_face_neck_chroma": float(face_chroma / (neck_chroma + eps)) if feats.get("neck_valid", 0.0) > 0 else 1.0,
        "ratio_face_context_chroma": float(face_chroma / (context_chroma + eps)),
        "delta_face_neck_chroma_norm": float(feats.get("face_neck_chroma_delta", 0.0) / (face_chroma + eps)),

        # Ruído SRM normalizado por contexto
        "delta_srm_face_context_norm": float(feats.get("srm_face_context_delta", 0.0) / (srm_ctx + eps)),
    }
    return ratios


def process_dataset(
    data_dir: Path,
    output_path: Path,
    sample_every_s: float = 0.5,
    max_frames_per_video: int | None = 60,
    augment_factor: int = 1,
    filter_usable: bool = True,
    seed: int = 42,
) -> pd.DataFrame:
    """Extrai features forenses de todos os vídeos/imagens em data/raw/real e data/raw/fake."""
    rng = np.random.default_rng(seed)
    records: list[dict[str, Any]] = []

    classes = [("real", 0), ("fake", 1)]
    for class_name, label in classes:
        class_dir = data_dir / class_name
        if not class_dir.is_dir():
            log.warning(f"Diretório de classe não encontrado: {class_dir}")
            continue

        files = sorted(
            p for p in class_dir.rglob("*")
            if p.suffix.lower() in (IMAGE_EXTENSIONS | VIDEO_EXTENSIONS)
        )
        log.info(f"Classe '{class_name}' (label={label}): {len(files)} arquivos encontrados.")

        for file_idx, file_path in enumerate(files):
            rel_path = file_path.relative_to(class_dir)
            sidecar = load_sidecar(file_path)
            person_id = parse_person_id(file_path, rel_path, sidecar)
            video_id = str(rel_path.as_posix())

            file_landmarks = sidecar.get("landmarks", sidecar) if sidecar else None
            previous_gray = None
            prev_ts = None

            for frame_idx, ts_s, frame_bgr in read_frames(file_path, sample_every_s, max_frames_per_video):
                # Landmarks específicos do frame ou do arquivo
                landmarks = file_landmarks
                if file_path.suffix.lower() in VIDEO_EXTENSIONS and landmarks is None:
                    frame_meta = load_video_frame_landmarks(file_path, frame_idx)
                    if frame_meta:
                        landmarks = frame_meta.get("landmarks", frame_meta)

                dt_s = (ts_s - prev_ts) if prev_ts is not None else sample_every_s

                # 1. Extração no frame limpo
                variants = [(frame_bgr, False)]
                # 2. Augmentations adicionais
                for _ in range(augment_factor):
                    aug_img = apply_forensic_augmentation(frame_bgr, rng)
                    variants.append((aug_img, True))

                for current_img, is_augmented in variants:
                    feats, quality = extract_features(
                        img_bgr=current_img,
                        landmarks=landmarks,
                        previous_gray=previous_gray if not is_augmented else None,
                        dt_s=dt_s,
                    )

                    # Gating de qualidade
                    if filter_usable and not quality.get("usable", True):
                        continue

                    # Engenharia de features
                    ratios = compute_intra_frame_ratios(feats)

                    row: dict[str, Any] = {
                        "video_id": video_id,
                        "person_id": person_id,
                        "label": int(label),
                        "frame_index": int(frame_idx),
                        "timestamp_s": round(float(ts_s), 3),
                        "is_augmented": int(is_augmented),
                    }
                    row.update(feats)
                    row.update(ratios)
                    records.append(row)

                if quality.get("usable", True):
                    previous_gray = to_gray(frame_bgr)
                    prev_ts = ts_s

            if (file_idx + 1) % 10 == 0 or (file_idx + 1) == len(files):
                log.info(f"[{class_name}] Processados {file_idx + 1}/{len(files)} arquivos ({len(records)} amostras coletadas).")

    df = pd.DataFrame(records)
    if df.empty:
        log.error("Nenhum dado extraído! Verifique as pastas e extensões dos arquivos.")
        return df

    # Salva no formato solicitado
    output_path.parent.mkdir(parents=True, exist_ok=True)
    if output_path.suffix.lower() == ".parquet":
        df.to_parquet(output_path, index=False, engine="pyarrow")
        log.info(f"Dataset salvo em Parquet: {output_path} ({df.shape[0]} linhas, {df.shape[1]} colunas)")
    else:
        df.to_csv(output_path, index=False)
        log.info(f"Dataset salvo em CSV: {output_path} ({df.shape[0]} linhas, {df.shape[1]} colunas)")

    # Resumo
    real_count = (df["label"] == 0).sum()
    fake_count = (df["label"] == 1).sum()
    n_persons = df["person_id"].nunique()
    n_videos = df["video_id"].nunique()
    log.info(f"Resumo: Real={real_count} | Fake={fake_count} | Pessoas={n_persons} | Vídeos={n_videos}")
    return df


def main():
    parser = argparse.ArgumentParser(description="Coleta e extração tabular de features forenses.")
    parser.add_argument("--data-dir", type=Path, default=Path("data/raw"), help="Pasta raiz contendo real/ e fake/")
    parser.add_argument("--output", type=Path, default=Path("dataset_features.parquet"), help="Caminho do arquivo de saída (.parquet ou .csv)")
    parser.add_argument("--sample-every-s", type=float, default=0.5, help="Taxa de amostragem por vídeo (segundos)")
    parser.add_argument("--max-frames", type=int, default=60, help="Máximo de frames por vídeo (evita desbalanceamento)")
    parser.add_argument("--augment-factor", type=int, default=1, help="Número de variantes aumentadas por frame (JPEG/ruído)")
    parser.add_argument("--all-frames", action="store_true", help="Inclui frames mesmo que reprovados no gating de qualidade")
    parser.add_argument("--seed", type=int, default=42, help="Semente para reproduzibilidade")
    args = parser.parse_args()

    process_dataset(
        data_dir=args.data_dir,
        output_path=args.output,
        sample_every_s=args.sample_every_s,
        max_frames_per_video=args.max_frames,
        augment_factor=args.augment_factor,
        filter_usable=not args.all_frames,
        seed=args.seed,
    )


if __name__ == "__main__":
    main()
