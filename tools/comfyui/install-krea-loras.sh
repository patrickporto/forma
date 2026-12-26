#!/usr/bin/env bash
# Instala um LoRA Krea 2 no diretório models/loras do ComfyUI.
# Uso: bash tools/comfyui/install-krea-loras.sh <comfyui_dir> <arquivo.safetensors>
set -euo pipefail

COMFY_DIR="${1:?Uso: $0 <comfyui_dir> <arquivo.safetensors>}"
SRC="${2:?Uso: $0 <comfyui_dir> <arquivo.safetensors>}"

[ -f "$SRC" ] || { echo "Arquivo não encontrado: $SRC" >&2; exit 1; }

DEST_DIR="$COMFY_DIR/models/loras"
mkdir -p "$DEST_DIR"

# Remove arquivos corrompidos anteriores (HTML de login) com o mesmo nome
DEST="$DEST_DIR/$(basename "$SRC")"
if [ -f "$DEST" ] && head -c 15 "$DEST" | grep -q '<!doctype html'; then
  echo "Removendo $DEST (HTML de login, não um .safetensors)"
  rm "$DEST"
fi

cp -v "$SRC" "$DEST"
echo "SHA-256:"
sha256sum "$DEST"
echo "Instalado: $DEST"
