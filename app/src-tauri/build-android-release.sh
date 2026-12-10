#!/usr/bin/env bash
# Run from app/ with the Android SDK and Rust target configured.
set -euo pipefail
npm run tauri -- android init --ci --skip-targets-install
python3 -c 'import json,os; print(json.dumps({"version":os.environ["DIDASKE_VERSION"],"bundle":{"android":{"versionCode":int(os.environ["ANDROID_VERSION_CODE"])}}}))' > "$RUNNER_TEMP/android.json"
npm run tauri -- android build --ci --target aarch64 --apk --config "$RUNNER_TEMP/android.json"
