#!/usr/bin/env python3
"""Script para exportar modelo ViT (Vision Transformer) para ONNX.

Baixa o modelo prithivMLmods/Deep-Fake-Detector-v2-Model (ou fallback dima806/deepfake_vs_real_image_detection),
alinha as saídas para [Real, Fake] e exporta para backend/models/deepfake_detector_custom.onnx.
"""
import os
import sys
from pathlib import Path
import torch
import torch.nn as nn
from transformers import AutoImageProcessor, AutoModelForImageClassification
import onnxruntime as ort
import numpy as np

OUTPUT_DIR = Path(__file__).resolve().parent.parent / "models"
OUTPUT_ONNX = OUTPUT_DIR / "deepfake_detector_custom.onnx"
BACKUP_OLD_ONNX = OUTPUT_DIR / "deepfake_detector_custom_convnext_v4.onnx.bak"

MODEL_CANDIDATES = [
    "prithivMLmods/Deep-Fake-Detector-v2-Model",
    "dima806/deepfake_vs_real_image_detection"
]

class AlignedViT(nn.Module):
    def __init__(self, vit_model, real_idx: int, fake_idx: int):
        super().__init__()
        self.vit = vit_model
        self.real_idx = real_idx
        self.fake_idx = fake_idx

    def forward(self, pixel_values):
        outputs = self.vit(pixel_values=pixel_values)
        logits = outputs.logits
        # Garante exatamente [batch_size, 2] com [Real, Fake]
        out_real = logits[:, self.real_idx:self.real_idx + 1]
        out_fake = logits[:, self.fake_idx:self.fake_idx + 1]
        return torch.cat([out_real, out_fake], dim=-1)

def export():
    model = None
    processor = None
    chosen_id = None

    for model_id in MODEL_CANDIDATES:
        try:
            print(f"Tentando carregar modelo: {model_id}...")
            processor = AutoImageProcessor.from_pretrained(model_id)
            model = AutoModelForImageClassification.from_pretrained(model_id)
            chosen_id = model_id
            print(f"Modelo {model_id} carregado com sucesso!")
            break
        except Exception as e:
            print(f"Falha ao carregar {model_id}: {e}")

    if model is None or processor is None:
        sys.exit("Erro fatal: Nenhum modelo ViT pôde ser baixado.")

    # Inspeciona labels
    id2label = getattr(model.config, "id2label", {0: "LABEL_0", 1: "LABEL_1"})
    print(f"Config id2label: {id2label}")

    real_idx = None
    fake_idx = None
    for idx, label in id2label.items():
        idx_int = int(idx)
        lbl_lower = str(label).lower()
        if "real" in lbl_lower or "0" in lbl_lower or "orig" in lbl_lower:
            real_idx = idx_int
        elif "fake" in lbl_lower or "1" in lbl_lower or "synth" in lbl_lower:
            fake_idx = idx_int

    # Fallback se não encontrou por string
    if real_idx is None or fake_idx is None:
        print("Aviso: Mapeamento exato não deduzido por nome, assumindo 0=Real, 1=Fake")
        real_idx = 0
        fake_idx = 1

    print(f"Mapeamento final alinhado: Real -> índice {real_idx}, Fake -> índice {fake_idx}")
    print("Saída do wrapper será: índice 0 = Real, índice 1 = Fake")

    # Informações de normalização
    mean = getattr(processor, "image_mean", [0.5, 0.5, 0.5])
    std = getattr(processor, "image_std", [0.5, 0.5, 0.5])
    print(f"\n================ NORMALIZACAO DO PROCESSOR ================")
    print(f"image_mean: {mean}")
    print(f"image_std:  {std}")
    print(f"===========================================================\n")

    # Wrapper
    model.eval()
    wrapped_model = AlignedViT(model, real_idx, fake_idx)
    wrapped_model.eval()

    # Backup do modelo atual se existir
    if OUTPUT_ONNX.exists() and not BACKUP_OLD_ONNX.exists():
        print(f"Criando backup do modelo antigo em {BACKUP_OLD_ONNX}...")
        import shutil
        shutil.copyfile(OUTPUT_ONNX, BACKUP_OLD_ONNX)

    dummy_input = torch.randn(1, 3, 224, 224, dtype=torch.float32)

    with torch.no_grad():
        test_out = wrapped_model(dummy_input)
        print(f"Teste forward PyTorch: shape={test_out.shape}, output={test_out.tolist()}")

    print(f"Exportando para ONNX em {OUTPUT_ONNX}...")
    torch.onnx.export(
        wrapped_model,
        dummy_input,
        str(OUTPUT_ONNX),
        input_names=["input"],
        output_names=["output"],
        dynamic_axes={
            "input": {0: "batch_size"},
            "output": {0: "batch_size"},
        },
        opset_version=14,
        do_constant_folding=True,
    )
    print("Exportação ONNX concluída!")

    # Validação do ONNX exportado
    print("Validando modelo ONNX com onnxruntime...")
    sess = ort.InferenceSession(str(OUTPUT_ONNX), providers=["CPUExecutionProvider"])
    inputs = sess.get_inputs()
    outputs = sess.get_outputs()
    print(f"Input ONNX:  {inputs[0].name} (shape: {inputs[0].shape})")
    print(f"Output ONNX: {outputs[0].name} (shape: {outputs[0].shape})")

    dummy_np = np.random.randn(1, 3, 224, 224).astype(np.float32)
    onnx_out = sess.run(None, {"input": dummy_np})[0]
    print(f"Inferência de teste ONNX: shape={onnx_out.shape}, values={onnx_out}")
    print(f"Tamanho do arquivo: {OUTPUT_ONNX.stat().st_size / (1024*1024):.2f} MB")
    print("\nExportação e validação concluídas com sucesso!")

if __name__ == "__main__":
    export()
