#!/bin/sh
set -eu

app_id=com.didaske.Didaske.Dev
: "${HOME:?Set HOME before installing Didaske}"
script_dir=$(CDPATH= cd "$(dirname "$0")" && pwd)
binary_source="$script_dir/Didaske-linux-aarch64-musl-preview"
desktop_source="$script_dir/$app_id.desktop"
data_home=${XDG_DATA_HOME:-"$HOME/.local/share"}

case "$HOME" in
  /*) ;;
  *) printf '%s\n' 'HOME must be an absolute path.' >&2; exit 1 ;;
esac
case "$data_home" in
  /*) ;;
  *) printf '%s\n' 'XDG_DATA_HOME must be an absolute path.' >&2; exit 1 ;;
esac

for source in \
  "$binary_source" \
  "$desktop_source" \
  "$script_dir/icon-128.png" \
  "$script_dir/icon-256.png" \
  "$script_dir/icon-512.png" \
  "$script_dir/icon.svg" \
  "$script_dir/LICENSE" \
  "$script_dir/THIRD_PARTY_LICENSES.md"
do
  if [ ! -f "$source" ]; then
    printf 'Required package file is missing: %s\n' "$source" >&2
    exit 1
  fi
done

install_dir="$HOME/.local/lib/didaske-postmarketos"
applications_dir="$data_home/applications"
icons_dir="$data_home/icons/hicolor"
installed_binary="$install_dir/didaske"

mkdir -p \
  "$install_dir" \
  "$applications_dir" \
  "$icons_dir/128x128/apps" \
  "$icons_dir/256x256/apps" \
  "$icons_dir/512x512/apps" \
  "$icons_dir/scalable/apps"

install -m755 "$binary_source" "$installed_binary"
install -m644 "$script_dir/LICENSE" "$install_dir/LICENSE"
install -m644 "$script_dir/THIRD_PARTY_LICENSES.md" "$install_dir/THIRD_PARTY_LICENSES.md"
install -m644 "$script_dir/icon-128.png" "$icons_dir/128x128/apps/$app_id.png"
install -m644 "$script_dir/icon-256.png" "$icons_dir/256x256/apps/$app_id.png"
install -m644 "$script_dir/icon-512.png" "$icons_dir/512x512/apps/$app_id.png"
install -m644 "$script_dir/icon.svg" "$icons_dir/scalable/apps/$app_id.svg"

escape_exec_argument() {
  printf '%s' "$1" |
    sed \
      -e 's/\\/\\\\/g' \
      -e 's/"/\\"/g' \
      -e 's/`/\\`/g' \
      -e 's/\$/\\$/g' \
      -e 's/%/%%/g' \
      -e 's/\\/\\\\/g'
}

desktop_tmp=$(mktemp "$applications_dir/.$app_id.desktop.XXXXXX")
trap 'rm -f "$desktop_tmp"' EXIT
trap 'exit 1' HUP INT TERM
escaped_binary=$(escape_exec_argument "$installed_binary")
found_exec=false
while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in
    Exec=*)
      printf 'Exec="%s"\n' "$escaped_binary"
      found_exec=true
      ;;
    *) printf '%s\n' "$line" ;;
  esac
done < "$desktop_source" > "$desktop_tmp"

if [ "$found_exec" != true ]; then
  printf 'Desktop entry has no Exec key: %s\n' "$desktop_source" >&2
  exit 1
fi

chmod 644 "$desktop_tmp"
mv "$desktop_tmp" "$applications_dir/$app_id.desktop"
trap - EXIT HUP INT TERM

printf '%s\n' 'Installed Didaske for this user. Open it from the Phosh app launcher.'
printf '%s\n' 'Close Didaske before installing a newer preview build.'