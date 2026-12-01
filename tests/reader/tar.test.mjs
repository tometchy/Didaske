import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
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

test("Existing short paths and ustar prefixes retain their exact archive bytes", t => {
  const { path, tar } = archive(t);
  tar.add("index.html", Buffer.from("start"));
  tar.add("pl/" + "z".repeat(95) + "/index.html", Buffer.from("range"));
  tar.finish();
  // Captured from the original writer before adding pax support.
  const digest = createHash("sha256").update(readFileSync(path)).digest("hex");
  assert.equal(digest, "ab0f47a589d2ce8820b702096de57a50da71008a4e66c4582268ec2e100735b1");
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
    "    print(json.dumps([(m.name, archive.extractfile(m).read().decode(), m.pax_headers.get('path')) for m in archive]))"
  ].join("\n");
  const { stdout } = await promisify(execFile)("python3", ["-c", reader, path]);
  const actual = JSON.parse(stdout);
  assert.deepEqual(actual, members.map((name, i) => [name, "Treść " + i, i < 3 ? name : null]));
});
