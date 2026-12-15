#!/usr/bin/env bash
set -euo pipefail
root=$(realpath "${1:?signed repository root}")
id=com.didaske.Didaske.Dev
arch=$(flatpak --default-arch)
ref="app/$id/$arch/alpha"
tmp=$(mktemp -d)
trap 'kill "$server" 2>/dev/null || true; rm -rf "$tmp"' EXIT
# Fresh per-job Flatpak user installation; no production profile is touched.
export XDG_DATA_HOME="$tmp/data"
export XDG_CACHE_HOME="$tmp/cache"
export XDG_CONFIG_HOME="$tmp/config"
mkdir -p "$tmp/http"
ln -s "$root/previous/repo" "$tmp/http/repo"
python3 -m http.server 8765 --bind 127.0.0.1 --directory "$tmp/http" > "$tmp/http.log" 2>&1 &
server=$!
for i in {1..20}; do curl -fsS http://127.0.0.1:8765/repo/summary -o /dev/null && break; sleep 1; done
flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo
flatpak install --user -y --noninteractive flathub org.gnome.Platform//51
sed 's|^Url=.*|Url=http://127.0.0.1:8765/repo/|' "$root/flatpak/didaske.flatpakrepo" > "$tmp/test.flatpakrepo"
flatpak remote-add --user didaske "$tmp/test.flatpakrepo"
flatpak install --user -y --noninteractive didaske "$ref"
old=$(flatpak info --user --show-commit "$ref")
flatpak run --branch=alpha "$id" --self-test
flatpak run --branch=alpha --command=sh "$id" -ec 'printf "persistent-alpha-profile" > "$XDG_DATA_HOME/didaske-ci-marker"'
ln -s "$root/flatpak/repo" "$tmp/http/next"
mv -Tf "$tmp/http/next" "$tmp/http/repo"
flatpak update --user -y --noninteractive "$ref"
new=$(flatpak info --user --show-commit "$ref")
[[ "$old" != "$new" && "$new" == "$(cat "$root/flatpak/$arch.commit")" ]]
flatpak run --branch=alpha --command=sh "$id" -ec 'test "$(cat "$XDG_DATA_HOME/didaske-ci-marker")" = persistent-alpha-profile; ! ldd /app/bin/didaske | grep "not found"'
flatpak run --branch=alpha "$id" --self-test
# The final signed commit must not install with an unrelated key.
gpgdir="$tmp/gnupg"; mkdir -m700 "$gpgdir"
gpg --homedir "$gpgdir" --batch --pinentry-mode loopback --passphrase '' --quick-generate-key 'Wrong test key' rsa2048 sign 1d
gpg --homedir "$gpgdir" --batch --export > "$tmp/wrong.gpg"
ostree --repo="$tmp/wrong-repo" init --mode=archive
ostree --repo="$tmp/wrong-repo" remote add --gpg-import="$tmp/wrong.gpg" --set=gpg-verify-summary=true wrong http://127.0.0.1:8765/repo/
if ostree --repo="$tmp/wrong-repo" pull --mirror wrong "$ref"; then
  echo 'Unexpectedly accepted incorrect signing key' >&2; exit 1
fi
echo "Verified signed HTTP update $old -> $new and persistent sandbox data"
