import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import Locator from "../../app/node_modules/codeceptjs/lib/locator.js";

const require = createRequire(new URL("../../app/package.json", import.meta.url));

test("CodeceptJS still converts CSS after the secure ESM csstoxpath upgrade", () => {
  const convert = require("csstoxpath");
  assert.equal(typeof convert, "function");
  const direct = convert("p.foo");
  assert.match(direct, /foo/);
  assert.equal(new Locator("p.foo", "css").toXPath(), direct);
  assert.match(new Locator("p:nth-child(2)", "css").toXPath(), /preceding-sibling/);
});

test("updated test glob, minimatch, HTML selector and UUID APIs remain usable", () => {
  const { globSync } = require("glob");
  const { minimatch } = require("minimatch");
  const { load } = require("cheerio");
  const { v4, validate } = require("uuid");
  assert.deepEqual(globSync("package.json", { cwd: new URL("../../app/", import.meta.url) }), ["package.json"]);
  assert.equal(minimatch("example.cjs", "*.cjs"), true);
  assert.equal(load('<p class="foo">text</p>')("p.foo").text(), "text");
  assert.equal(validate(v4()), true);
});
