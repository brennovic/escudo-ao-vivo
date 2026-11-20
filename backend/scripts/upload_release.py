#!/usr/bin/env python3
"""Script para criar uma Release no GitHub e fazer upload do modelo ONNX v4 (~107 MB).

Uso:
    python3 backend/scripts/upload_release.py <SEU_GITHUB_TOKEN>
"""
import os
import sys
import json
import urllib.request
import urllib.error
from pathlib import Path

REPO = "Brennovic/escudo-ao-vivo"
TAG = "v4.0.0"
TITLE = "v4.0.0 - Modelo ONNX ConvNeXt-Tiny (Escudo ao Vivo)"
MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "deepfake_detector_custom.onnx"

DESCRIPTION = """### Modelo Deepfake Detector v4 (ConvNeXt-Tiny)

- **Arquivo:** `deepfake_detector_custom.onnx`
- **Tamanho:** ~107.0 MB
- **Input:** `input` (`[batch_size, 3, 224, 224]`, RGB, Normalização ImageNet)
- **Output:** `output` (`[batch_size, 2]`, Logits: 0 = Real, 1 = Fake)
- **SHA-256:** `dc4a7e667776dde7f14c7e820f054c5d063de6b54884aadd8f06b650213d5fb8`
"""

def main():
    token = sys.argv[1] if len(sys.argv) > 1 else os.getenv("GITHUB_TOKEN")
    if not token:
        print("Erro: Forneca seu GitHub Token (Personal Access Token).")
        print("Uso: python3 backend/scripts/upload_release.py <SEU_TOKEN>")
        sys.exit(1)

    if not MODEL_PATH.exists():
        print(f"Erro: Arquivo do modelo nao encontrado em {MODEL_PATH}")
        sys.exit(1)

    file_size = MODEL_PATH.stat().st_size
    print(f"Modelo encontrado: {MODEL_PATH} ({file_size / (1024*1024):.2f} MB)")

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Escudo-Release-Uploader"
    }

    # 1. Criar Release
    print(f"Criando Release {TAG} no GitHub...")
    payload = json.dumps({
        "tag_name": TAG,
        "name": TITLE,
        "body": DESCRIPTION,
        "draft": False,
        "prerelease": False
    }).encode("utf-8")

    req = urllib.request.Request(
        f"https://api.github.com/repos/{REPO}/releases",
        data=payload,
        headers={**headers, "Content-Type": "application/json"},
        method="POST"
    )

    try:
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode())
            upload_url = data["upload_url"].split("{")[0]
            release_html = data["html_url"]
            print(f"Release criada com sucesso: {release_html}")
    except urllib.error.HTTPError as e:
        err = e.read().decode()
        if e.code == 422 and "already_exists" in err:
            print("Release já existe! Buscando release existente...")
            req_get = urllib.request.Request(f"https://api.github.com/repos/{REPO}/releases/tags/{TAG}", headers=headers)
            with urllib.request.urlopen(req_get) as resp:
                data = json.loads(resp.read().decode())
                upload_url = data["upload_url"].split("{")[0]
                release_html = data["html_url"]
        else:
            print(f"Erro ao criar release ({e.code}): {err}")
            sys.exit(1)

    # 2. Upload do Asset .onnx
    asset_name = "deepfake_detector_custom.onnx"
    upload_endpoint = f"{upload_url}?name={asset_name}"
    print(f"Fazendo upload de {asset_name} ({file_size / (1024*1024):.2f} MB) para a Release...")

    with open(MODEL_PATH, "rb") as f:
        file_data = f.read()

    req_upload = urllib.request.Request(
        upload_endpoint,
        data=file_data,
        headers={
            **headers,
            "Content-Type": "application/octet-stream",
            "Content-Length": str(file_size)
        },
        method="POST"
    )

    try:
        with urllib.request.urlopen(req_upload) as resp:
            asset_data = json.loads(resp.read().decode())
            download_url = asset_data["browser_download_url"]
            print("\n=======================================================")
            print(f"Sucesso! Modelo v4 publicado na Release:")
            print(f"Release: {release_html}")
            print(f"Download direto: {download_url}")
            print("=======================================================")
    except urllib.error.HTTPError as e:
        print(f"Erro no upload ({e.code}): {e.read().decode()}")
        sys.exit(1)

if __name__ == "__main__":
    main()
