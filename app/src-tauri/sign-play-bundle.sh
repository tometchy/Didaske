#!/usr/bin/env bash
# Called from the repository root, with an upload key (not the Play app signing key).
set -euo pipefail
for setting in ANDROID_KEYSTORE_BASE64 ANDROID_KEY_ALIAS ANDROID_STORE_PASSWORD ANDROID_KEY_PASSWORD ANDROID_CERT_SHA256 ANDROID_VERSION_CODE DIDASKE_VERSION; do
  if [[ -z "${!setting:-}" ]]; then echo "::error::Missing $setting"; exit 1; fi
done
umask 077
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
key="$scratch/upload.p12"
printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$key"
shopt -s globstar nullglob
bundles=(app/src-tauri/gen/android/app/build/outputs/bundle/**/*release*.aab)
test "${#bundles[@]}" -eq 1
# Pin the official bundletool binary and verify its digest before executing it.
curl --fail --silent --show-error --location --retry 3 https://github.com/google/bundletool/releases/download/1.18.3/bundletool-all-1.18.3.jar -o "$scratch/bundletool.jar"
echo "a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29  $scratch/bundletool.jar" | sha256sum --check
jarsigner -keystore "$key" -storepass:env ANDROID_STORE_PASSWORD -keypass:env ANDROID_KEY_PASSWORD -signedjar "$scratch/signed.aab" "${bundles[0]}" "$ANDROID_KEY_ALIAS"
LC_ALL=C jarsigner -verify -verbose "$scratch/signed.aab" > "$scratch/verification"
grep -q 'jar verified\.' "$scratch/verification"
if grep -qi 'unsigned entries' "$scratch/verification"; then echo '::error::Unsigned AAB entries'; exit 1; fi
keytool -printcert -rfc -jarfile "$scratch/signed.aab" > "$scratch/cert.pem"
java -jar "$scratch/bundletool.jar" validate --bundle="$scratch/signed.aab"
java -jar "$scratch/bundletool.jar" dump manifest --bundle="$scratch/signed.aab" --module=base > "$scratch/manifest.xml"
python3 - "$scratch/signed.aab" "$scratch/cert.pem" "$scratch/manifest.xml" <<'PY'
import hashlib, os, re, ssl, sys, xml.etree.ElementTree as ET, zipfile
from pathlib import Path
bundle, cert, manifest = sys.argv[1:]
certs = re.findall(r"-----BEGIN CERTIFICATE-----.*?-----END CERTIFICATE-----", Path(cert).read_text(), re.S)
digests = {hashlib.sha256(ssl.PEM_cert_to_DER_cert(c)).hexdigest() for c in certs}
if digests != {os.environ["ANDROID_CERT_SHA256"].lower()}:
    raise SystemExit("AAB signer does not match the pinned upload certificate")
root = ET.parse(manifest).getroot()
ns = "{http://schemas.android.com/apk/res/android}"
expected = {"package": "com.didaske.Didaske.Dev", ns+"versionCode": os.environ["ANDROID_VERSION_CODE"], ns+"versionName": os.environ["DIDASKE_VERSION"]}
for field, value in expected.items():
    if root.get(field) != value:
        raise SystemExit(f"AAB manifest mismatch: {field}: {root.get(field)!r} != {value!r}")
if root.find("application").get(ns+"debuggable", "false") != "false":
    raise SystemExit("Debuggable AAB")
with zipfile.ZipFile(bundle) as z:
    libs = [n for n in z.namelist() if n.startswith("base/lib/") and n.endswith(".so")]
    if not libs or any(not n.startswith("base/lib/arm64-v8a/") for n in libs):
        raise SystemExit("Expected ARM64-only native libraries")
print("Verified signed ARM64 Play bundle, identity, version and upload certificate")
PY
mkdir -p release
cp "$scratch/signed.aab" release/Didaske-android-arm64.aab
