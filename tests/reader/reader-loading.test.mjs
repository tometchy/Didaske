import test from "node:test";
import assert from "node:assert/strict";
import { observeChapterBounds } from "../../app/src/reader-loading.js";

test("Continuous loading observes available chapters without another database query", async () => {
  const chapterRows = [{chapter:2},{chapter:4},{chapter:8}];
  const calls = [], bounds = [];
  const read = async (name, params) => {
    calls.push([name,params]);
    return chapterRows;
  };
  for (const chapter of [2,4,8]) {
    const observed = observeChapterBounds(read,{source:"TNP",chapter},(...value)=>bounds.push(value));
    assert.equal(await observed("chapters",["UBG",1]),chapterRows);
    assert.equal(await observed("chapters",["TNP",1]),chapterRows);
  }
  assert.deepEqual(bounds,[[false,true],[true,true],[true,false]]);
  assert.equal(calls.length,6);
});

test("Single-chapter editions have neither loading boundary", async () => {
  const bounds = [];
  const observed = observeChapterBounds(async()=>[{chapter:1}],{source:"TNP",chapter:1},(...value)=>bounds.push(value));
  await observed("chapters",["TNP",1]);
  assert.deepEqual(bounds,[[false,false]]);
});
