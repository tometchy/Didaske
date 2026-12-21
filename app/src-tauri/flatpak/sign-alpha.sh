#!/usr/bin/env bash
# Only a master publication job may supply the production key. PRs use disposable keys.
set -euo pipefail
stages=$(realpath "${1:?staging root}")
out=$(realpath -m "${2:?output root}")
version=${3:?version}
source_sha=${4:?source SHA}
production=${5:?true or false}
[[ "$version" =~ ^0\.1\.[0-9]+$ && "$source_sha" =~ ^[0-9a-f]{40}$ ]]
export GNUPGHOME=$(mktemp -d)
chmod 700 "$GNUPGHOME"
trap 'gpgconf --kill all || true; rm -rf "$GNUPGHOME"' EXIT
if [[ "$production" == true ]]; then
  test -n "${DIDASKE_FLATPAK_GPG_KEY_BASE64:-}" || { echo "Missing github-pages signing secret DIDASKE_FLATPAK_GPG_KEY_BASE64" >&2; exit 1; }
  printf '%s' "$DIDASKE_FLATPAK_GPG_KEY_BASE64" | base64 -d | gpg --batch --import
  mapfile -t keys < <(gpg --batch --with-colons --list-secret-keys | awk -F: '$1=="sec"{primary=1;next} primary && $1=="fpr"{print $10;primary=0}')
  [[ "${#keys[@]}" -eq 1 ]] || { echo 'Expected exactly one primary signing key' >&2; exit 1; }
  fingerprint="${keys[0]}"
  [[ -z "${DIDASKE_FLATPAK_GPG_FINGERPRINT:-}" || "$fingerprint" == "$DIDASKE_FLATPAK_GPG_FINGERPRINT" ]] || { echo 'Signing fingerprint mismatch' >&2; exit 1; }
else
  gpg --batch --pinentry-mode loopback --passphrase '' --quick-generate-key 'Didaske CI rehearsal' rsa3072 sign 1d
  fingerprint=$(gpg --batch --with-colons --list-secret-keys | awk -F: '$1=="fpr"{print $10;exit}')
fi
[[ "$fingerprint" =~ ^[0-9A-F]{40}$ ]]
gpg --batch --list-secret-keys "$fingerprint" >/dev/null
mkdir -p "$out/flatpak/repo" "$out/previous"
repo="$out/flatpak/repo"
ostree --repo="$repo" init --mode=archive
gpg --batch --export "$fingerprint" > "$out/flatpak/public.gpg"
id=com.didaske.Didaske.Dev
mirror=https://tometchy.github.io/Didaske-Flatpak
base=https://didaske.com/flatpak
# Once the owner has confirmed migration on the real device, the legacy
# origin is metadata-only. Restore the previous signed state from the mirror.
if [[ "$production" == true && "${DIDASKE_FLATPAK_SPLIT:-}" == true ]]; then
  base=$mirror
fi
# Restore the last successfully deployed signed state, not a short-lived CI cache.
# A transport failure or incomplete existing repository is not a bootstrap.
if [[ "$production" == true ]]; then
  code=$(curl --silent --show-error --retry 3 -H 'Cache-Control: no-cache' -o "$out/old-version" -w '%{http_code}' "$base/version.txt")
  case "$code" in
    200)
      curl --fail --silent --show-error --retry 3 "$base/version.txt.asc" -o "$out/old-version.asc"
      gpgv --keyring "$out/flatpak/public.gpg" "$out/old-version.asc" "$out/old-version"
      read -r old_version old_sha < "$out/old-version"
      [[ "$old_version" =~ ^0\.1\.[0-9]+$ && "$old_sha" =~ ^[0-9a-f]{40}$ ]]
      if (( 10#${old_version##*.} > 10#${version##*.} )); then
        echo 'Refusing to overwrite a newer published Flatpak' >&2; exit 1
      fi
      if [[ "$old_version" == "$version" && "$old_sha" != "$source_sha" ]]; then
        echo 'Version reused for another revision' >&2; exit 1
      fi
      ostree --repo="$repo" remote add --gpg-import="$out/flatpak/public.gpg" --set=gpg-verify-summary=true previous "$base/repo/"
      for arch in aarch64 x86_64; do
        ostree --repo="$repo" pull --mirror --depth=0 previous "app/$id/$arch/alpha"
      done
      ostree --repo="$repo" remote delete previous
      ;;
    404)
      [[ "$base" != "$mirror" ]] || { echo 'Split requires a previously deployed mirror' >&2; exit 1; }
      status=$(curl --silent --show-error --retry 3 -o /dev/null -w '%{http_code}' "$base/repo/config")
      [[ "$status" == 404 ]] || { echo 'Partial existing repository; refusing bootstrap' >&2; exit 1; }
      ;;
    *) echo "Unexpected previous version HTTP $code" >&2; exit 1 ;;
  esac
