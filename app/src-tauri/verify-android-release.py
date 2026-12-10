"""Check a signed Android release's public metadata without logging credentials."""
import os
from pathlib import Path
import re
import sys
import zipfile


def verify(apk, certificates, badging, expected_cert, version, version_code):
    signers = re.findall(r"^Signer #[0-9]+ certificate SHA-256 digest:\s*([0-9a-fA-F]{64})\s*$",
                         certificates, re.MULTILINE)
    if not re.fullmatch(r"[a-f0-9]{64}", expected_cert):
        raise ValueError("Expected certificate fingerprint must contain 64 lowercase hexadecimal digits")
    if len(signers) != 1 or signers[0].lower() != expected_cert:
        raise ValueError(f"APK signing certificate mismatch: expected one matching signer, found {len(signers)}")
    package = next((line for line in badging.splitlines() if line.startswith("package:")), "")
    fields = dict(re.findall(r"([A-Za-z][A-Za-z0-9]*)='([^']*)'", package))
    expected = {"name": "com.didaske.Didaske.Dev", "versionCode": str(version_code), "versionName": version}
    for key, value in expected.items():
        if fields.get(key) != value:
            raise ValueError(f"APK {key} mismatch: expected {value!r}, got {fields.get(key)!r}")
    if re.search(r"^application-debuggable(?:\s|$)", badging, re.MULTILINE):
        raise ValueError("Release APK must not be debuggable")
    with zipfile.ZipFile(apk) as archive:
        names = archive.namelist()
        abis = {name.split("/")[1] for name in names
                if re.fullmatch(r"lib/[^/]+/[^/]+\.so", name)}
        if abis != {"arm64-v8a"}:
            raise ValueError(f"APK native library ABIs mismatch: {sorted(abis)!r}")
        if "lib/arm64-v8a/libdidaske_lib.so" not in names:
            raise ValueError("APK is missing the Didaske native library")
    print(f"Verified Android package {expected['name']} {version} (code {version_code}), ARM64, non-debuggable")


if __name__ == "__main__":
    try:
        verify(sys.argv[1], Path(sys.argv[2]).read_text(), Path(sys.argv[3]).read_text(),
               os.environ["ANDROID_CERT_SHA256"], os.environ["DIDASKE_VERSION"],
               os.environ["ANDROID_VERSION_CODE"])
    except (ValueError, KeyError, OSError, zipfile.BadZipFile) as error:
        sys.exit(f"Android release validation: {error}")
