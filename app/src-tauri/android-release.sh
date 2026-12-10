#!/usr/bin/env bash
# Sign a release APK with the caller's key, validate identity and stage it.
set -euo pipefail
trap 'echo "::error::Android release validation failed at line $LINENO"' ERR
for setting in ANDROID_KEYSTORE_BASE64 ANDROID_KEY_ALIAS ANDROID_STORE_PASSWORD ANDROID_KEY_PASSWORD ANDROID_CERT_SHA256; do
  if [[ -z "${!setting:-}" ]]; then echo "::error::Missing Android release setting $setting"; exit 1; fi
done
umask 077
scratch=$(mktemp -d "$RUNNER_TEMP/android-release.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
key="$scratch/android-release.jks"
printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$key"
shopt -s globstar nullglob
packages=(app/src-tauri/gen/android/app/build/outputs/apk/**/*release*.apk)
if [[ "${#packages[@]}" -ne 1 ]]; then
  echo "::error::Expected one release APK, found ${#packages[@]}"
  exit 1
fi
sdk="$ANDROID_HOME/build-tools/37.0.0"
echo "Aligning release APK"
"$sdk/zipalign" -P 16 -f 4 "${packages[0]}" "$scratch/aligned.apk"
echo "Signing APK"
"$sdk/apksigner" sign --ks "$key" --ks-key-alias "$ANDROID_KEY_ALIAS" --ks-pass env:ANDROID_STORE_PASSWORD --key-pass env:ANDROID_KEY_PASSWORD --out "$scratch/signed.apk" "$scratch/aligned.apk"
echo "Verifying APK signature and certificate"
"$sdk/apksigner" verify --print-certs-pem "$scratch/signed.apk" > "$scratch/apk-cert"
echo "Inspecting APK manifest and native libraries"
"$sdk/aapt" dump badging "$scratch/signed.apk" > "$scratch/apk-badging"
python3 app/src-tauri/verify-android-release.py "$scratch/signed.apk" "$scratch/apk-cert" "$scratch/apk-badging"
echo "Checking final APK alignment"
"$sdk/zipalign" -c -P 16 4 "$scratch/signed.apk"
mkdir -p release
cp "$scratch/signed.apk" release/Didaske-android-arm64.apk
