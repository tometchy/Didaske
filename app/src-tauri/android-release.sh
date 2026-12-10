#!/usr/bin/env bash
# Sign a release APK with the caller's key, validate identity and stage it.
set -euo pipefail
for setting in ANDROID_KEYSTORE_BASE64 ANDROID_KEY_ALIAS ANDROID_STORE_PASSWORD ANDROID_KEY_PASSWORD ANDROID_CERT_SHA256; do
  if [[ -z "${!setting}" ]]; then echo "::error::Missing Android release setting $setting"; exit 1; fi
done
umask 077
scratch=$(mktemp -d "$RUNNER_TEMP/android-release.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
key="$scratch/android-release.jks"
printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$key"
shopt -s globstar nullglob
packages=(app/src-tauri/gen/android/app/build/outputs/apk/**/*release*.apk)
test "${#packages[@]}" -eq 1
sdk="$ANDROID_HOME/build-tools/37.0.0"
mkdir -p release
output=release/Didaske-android-arm64.apk
"$sdk/zipalign" -P 16 -f 4 "${packages[0]}" "$scratch/aligned.apk"
"$sdk/apksigner" sign --ks "$key" --ks-key-alias "$ANDROID_KEY_ALIAS" --ks-pass env:ANDROID_STORE_PASSWORD --key-pass env:ANDROID_KEY_PASSWORD --out "$output" "$scratch/aligned.apk"
"$sdk/apksigner" verify --print-certs "$output" > "$scratch/apk-cert"
cert=$(sed -n 's/^Signer #1 certificate SHA-256 digest: //p' "$scratch/apk-cert")
test "$cert" = "$ANDROID_CERT_SHA256"
"$sdk/aapt" dump badging "$output" > "$scratch/apk-badging"
grep -F "package: name='com.didaske.Didaske.Dev' versionCode='$ANDROID_VERSION_CODE' versionName='$DIDASKE_VERSION'" "$scratch/apk-badging"
grep -Eq "^native-code: 'arm64-v8a'[[:space:]]*$" "$scratch/apk-badging"
if grep -q '^application-debuggable' "$scratch/apk-badging"; then exit 1; fi
"$sdk/zipalign" -c -P 16 4 "$output"

