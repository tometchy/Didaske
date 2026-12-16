#!/usr/bin/env bash
# Run from app/ with the Android SDK and Rust target configured.
set -euo pipefail
# Set the version before generating the Gradle project, and keep it available
# throughout the build rather than relying solely on a CLI override after init.
config=src-tauri/tauri.android.conf.json
if [[ -e "$config" ]]; then
  echo '::error::Unexpected existing Android platform config; merge version settings explicitly.'
  exit 1
fi
trap 'rm -f "$config"' EXIT
python3 -c 'import json,os; print(json.dumps({"version":os.environ["DIDASKE_VERSION"],"bundle":{"android":{"versionCode":int(os.environ["ANDROID_VERSION_CODE"]),"autoIncrementVersionCode":False}}}))' > "$config"
npm run tauri -- android init --ci --skip-targets-install
npm run tauri -- icon public/favicon.svg --ios-color "#faf8f2"
# Keep the existing direct APK default; callers can explicitly request AAB too.
if [[ $# -eq 0 ]]; then set -- --apk; fi
npm run tauri -- android build --ci --target aarch64 "$@"
