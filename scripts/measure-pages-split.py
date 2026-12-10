"""Measure two proposed static destinations and probe representative archive URLs locally."""
import argparse
import hashlib
import http.client
import json
import tarfile
import threading
from collections import Counter
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

# These documents and compiled assets constitute the current Pages shell.
# Everything else, including new corpus routes and all sitemap files, grows on the content origin.
SHELL = {"index.html", "404.html", "compare.html", ".vite/manifest.json"}
for locale in ("en", "pl"):
    for path in ("index.html", "App/index.html", "Help/index.html", "Search/index.html"):
        SHELL.add(f"{locale}/{path}")

PROBES = {
    "/en/": "pages",
    "/pl/Help/": "pages",
    "/compare.html": "pages",
    "/pl/Teksty/": "content",
    "/en/Ojcowie/Ignatius/Ef/0/": "content",
    "/Ojcowie/Ignatius/Ef/0/": "content",
    "/en/Biblia/Werset/J/3/16/": "content",
    "/pl/Biblia/Werset/J/3/16/#note-2": "content",
    "/data/manifest.json": "content",
    "/sitemap.xml": "content",
}


def member_name(url):
    path = unquote(urlsplit(url).path).lstrip("/")
    return path + "index.html" if not path or path.endswith("/") else path


def destination(name):
    return "pages" if name in SHELL or name.startswith("assets/") else "content"


def inventory(archive_path):
    sizes, counts = Counter(), Counter()
    samples = {"pages": {}, "content": {}}
    expected = {member_name(url) for url in PROBES}
    with tarfile.open(archive_path, "r|") as archive:
        for member in archive:
            if not member.isfile():
                continue
            name = member.name.removeprefix("./")
            store = destination(name)
            sizes[store] += member.size
            counts[store] += 1
            if name in expected:
                samples[store][name] = archive.extractfile(member).read()
            archive.members.clear()
    return sizes, counts, samples


@contextmanager
def serve(lookup):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            status, body = lookup(self.path)
            self.send_response(status)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        try:
            yield server.server_port
        finally:
            server.shutdown()
            thread.join()


def get(port, url):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        connection.request("GET", url.split("#", 1)[0])
        response = connection.getresponse()
        return response.status, response.read()
    finally:
        connection.close()


def backend(files):
    def lookup(url):
        body = files.get(member_name(url))
        return (404, b"") if body is None else (200, body)
    return lookup


def probe(samples):
    with serve(backend(samples["pages"])) as pages, serve(backend(samples["content"])) as content:
        def route(url):
            origin = pages if destination(member_name(url)) == "pages" else content
            return get(origin, url)

        with serve(route) as front:
            for url, store in PROBES.items():
                reference = samples[store][member_name(url)]
                status, body = get(front, url)
                if status != 200 or hashlib.sha256(body).digest() != hashlib.sha256(reference).digest():
                    raise ValueError(f"Static response mismatch for {url}")
            if get(front, "/en/missing-example/")[0] != 404:
                raise ValueError("Missing route returned success")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--probe", action="store_true", help="use two loopback origins and one public-path router")
    parser.add_argument("archive", nargs="?", type=Path, default=Path("build/pages.tar"))
    args = parser.parse_args()
    sizes, counts, samples = inventory(args.archive)
    if args.probe:
        probe(samples)
    print(json.dumps({"bytes": sizes, "files": counts, "httpChecks": len(PROBES) + 1 if args.probe else 0}))
