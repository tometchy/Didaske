"""Publish a verified bundle to internal testing, then promote it separately."""
import argparse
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
        data = response.read()
        return json.loads(data) if data else None

def versions(track, status=None):
    return {int(code) for release in track.get("releases", [])
            if status is None or release.get("status") == status
            for code in release.get("versionCodes", [])}

def internal_track(tracks):
    # Existing Play apps commonly use "internal"; Google also documents "qa".
    for name in ("internal", "qa"):
        if name in tracks:
            return tracks[name]
    raise RuntimeError("No recognized internal testing track; configure it in Play Console")

def publish(call, bundle, version, channel="internal"):
    if channel not in ("internal", "production"):
        raise ValueError("Unsupported channel")
    edit = call("POST", BASE, {})["id"]
    path = f"{BASE}/{edit}"
    committed = False
    try:
        tracks = {t["track"]: t for t in call("GET", f"{path}/tracks")["tracks"]}
        internal = internal_track(tracks)
        target = internal if channel == "internal" else tracks["production"]
        name = target["track"]
        existing = versions(target)
        if any(code > version for code in existing) or version in versions(target, "completed"):
            print(f"{channel}: equal or newer release already exists; no change")
            return
        if channel == "internal":
            # A prior successful manual upload or interrupted rollout may already
            # have registered the version code. Never attempt a duplicate upload.
            bundles = call("GET", f"{path}/bundles").get("bundles", [])
            if not any(int(b["versionCode"]) == version for b in bundles):
                uploaded = call("POST", f"/upload{path}/bundles?uploadType=media", bundle=bundle)
                if int(uploaded["versionCode"]) != version:
                    raise RuntimeError("Uploaded version code mismatch")
        else:
            if version not in versions(internal, "completed"):
                if any(code > version for code in versions(internal, "completed")):
                    print("Production candidate superseded by newer internal version; no downgrade")
                    return
                raise RuntimeError("Production requires this version on the completed internal track")
            # Promote the exact same Play-hosted bundle, without uploading again.
        call("PUT", f"{path}/tracks/{name}", {"track": name, "releases": [{"versionCodes": [str(version)], "status": "completed"}]})
        # Submit production immediately for review, never silently save a draft
        # or retry with changesNotSentForReview=true. Standard Publishing then
        # releases it automatically when Google approves it.
        suffix = "?changesNotSentForReview=false" if channel == "production" else ""
        call("POST", f"{path}:commit{suffix}")
        committed = True
        print(f"Committed {channel} version {version}")
    finally:
        if not committed:
            call("DELETE", path)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("channel", choices=("internal", "production"))
    args = parser.parse_args()
    publish(request, Path("release/Didaske-android-arm64.aab"), int(os.environ["ANDROID_VERSION_CODE"]), args.channel)
