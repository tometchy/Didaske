import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const lock = JSON.parse(readFileSync(new URL("../../app/package-lock.json", import.meta.url), "utf8"));

test("the lockfile excludes removed and vulnerable HTML parser dependencies", () => {
  assert.equal(lock.packages["node_modules/codeceptjs"], undefined);
  assert.equal(lock.packages["node_modules/cheerio"], undefined);
  assert.equal(lock.packages["node_modules/domutils"], undefined);
  assert.equal(lock.packages["vendor/csstoxpath"], undefined);
  const parserPackages = Object.entries(lock.packages).filter(([path]) => /(?:^|\/)node_modules\/(?:domutils|parse5)$/.test(path));
  for (const [path, packageInfo] of parserPackages) {
    const minimum = path.endsWith("/domutils") ? [4, 1, 0] : [8, 1, 1];
    const version = packageInfo.version.split(".").map(part => Number.parseInt(part, 10));
    const isFixed = version[0] > minimum[0] ||
      (version[0] === minimum[0] && (version[1] > minimum[1] ||
        (version[1] === minimum[1] && version[2] >= minimum[2])));
    assert.ok(isFixed, `${path}@${packageInfo.version} is below its fixed release`);
  }
});
