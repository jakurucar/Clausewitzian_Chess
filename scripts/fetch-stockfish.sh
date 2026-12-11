#!/usr/bin/env bash
# Fetches the Linux Fairy-Stockfish binary for the Hard bot during deploy builds.
# Pinned to the same release and CPU build (14, x86-64-modern) as the Windows
# binary the bot was developed against. The checksum was recorded on first
# download, 2026-12-11; the release publishes no checksums of its own.
set -euo pipefail

URL="https://github.com/fairy-stockfish/Fairy-Stockfish/releases/download/fairy_sf_14/fairy-stockfish_x86-64-modern"
SHA256="b99d8c94215afab3726995fcd7e0b71386e54eadcc803dce246bc462a0d4e3d8"
DEST="$(dirname "$0")/../tools/fairy-stockfish"

mkdir -p "$(dirname "$DEST")"
curl -fsSL --retry 3 -o "$DEST" "$URL"
echo "$SHA256  $DEST" | sha256sum -c -
chmod +x "$DEST"
