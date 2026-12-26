#!/usr/bin/env bash
set -euo pipefail

binary=$(realpath "${1:?Pass the compiled Didaske executable}")
output=$(realpath -m "${2:?Pass a destination directory}")
assets=$(cd "$(dirname "$0")" && pwd)
repo=$(realpath "$assets/../../..")
app_id=com.didaske.Didaske.Dev

mkdir -p "$output"
install -m755 "$binary" "$output/Didaske-linux-aarch64-musl-preview"
install -m755 "$assets/install-user.sh" "$output/install-user.sh"
install -m644 "$assets/../flatpak/$app_id.desktop" "$output/$app_id.desktop"
install -m644 "$assets/../icons/icon.png" "$output/icon-128.png"
install -m644 "$assets/../icons/256x256.png" "$output/icon-256.png"
install -m644 "$assets/../icons/512x512.png" "$output/icon-512.png"
install -m644 "$assets/../../public/favicon.svg" "$output/icon.svg"
install -m644 "$repo/LICENSE" "$output/LICENSE"
install -m644 "$repo/THIRD_PARTY_LICENSES.md" "$output/THIRD_PARTY_LICENSES.md"