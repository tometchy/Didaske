import test from "node:test";
import assert from "node:assert/strict";
import {visitHistory,historyTarget,restoreHistory,currentHistory} from "../../app/src/tab-history.js";
test("Tabs restore positions independently and discard forward history after a new visit",()=>{
  const a={},b={};
  visitHistory(a,{url:"/pl/Biblia/TR/J/1/",scroll:80,anchor:{pixels:80,id:"v5",offset:1}});
  visitHistory(b,{url:"/pl/Notes/"});
  visitHistory(a,{url:"/pl/Dictionary/agape/"});
  visitHistory(a,{url:"/pl/Teksty/"});
  assert.equal(historyTarget(a,-1).url,"/pl/Dictionary/agape/");
  restoreHistory(a,0);
  assert.equal(currentHistory(a).anchor.id,"v5");
  assert.equal(historyTarget(a,1).url,"/pl/Dictionary/agape/");
  visitHistory(a,{url:"/pl/Knowledge/"});
  assert.equal(historyTarget(a,1),undefined);
  assert.equal(currentHistory(b).url,"/pl/Notes/");
});
test("History retains a bounded stack and replaces state without adding an entry",()=>{
  const tab={};
  for(let i=0;i<120;i++)visitHistory(tab,{url:"/pl/Tag/"+i+"/"});
  assert.equal(tab.history.length,100);
  visitHistory(tab,{url:"/pl/Tag/119/?sel=1"},"replace");
  assert.equal(tab.history.length,100);
  assert.equal(currentHistory(tab).url,"/pl/Tag/119/?sel=1");
});
