"""Release APK metadata contract (synthetic files; actual signing is tested in CI)."""
import base64
import hashlib
import importlib.util
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location(
    "verify_android_release", Path(__file__).resolve().parents[1] / "app/src-tauri/verify-android-release.py"
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
# Synthetic DER bytes: cryptographic APK verification is performed by apksigner
# in the release rehearsal; this tests only the certificate identity parser.
DER = b"fixture-certificate-der"
CERT = hashlib.sha256(DER).hexdigest()


def pem(der=DER):
    return "-----BEGIN CERTIFICATE-----\n" + base64.b64encode(der).decode() + "\n-----END CERTIFICATE-----\n"


SIGNERS = "Signer #1 certificate SHA-256 digest: " + CERT + "\n" + pem()
BADGING = "package: name='com.didaske.Didaske.Dev' versionCode='42' versionName='0.1.42' compileSdkVersion='37'\n"


class AndroidReleaseTest(unittest.TestCase):
    def check(self, cert=SIGNERS, badging=BADGING, libs=("lib/arm64-v8a/libdidaske_lib.so",)):
        with tempfile.TemporaryDirectory() as directory:
            apk = Path(directory) / "app.apk"
            with zipfile.ZipFile(apk, "w") as archive:
                for name in libs:
                    archive.writestr(name, b"fixture")
            module.verify(apk, cert, badging, CERT, "0.1.42", "42")

    def test_valid_metadata_does_not_depend_on_badging_native_code_format(self):
        self.check()
        self.check(badging=BADGING + "native-code: 'arm64-v8a'  \n")
        self.check(cert="Signer (minSdkVersion=28, maxSdkVersion=32) certificate SHA-256 digest: " + CERT + "\n" + pem())
        self.check(cert=pem().replace("\n", "\r\n"))
        self.check(cert=pem() + pem())
        self.check(cert="arbitrary display format\n" + pem())

    def test_wrong_version_and_package(self):
        for key, old, new in (("versionCode", "'42'", "'1'"),
                              ("versionName", "'0.1.42'", "'0.1.0'"),
                              ("name", "'com.didaske.Didaske.Dev'", "'com.other.App'")):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, key + " mismatch"):
                self.check(badging=BADGING.replace(old, new))

    def test_rejects_bad_signer_and_debug_and_abi(self):
        with self.assertRaisesRegex(ValueError, "certificate mismatch"):
            self.check(cert=pem(b"wrong-certificate"))
        with self.assertRaisesRegex(ValueError, "certificate mismatch"):
            self.check(cert=SIGNERS + pem(b"second-certificate"))
        with self.assertRaisesRegex(ValueError, "certificate mismatch"):
            self.check(cert="Signer #1 certificate SHA-256 digest: " + CERT)
        with self.assertRaisesRegex(ValueError, "certificate mismatch"):
            self.check(cert=SIGNERS + "-----BEGIN CERTIFICATE-----\n")
        with self.assertRaisesRegex(ValueError, "debuggable"):
            self.check(badging=BADGING + "application-debuggable\n")
        with self.assertRaisesRegex(ValueError, "ABIs mismatch"):
            self.check(libs=("lib/x86_64/libdidaske_lib.so",))
        with self.assertRaisesRegex(ValueError, "missing the Didaske"):
            self.check(libs=("lib/arm64-v8a/libother.so",))


if __name__ == "__main__":
    unittest.main()
