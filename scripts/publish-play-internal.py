"""Publish only the internal track of Didaske using the Google Play Publishing API."""
import json
import os
import urllib.request
from pathlib import Path

PACKAGE = "com.didaske.Didaske.Dev"
ROOT = "https://androidpublisher.googleapis.com"
BASE = f"/androidpublisher/v3/applications/{PACKAGE}/edits"

def request(method, path, body=None, *, bundle=None):
    headers = {"Authorization": "Bearer " + os.environ["PLAY_ACCESS_TOKEN"]}
    if bundle is not None:
        headers.update({"Content-Type": "application/octet-stream", "Content-Length": str(bundle.stat().st_size)})
        with bundle.open("rb") as f:
            with urllib.request.urlopen(urllib.request.Request(ROOT + path, data=f, headers=headers, method=method), timeout=600) as response:
                return json.load(response)
    if body is not None:
        headers["Content-Type"] = "application/json"
        body = json.dumps(body).encode()
    with urllib.request.urlopen(urllib.request.Request(ROOT + path, data=body, headers=headers, method=method), timeout=60) as response:
        return json.load(response) if response.status != 204 else None

def publish(call, bundle, version):
    edit = call("POST", BASE, {})["id"]
    path = f"{BASE}/{edit}"
    committed = False
    try:
        track = call("GET", f"{path}/tracks/internal")
        existing = [int(code) for release in track.get("releases", []) for code in release.get("versionCodes", [])]
        if existing and max(existing) >= version:
            print("Internal track already has this or a newer version; not replacing it")
            return
        uploaded = call("POST", f"/upload{path}/bundles?uploadType=media", bundle=bundle)
        if int(uploaded["versionCode"]) != version:
            raise RuntimeError("Uploaded version code mismatch")
        call("PUT", f"{path}/tracks/internal", {"track": "internal", "releases": [{"versionCodes": [str(version)], "status": "completed"}]})
        call("POST", f"{path}:commit")
        committed = True
        print(f"Published internal version {version}")
    finally:
        if not committed:
            call("DELETE", path)

if __name__ == "__main__":
    publish(request, Path("release/Didaske-android-arm64.aab"), int(os.environ["ANDROID_VERSION_CODE"]))
