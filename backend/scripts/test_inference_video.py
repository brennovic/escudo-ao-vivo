#!/usr/bin/env python3
"""Script de validação e teste de inferência para o modelo EfficientNet-B0 ONNX.

Suporta:
- Validação com arquivo de vídeo (--video /caminho/video.mp4)
- Validação com imagem única (--image /caminho/foto.jpg)
- Benchmark sintético com medição de latência (--benchmark)
- Comparação lado a lado entre INT8 e FP32 (--compare)

Uso:
  python scripts/test_inference_video.py --video caminho/do/video.mp4
  python scripts/test_inference_video.py --image caminho/da/foto.jpg
  python scripts/test_inference_video.py --benchmark
  python scripts/test_inference_video.py --compare
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path

import cv2
import numpy as np

# Adiciona o diretório backend ao path para importar os módulos
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

from analyzers.custom_onnx_detector import (
    CustomONNXDetector,
    DEFAULT_MODEL_NAME,
    FALLBACK_MODEL_NAME,
    IMAGENET_MEAN,
    IMAGENET_STD,
)


def run_on_image(detector: CustomONNXDetector, img_path: Path) -> dict:
    if not img_path.is_file():
        print(f"[ERRO] Arquivo não encontrado: {img_path}")
        return {}

    img = cv2.imread(str(img_path))
    if img is None:
        print(f"[ERRO] Não foi possível decodificar imagem: {img_path}")
        return {}

    result = detector.predict_single(img)
    verdict = "DEEPFAKE (ALERTA)" if result["prob_fake"] >= 0.50 else "REAL (SEGURO)"
    print("\n" + "=" * 60)
    print(f"Resultado da Análise de Imagem: {img_path.name}")
    print(f"Modelo: {result.get('model', detector.model_file_name)}")
    print(f"Resolução original: {img.shape[1]}x{img.shape[0]}")
    print(f"prob_fake:   {result['prob_fake']:.4f} ({result['prob_fake']*100:.2f}%)")
    print(f"prob_real:   {result['prob_real']:.4f} ({result['prob_real']*100:.2f}%)")
    print(f"Latência:    {result['latency_ms']:.2f} ms")
    print(f"Logits:      {result['logits']}")
    print(f"Veredito:    {verdict}")
    print("=" * 60 + "\n")
    return result


def run_on_video(
    detector: CustomONNXDetector,
    video_path: Path,
    max_frames: int = 150,
    stride: int = 1,
) -> None:
    if not video_path.is_file():
        print(f"[ERRO] Arquivo de vídeo não encontrado: {video_path}")
        return

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        print(f"[ERRO] Não foi possível abrir o vídeo: {video_path}")
        return

    total_video_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    print("\n" + "=" * 70)
    print(f"Iniciando análise de vídeo: {video_path.name}")
    print(f"Modelo em uso: {detector.model_file_name}")
    print(f"Vídeo: {width}x{height} | {total_video_frames} frames no total | {fps:.1f} FPS")
    print(f"Analisando até {max_frames} frames (passo={stride})...")
    print("=" * 70)
    print(f"{'Frame':<8} | {'prob_fake':<12} | {'prob_real':<12} | {'Latência':<12} | {'Veredito Parcial'}")
    print("-" * 70)

    detector.reset_state(initial_risk=0.08)
    frame_idx = 0
    analyzed_count = 0
    fake_probs: list[float] = []
    latencies: list[float] = []

    while cap.isOpened() and analyzed_count < max_frames:
        ret, frame = cap.read()
        if not ret:
            break

        frame_idx += 1
        if (frame_idx - 1) % stride != 0:
            continue

        # Mede latência da inferência ONNX pura + pré-processamento
        t0 = time.perf_counter()
        tensor = detector.preprocess_image(frame)
        logits = detector.session.run(None, {detector.input_name: tensor})[0]
        dt_ms = (time.perf_counter() - t0) * 1000
        latencies.append(dt_ms)

        exp_l = np.exp(logits - np.max(logits, axis=-1, keepdims=True))
        probs = exp_l / np.sum(exp_l, axis=-1, keepdims=True)
        prob_real = float(probs[0, 0])
        prob_fake = float(probs[0, 1])
        fake_probs.append(prob_fake)

        verdict = "FAKE" if prob_fake >= 0.50 else "REAL"
        color_tag = "[!]" if prob_fake >= 0.50 else "[OK]"
        print(f"#{frame_idx:<7} | {prob_fake:.4f} ({prob_fake*100:5.1f}%) | {prob_real:.4f} ({prob_real*100:5.1f}%) | {dt_ms:6.2f} ms   | {color_tag} {verdict}")

        analyzed_count += 1

    cap.release()

    if not fake_probs:
        print("[AVISO] Nenhum frame foi processado.")
        return

    # Estatísticas consolidadas
    mean_fake = float(np.mean(fake_probs))
    median_fake = float(np.median(fake_probs))
    p90_fake = float(np.percentile(fake_probs, 90))
    max_fake = float(np.max(fake_probs))

    mean_lat = float(np.mean(latencies))
    min_lat = float(np.min(latencies))
    p95_lat = float(np.percentile(latencies, 95))
    fps_est = 1000.0 / mean_lat if mean_lat > 0 else 0.0

    print("=" * 70)
    print("RESUMO DA ANÁLISE:")
    print(f"  Total de frames analisados: {analyzed_count}")
    print(f"  prob_fake Média:            {mean_fake:.4f} ({mean_fake*100:.2f}%)")
    print(f"  prob_fake Mediana:          {median_fake:.4f} ({median_fake*100:.2f}%)")
    print(f"  prob_fake Percentil 90:     {p90_fake:.4f} ({p90_fake*100:.2f}%)")
    print(f"  prob_fake Máxima:           {max_fake:.4f} ({max_fake*100:.2f}%)")
    print(f"  Latência Média:             {mean_lat:.2f} ms (min: {min_lat:.2f} ms, p95: {p95_lat:.2f} ms)")
    print(f"  Vazão Estimada (CPU):       {fps_est:.1f} FPS")
    final_decision = "DEEPFAKE DETECTADO" if median_fake >= 0.45 or p90_fake >= 0.70 else "VÍDEO REAL CONFIRMADO"
    print(f"  VEREDITO FINAL:             {final_decision}")
    print("=" * 70 + "\n")


def run_benchmark(detector: CustomONNXDetector, num_runs: int = 30) -> None:
    print("\n" + "=" * 60)
    print(f"BENCHMARK DE LATÊNCIA CPU: {detector.model_file_name}")
    print(f"Input: {detector.input_name} | Output: {detector.output_name}")
    print(f"Executando {num_runs} inferências com imagens 224x224x3...")
    print("=" * 60)

    dummy = np.random.randint(0, 256, (224, 224, 3), dtype=np.uint8)

    # Warmup
    for _ in range(5):
        detector.predict_single(dummy)

    latencies = []
    for _ in range(num_runs):
        res = detector.predict_single(dummy)
        latencies.append(res["latency_ms"])

    lat_arr = np.array(latencies)
    print(f"  Latência Média:   {np.mean(lat_arr):.2f} ms")
    print(f"  Latência Mínima:  {np.min(lat_arr):.2f} ms")
    print(f"  Latência Máxima:  {np.max(lat_arr):.2f} ms")
    print(f"  Percentil 50:     {np.percentile(lat_arr, 50):.2f} ms")
    print(f"  Percentil 95:     {np.percentile(lat_arr, 95):.2f} ms")
    print(f"  FPS Estimado:     {1000.0 / np.mean(lat_arr):.1f} FPS")
    print("=" * 60 + "\n")


def compare_models(num_runs: int = 25) -> None:
    print("\n" + "=" * 70)
    print("COMPARAÇÃO LADO A LADO: INT8 (Produção) vs FP32 (Referência)")
    print("=" * 70)

    models = [DEFAULT_MODEL_NAME, FALLBACK_MODEL_NAME]
    dummy = np.random.randint(0, 256, (224, 224, 3), dtype=np.uint8)

    for m_name in models:
        det = CustomONNXDetector(model_path=m_name)
        if not det.load_model():
            # Tenta dentro de backend/models
            det = CustomONNXDetector(model_path=BACKEND_DIR / "models" / m_name)
            det.load_model()

        if not det.is_loaded:
            print(f"  [AVISO] Não foi possível carregar {m_name}")
            continue

        file_size_mb = det.model_path.stat().st_size / (1024 * 1024) if det.model_path else 0.0

        # Warmup
        for _ in range(3):
            det.predict_single(dummy)

        lats = []
        res = None
        for _ in range(num_runs):
            res = det.predict_single(dummy)
            lats.append(res["latency_ms"])

        print(f"\n* Modelo: {m_name} ({file_size_mb:.2f} MB)")
        print(f"  Input: '{det.input_name}' | Output: '{det.output_name}'")
        print(f"  Latência Média: {np.mean(lats):.2f} ms (min: {np.min(lats):.2f} ms, max: {np.max(lats):.2f} ms)")
        print(f"  FPS Estimado:   {1000.0 / np.mean(lats):.1f} FPS")
        if res:
            print(f"  Exemplo de Logits: {res['logits']}")
            print(f"  Exemplo de Probs:  Real={res['prob_real']:.4f}, Fake={res['prob_fake']:.4f}")

    print("\n" + "=" * 70 + "\n")


def main():
    parser = argparse.ArgumentParser(description="Teste e Validação do Detector ONNX EfficientNet-B0")
    parser.add_argument("--video", type=str, help="Caminho do arquivo de vídeo para validação")
    parser.add_argument("--image", type=str, help="Caminho da imagem para teste de inferência única")
    parser.add_argument("--model", type=str, default=DEFAULT_MODEL_NAME, help=f"Modelo a usar (padrão: {DEFAULT_MODEL_NAME})")
    parser.add_argument("--max-frames", type=int, default=150, help="Número máximo de frames a analisar do vídeo")
    parser.add_argument("--stride", type=int, default=1, help="Passo de amostragem de frames do vídeo")
    parser.add_argument("--benchmark", action="store_true", help="Executa benchmark sintético de latência")
    parser.add_argument("--compare", action="store_true", help="Compara INT8 vs FP32 lado a lado")

    args = parser.parse_args()

    # Define modelo a ser usado
    detector = CustomONNXDetector(model_path=args.model)
    if not detector.load_model():
        # Tenta em backend/models
        detector = CustomONNXDetector(model_path=BACKEND_DIR / "models" / args.model)
        detector.load_model()

    if not detector.is_loaded:
        sys.exit(f"Erro fatal: Modelo '{args.model}' não pôde ser carregado.")

    if args.compare:
        compare_models()
    elif args.video:
        run_on_video(detector, Path(args.video), max_frames=args.max_frames, stride=args.stride)
    elif args.image:
        run_on_image(detector, Path(args.image))
    elif args.benchmark:
        run_benchmark(detector)
    else:
        print("\n=== Escudo ao Vivo - Teste do Modelo EfficientNet-B0 ONNX ===")
        print(f"Modelo padrão carregado com sucesso: {detector.model_file_name}")
        print("Executando teste rápido de integridade e benchmark...\n")
        run_benchmark(detector, num_runs=15)
        print("Dicas de uso:")
        print("  Para testar um vídeo real:    python scripts/test_inference_video.py --video meu_video_real.mp4")
        print("  Para testar um deepfake:      python scripts/test_inference_video.py --video meu_deepfake.mp4")
        print("  Para testar uma imagem:       python scripts/test_inference_video.py --image foto.jpg")
        print("  Para comparar INT8 e FP32:    python scripts/test_inference_video.py --compare\n")


if __name__ == "__main__":
    main()
