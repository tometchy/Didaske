"""Prepare the Tauri release config, signed catalog and GitHub release assets."""

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

APP = Path(__file__).resolve().parents[1]
ASSETS = {
    "linux-x86_64": ("appimage", "Didaske-linux-x86_64.AppImage"),
    "linux-aarch64": ("appimage", "Didaske-linux-aarch64.AppImage"),
    "windows-x86_64": ("nsis", "Didaske-windows-x86_64-setup.exe"),
}
CATALOG = "desktop-update.json"


def bundle_config(version, public_key, output):
    if not public_key:
        raise ValueError("Set the desktop release environment's DIDASKE_UPDATER_PUBLIC_KEY")
    output.write_text(json.dumps({
        "version": version,
        "plugins": {"updater": {"pubkey": public_key, "requireSignedVersion": True}},
    }), encoding="utf-8")


def sign(file, version):
    # The key and password are inherited from the protected job's environment.
    subprocess.run(
        ["node", APP / "node_modules/@tauri-apps/cli/tauri.js", "signer", "sign",
         "--app-version", version, file],
        cwd=APP, check=True,
    )


def stage_bundle(directory, platform, version):
    bundle, name = ASSETS[platform]
    output = directory / name
    inputs = list((APP / "src-tauri/target/release/bundle" / bundle).glob(f"*{output.suffix}"))
    if len(inputs) != 1:
        raise ValueError(f"Expected one {bundle} build, found {len(inputs)}")
    directory.mkdir(parents=True, exist_ok=True)
    shutil.copy2(inputs[0], output)
    sign(output, version)


def stage_catalog(directory, version):
    repo = json.loads((APP / "src/app-config.json").read_text(encoding="utf-8"))["repository"]
    catalog = {"version": version, "platforms": {}}
    for platform, (_, name) in ASSETS.items():
        artifact = directory / name
        with artifact.open("rb") as stream:
            checksum = hashlib.file_digest(stream, "sha256").hexdigest()
        catalog["platforms"][platform] = {
            "url": f"https://github.com/{repo}/releases/download/v{version}/{name}",
            "signature": artifact.with_name(name + ".sig").read_text(encoding="ascii").strip(),
            "sha256": checksum,
            "bytes": artifact.stat().st_size,
        }
    signed = directory / "desktop-catalog.json"
    signed.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
    sign(signed, version)
    (directory / CATALOG).write_text(json.dumps({
        "catalog": base64.b64encode(signed.read_bytes()).decode("ascii"),
        "signature": signed.with_suffix(".json.sig").read_text(encoding="ascii").strip(),
    }) + "\n", encoding="utf-8")
    signed.unlink()
    signed.with_suffix(".json.sig").unlink()


def verify_release(directory, public_key, version):
    signed = json.loads((directory / CATALOG).read_text(encoding="utf-8"))
    with tempfile.TemporaryDirectory() as temporary:
        scratch = Path(temporary)
        key = scratch / "updater.pub"
        key.write_bytes(base64.b64decode(public_key, validate=True))
        signature = scratch / "artifact.minisig"

        def verify(file, encoded):
            signature.write_bytes(base64.b64decode(encoded, validate=True))
            subprocess.run(["minisign", "-Vqm", file, "-p", key, "-x", signature], check=True)
            trusted = signature.read_text(encoding="ascii").splitlines()[2]
            if f"version:{version}" not in trusted.split():
                raise ValueError(f"Signature for {file.name} does not bind {version}")

        catalog_file = scratch / "catalog.json"
        catalog_file.write_bytes(base64.b64decode(signed["catalog"], validate=True))
        verify(catalog_file, signed["signature"])
        catalog = json.loads(catalog_file.read_text(encoding="utf-8"))
        if catalog["version"] != version or catalog["platforms"].keys() != ASSETS.keys():
            raise ValueError("Catalog version or platform list differs from the release")
        for platform, (_, name) in ASSETS.items():
            verify(directory / name, catalog["platforms"][platform]["signature"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("step", choices=("config", "bundle", "catalog", "verify"))
    parser.add_argument("version")
    parser.add_argument("path", type=Path)
    parser.add_argument("--platform", choices=ASSETS)
    args = parser.parse_args()
    if not re.fullmatch(r"0\.1\.(0|[1-9][0-9]*)", args.version) or int(args.version.split(".")[-1]) > 65535:
        parser.error("Expected a 0.1.x version whose patch fits an NSIS version field")
    if args.step == "config":
        bundle_config(args.version, os.environ.get("DIDASKE_UPDATER_PUBLIC_KEY"), args.path)
    elif args.step == "bundle":
        if not args.platform:
            parser.error("--platform is required for bundle")
        stage_bundle(args.path.resolve(), args.platform, args.version)
    elif args.step == "catalog":
        stage_catalog(args.path.resolve(), args.version)
    else:
        verify_release(args.path.resolve(), os.environ["DIDASKE_UPDATER_PUBLIC_KEY"], args.version)


if __name__ == "__main__":
    main()
