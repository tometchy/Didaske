import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");

test("Web and native builds carry the original code and third-party notices", () => {
  assert.equal(read("app/public/LICENSE.txt"), read("LICENSE"));
  assert.equal(read("app/public/THIRD_PARTY_LICENSES.md"), read("THIRD_PARTY_LICENSES.md"));
  const inventory = read("THIRD_PARTY_LICENSES.md");
  for (const id of ["TNP", "UBG", "KJV", "TR", "F35-GRC", "F35-ENG", "LXX", "Ignatius", "Philo", "Maciej Rapacz"]) assert.ok(inventory.includes(id), id);
  assert.match(inventory, /https:\/\/swch\.pl\/tnp\/tnp\.pdf/);
  assert.match(inventory, /All rights reserved/);
  assert.match(inventory, /wrotanadziei\.org\/images\/pliki\/UBG20240604\.pdf/);
  assert.match(inventory, /\[OpenLXX source transcription, CC0 1\.0\]\(https:\/\/openlxx\.org\/data\/\)/);
  assert.match(inventory, /openlxx\/openlxx\.org\/tree\/f24676c4e5b61405d80d43e0ddad883b3d5c4014\/data\/sources\/swete/);
  assert.match(inventory, /honza\.pokorny\.ca\/textus-receptus\//);
  assert.match(inventory, /65283236a5b9d8fd85283ea2ff1522fa0a06ca7b/);
  assert.match(inventory, /156a97f178205f9b450f2d11583de59559ab62a6/);
  assert.match(inventory, /owner's confirmation, not evidence that private grants pass to forks/);
  assert.match(inventory, /not an additional restriction on GPL-covered code/);
});

test("Both Flatpak packaging paths install separate license notices", () => {
  const prefix = "app/src-tauri/flatpak/";
  const manifest = JSON.parse(read(prefix + "alpha-manifest.json"));
  const module = manifest.modules.find(item => item.name === "didaske");
  for (const file of ["LICENSE", "THIRD_PARTY_LICENSES.md"]) {
    assert.ok(module.sources.some(source => source.path === file), file);
    assert.ok(module["build-commands"].some(command => command.startsWith("install -Dm644 " + file + " ") && command.endsWith("/" + file)), file);
    for (const script of ["alpha-package.sh", "package.sh"]) assert.ok(read(prefix + script).includes("../../../" + file), script + ": " + file);
  }
});