fi
update() {
  flatpak build-update-repo --gpg-sign="$fingerprint" --gpg-homedir="$GNUPGHOME" \
    --title='Didaske ALPHA' --default-branch=alpha --prune --prune-depth=0 "$repo"
}
import() {
  local label=$1 arch ref
  for arch in aarch64 x86_64; do
    ref="app/$id/$arch/alpha"
    flatpak build-commit-from --src-repo="$stages/$arch" --src-ref="$ref" \
      --gpg-sign="$fingerprint" --gpg-homedir="$GNUPGHOME" --untrusted \
      --force --subject="$label" --no-update-summary "$repo" "$ref"
  done
  update
}
# First publication and PRs rehearse an update between distinct signed commits.
# Later production runs use the actual previous public app.
if ! ostree --repo="$repo" rev-parse "app/$id/aarch64/alpha" >/dev/null 2>&1; then
  import 'Didaske update rehearsal baseline'
else
  update
fi
cp -a "$repo" "$out/previous/repo"
import "Didaske $version $source_sha"
ostree --repo="$repo" fsck
for arch in aarch64 x86_64; do
  ref="app/$id/$arch/alpha"
  old=$(ostree --repo="$out/previous/repo" rev-parse "$ref")
  new=$(ostree --repo="$repo" rev-parse "$ref")
  [[ "$old" != "$new" ]]
  printf '%s\n' "$new" > "$out/flatpak/$arch.commit"
done
key=$(base64 -w0 "$out/flatpak/public.gpg")
cat > "$out/flatpak/didaske.flatpakrepo" <<EOF
[Flatpak Repo]
Title=Didaske ALPHA
Url=$mirror/repo/
Homepage=https://didaske.com/
Comment=Development testing only
DefaultBranch=alpha
GPGKey=$key
EOF
printf '%s %s\n' "$version" "$source_sha" > "$out/flatpak/version.txt"
gpg --batch --yes --local-user "$fingerprint" --armor --detach-sign "$out/flatpak/version.txt"
# Keep the destination free of redirects. Sign a separate legacy summary
# with the existing key; use a loopback destination only with disposable keys.
redirect="$mirror/repo/"
if [[ "$production" != true ]]; then
  redirect=http://127.0.0.1:8765/split-repo/
fi
mkdir -p "$out/legacy"
cp -a "$out/flatpak" "$out/legacy/flatpak"
legacy="$out/legacy/flatpak/repo"
flatpak build-update-repo --gpg-sign="$fingerprint" --gpg-homedir="$GNUPGHOME" \
  --title='Didaske ALPHA' --default-branch=alpha --redirect-url="$redirect" "$legacy"
ostree --repo="$legacy" fsck
for arch in aarch64 x86_64; do
  [[ "$(ostree --repo="$legacy" rev-parse "app/$id/$arch/alpha")" == "$(cat "$out/flatpak/$arch.commit")" ]]
done
# Never export the GPG home. Remove local OSTree scratch state and locks.
for d in "$repo" "$out/previous/repo" "$legacy"; do
  rm -rf "$d/tmp" "$d/state" "$d/transaction"
  rm -f "$d/.lock" "$d/lock"
done

