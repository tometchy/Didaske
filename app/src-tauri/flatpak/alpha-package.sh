#!/usr/bin/env bash
# Package the versioned native executable in the same GNOME 51 runtime as dev.
set -euo pipefail
binary=$(realpath "${1:?versioned executable}")
repo=$(realpath -m "${2:?output repository}")
version=${3:?release version}
date=${4:?release date}
[[ "$version" =~ ^0\.1\.[0-9]+$ ]]
[[ "$date" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]
assets=$(cd "$(dirname "$0")" && pwd)
id=com.didaske.Didaske.Dev
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
install -m755 "$binary" "$stage/didaske"
cp "$assets/alpha-manifest.json" "$stage/manifest.json"
cp "$assets/$id.desktop" "$stage/$id.desktop"
sed -i 's/^Name=Didaske$/Name=Didaske ALPHA/' "$stage/$id.desktop"
cp "$assets/../icons/icon.png" "$stage/icon.png"
cp "$assets/../icons/256x256.png" "$stage/icon-256.png"
cp "$assets/../icons/512x512.png" "$stage/icon-512.png"
cp "$assets/../../public/favicon.svg" "$stage/icon.svg"
cp "$assets/../../../LICENSE" "$stage/LICENSE"
cp "$assets/../../../THIRD_PARTY_LICENSES.md" "$stage/THIRD_PARTY_LICENSES.md"
sed -e "s/@VERSION@/$version/g" -e "s/@DATE@/$date/g" "$assets/alpha.metainfo.xml.in" > "$stage/$id.metainfo.xml"
appstreamcli validate --no-net "$stage/$id.metainfo.xml"
flatpak-builder --user --force-clean --disable-rofiles-fuse --disable-updates \
  --default-branch=alpha --repo="$repo" "$stage/build" "$stage/manifest.json"
ostree --repo="$repo" rev-parse "app/$id/$(flatpak --default-arch)/alpha"
