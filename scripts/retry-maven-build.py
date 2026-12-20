"""Retry Android build commands only on an explicit Maven Central HTTP 429."""
import re
import subprocess
import sys
import time

DELAYS = (60, 120, 240)
THROTTLED = re.compile(
    r"https://(?:repo\.maven\.apache\.org|repo1\.maven\.org)/[^\s]*.*"
    r"Received status code 429\b"
)
# Gradle also reports the URL and HTTP status on adjacent, nested lines.
MAVEN_REQUEST = re.compile(
    r"^\s*>\s*Could not (?:GET|HEAD) 'https://(?:repo\.maven\.apache\.org|repo1\.maven\.org)/[^\s']+'\.?\s*$"
)
STATUS_429 = re.compile(r"^\s*>\s*Received status code 429\b")


def run_once(command):
    throttled = False
    previous_maven_request = False
    with subprocess.Popen(
        command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, errors="replace", bufsize=1,
    ) as process:
        for line in process.stdout:
            print(line, end="", flush=True)
            throttled |= bool(
                THROTTLED.search(line)
                or (previous_maven_request and STATUS_429.search(line))
            )
            previous_maven_request = bool(MAVEN_REQUEST.search(line))
        status = process.wait()
    return (status if status >= 0 else 128 - status), throttled


def retry(command):
    for attempt in range(len(DELAYS) + 1):
        status, throttled = run_once(command)
        if status == 0:
            return 0
        if not throttled or attempt == len(DELAYS):
            return status
        delay = DELAYS[attempt]
        print(
            f"Maven Central HTTP 429; build failed (exit {status}). "
            f"Retrying in {delay}s ({attempt + 2}/{len(DELAYS) + 1}).",
            flush=True,
        )
        time.sleep(delay)
    raise AssertionError("unreachable")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("Usage: retry-maven-build.py COMMAND [ARG ...]")
    sys.exit(retry(sys.argv[1:]))
