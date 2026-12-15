import test from "node:test";
import assert from "node:assert/strict";
import { HtmlCompactor } from "../../app/scripts/compact-html.js";

test("HTML compaction preserves head, authored whitespace and study markers", async()=>{
  const head='<!doctype html><html lang="pl"><head><title>Didaske</title><link rel="canonical" href="https://didaske.com/pl/"></head><body>';
  const html=head+'<div id="app"><p class="verse"><strong>Na początku</strong> było  Słowo &amp; λόγος.</p><section id="word-1" data-study><a href="/pl/#word-1" aria-label="Greek word">λόγος</a></section><pre> a\n b </pre></div></body></html>';
  const compactor=new HtmlCompactor();
  const result=await compactor.compact(html,"fixture");
  assert.ok(result.startsWith(head));
  assert.ok(result.includes(" było  Słowo &amp; λόγος."));
  assert.ok(result.includes(" data-study>"));
  assert.ok(result.includes("<pre> a\n b </pre>"));
  assert.ok(compactor.report.optimizedBytes < compactor.report.originalBytes);
  assert.equal(compactor.report.changed,1);
  assert.equal(compactor.report.samples.fixture.whitespaceCandidate.equivalent,false);
});
test("redirects are preserved and byte accounting cannot increase",async()=>{
  const compactor=new HtmlCompactor();
  const original='<!doctype html><meta http-equiv="refresh" content="0;url=/pl/">';
  assert.equal(await compactor.compact(original,"alias"),original);
  assert.equal(compactor.report.originalBytes,compactor.report.optimizedBytes);
  assert.equal(compactor.report.tarPayloadSavedBytes,0);
});
