"""Script reproduzível de medição do modelo EfficientNet-B0 V2 fp32 (VJ-26).

Uso:
    python scripts/medir_modelo.py --modelo effb0_deepfake_fp32V2.onnx
"""
from __future__ import annotations

import argparse
import hashlib
import os
import platform
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort


def detectar_cpu() -> str:
    if platform.system() == "Windows":
        try:
            out = subprocess.check_output(
                ["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_Processor).Name"],
                text=True,
                stderr=subprocess.DEVNULL,
                timeout=5,
            ).strip()
            if out:
                return out
        except Exception:
            pass
    return platform.processor() or "desconhecida"


def main() -> None:
    parser = argparse.ArgumentParser(description="Mede specs e latência do modelo ONNX do laboratório.")
    parser.add_argument(
        "--modelo",
        default=os.getenv("VERAZ_MODEL_PATH", "effb0_deepfake_fp32V2.onnx"),
        help="Caminho do arquivo .onnx fp32 V2",
    )
    parser.add_argument("--rodadas", type=int, default=200, help="Número de inferências medidas")
    parser.add_argument("--warmup", type=int, default=20, help="Inferências de aquecimento")
    args = parser.parse_args()

    caminho = Path(args.modelo).resolve()
    if not caminho.is_file():
        print(f"ERRO: arquivo não encontrado: {caminho}", file=sys.stderr)
        sys.exit(1)

    dados = caminho.read_bytes()
    sha256 = hashlib.sha256(dados).hexdigest()
    tamanho_bytes = len(dados)

    opts = ort.SessionOptions()
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    total_cpus = os.cpu_count() or 4
    threads = max(1, total_cpus // 2) if total_cpus <= 4 else min(total_cpus, 4)
    opts.intra_op_num_threads = threads
    opts.inter_op_num_threads = 1

    t0 = time.perf_counter()
    sess = ort.InferenceSession(str(caminho), sess_options=opts, providers=["CPUExecutionProvider"])
    load_ms = (time.perf_counter() - t0) * 1000.0

    inp = sess.get_inputs()[0]
    out = sess.get_outputs()[0]

    rng = np.random.default_rng(2026)
    dummy = rng.normal(0.0, 1.0, (1, 3, 224, 224)).astype(np.float32)

    for _ in range(args.warmup):
        sess.run(None, {inp.name: dummy})

    tempos_1 = []
    for _ in range(args.rodadas):
        ti = time.perf_counter()
        sess.run(None, {inp.name: dummy})
        tempos_1.append((time.perf_counter() - ti) * 1000.0)

    # 8 quadros sequenciais (mesmo padrão do endpoint POST /api/v1/lab/analisar)
    tempos_8 = []
    for _ in range(25):
        ti = time.perf_counter()
        for _ in range(8):
            sess.run(None, {inp.name: dummy})
        tempos_8.append((time.perf_counter() - ti) * 1000.0)

    # Verificação de ausência de softmax e comportamento fora da distribuição (OOD)
    entradas_ood = {
        "zeros": np.zeros((1, 3, 224, 224), dtype=np.float32),
        "cinza_0.5": np.full((1, 3, 224, 224), 0.5, dtype=np.float32),
        "ruido_seed_1": np.random.default_rng(1).normal(0, 1, (1, 3, 224, 224)).astype(np.float32),
        "ruido_seed_2": np.random.default_rng(2).normal(0, 1, (1, 3, 224, 224)).astype(np.float32),
    }

    print(f"CPU: {detectar_cpu()} ({total_cpus} threads lógicas, intra_op={threads})")
    print(f"SO / Python / ORT: {platform.platform()} | Python {platform.python_version()} | onnxruntime {ort.__version__}")
    print(f"Arquivo: {caminho.name} | {tamanho_bytes} bytes ({tamanho_bytes / (1024 * 1024):.2f} MiB)")
    print(f"SHA-256: {sha256}")
    print(f"Entrada: {inp.name} shape={inp.shape} tipo={inp.type}")
    print(f"Saída:   {out.name} shape={out.shape} tipo={out.type}")
    print(f"Carregamento da sessão: {load_ms:.2f} ms")
    print(
        f"Latência 1 quadro (N={args.rodadas}): "
        f"p50={np.percentile(tempos_1, 50):.2f} ms | "
        f"p95={np.percentile(tempos_1, 95):.2f} ms | "
        f"p99={np.percentile(tempos_1, 99):.2f} ms | "
        f"min={np.min(tempos_1):.2f} ms | max={np.max(tempos_1):.2f} ms"
    )
    print(
        f"Latência 8 quadros sequenciais (N=25): "
        f"p50={np.percentile(tempos_8, 50):.2f} ms | p95={np.percentile(tempos_8, 95):.2f} ms"
    )
    print("Entradas sintéticas fora da distribuição (logits brutos -> softmax p_fake):")
    for nome, tensor in entradas_ood.items():
        lg = sess.run(None, {inp.name: tensor})[0]
        e = np.exp(lg - np.max(lg, axis=-1, keepdims=True))
        pr = e / np.sum(e, axis=-1, keepdims=True)
        print(f"  - {nome:14s}: logits=[{lg[0, 0]:.4f}, {lg[0, 1]:.4f}] -> p(fake)={pr[0, 1]:.4f}")


if __name__ == "__main__":
    main()
