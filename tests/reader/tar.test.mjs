import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { SiteTar } from "../../app/scripts/tar.js";

function archive(t) {
  const dir = mkdtempSync(join(tmpdir(), "didaske-tar-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const path = join(dir, "site.tar");
  return { path, tar: new SiteTar(path) };
}

test("Pages archive paths include ./ for root, directories and short and split ustar names", t => {
  const { path, tar } = archive(t);
  tar.add("index.html", Buffer.from("start"));
  tar.add("pl/" + "z".repeat(95) + "/index.html", Buffer.from("range"));
  tar.finish();
  const bytes = readFileSync(path);
  const field = (offset, length) => bytes.toString("utf8", offset, offset + length).split("\0")[0];
  assert.equal(field(0, 100), "./");
  assert.equal(field(156, 1), "5");
  assert.equal(field(100, 8), "0000755");
  assert.equal(field(512, 100), "./index.html");
  assert.equal(field(1536, 100), "./pl/");
  assert.equal(field(2048 + 345, 155), "./pl");
  assert.equal(field(2048, 100), "z".repeat(95) + "/");
  assert.equal(field(2560 + 345, 155), "./pl/" + "z".repeat(95));
  assert.equal(field(2560, 100), "index.html");
});

test("Python tarfile reads UTF-8 pax paths, padding and the following regular member", async t => {
  const { path, tar } = archive(t);
  const slug = "Ł".repeat(80);
  const longPrefix = "pl/Tag/" + slug + "/index.html";
  const longName = "Tag/" + slug + ".html";
  const alternateSplit = "q".repeat(145) + "/abcdefghij/index.html";
  const members = [longPrefix, longName, longPrefix.repeat(6), alternateSplit, "end.txt"];
  for (const [index, name] of members.entries()) tar.add(name, Buffer.from("Treść " + index));
  tar.finish();

  const reader = [
    "import json, sys, tarfile",
    "with tarfile.open(sys.argv[1], 'r:') as archive:",
    "    directories, files = set(), []",
    "    for m in archive:",
    "        name = m.name.rstrip('/')",
    "        if name != '.':",
    "            assert name.rpartition('/')[0] in directories, name",
    "        if m.isdir():",
    "            assert name not in directories and m.mode == 0o755 and m.size == 0, name",
    "            directories.add(name)",
    "        else:",
    "            assert m.isfile() and m.mode == 0o644, name",
    "            files.append((m.name, archive.extractfile(m).read().decode(), m.pax_headers.get('path')))",
    "    print(json.dumps(files))"
  ].join("\n");
  const { stdout } = await promisify(execFile)("python3", ["-c", reader, path]);
  const actual = JSON.parse(stdout);
  assert.deepEqual(actual, members.map((name, i) => ["./" + name, "Treść " + i, i < 3 ? "./" + name : null]));
});
