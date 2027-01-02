import test from "node:test";
import assert from "node:assert/strict";
import {markdown,readSelection,selectionUrl,verseId} from "../../app/src/verse-selection.js";
const v=(verse,chapter=3)=>({kind:"chapter",locale:"pl",source:"TNP",book:"J",name:"Ewangelia Jana",chapter,verse,text:"Text "+verse});
test("Share URLs encode exact verse identities, retain other parameters and round-trip nonconsecutive selections",()=>{
  const ids=new Set([verseId(v(16)),verseId(v(18)),verseId(v(1,4))]);
  const url=selectionUrl("/pl/Biblia/TNP/J/3/?continuous=1#v16",ids);
  assert.deepEqual(readSelection(url),ids);
  assert.match(url,/continuous=1/);
  assert.match(url,/#v16$/);
  assert.equal(selectionUrl(url,new Set()),"/pl/Biblia/TNP/J/3/?continuous=1#v16");
  assert.equal(readSelection("/pl/Biblia/TNP/J/4/").size,0);
  assert.equal(readSelection("/pl/Biblia/TNP/J/4/?sel=bad").size,0);
});
test("Markdown groups consecutive verses and uses level-three linked headings",()=>{
  const text=markdown([v(16),v(15),v(18),v(1,4)]);
  assert.match(text,/^### \[Ewangelia Jana 3:15–16\]\(https:\/\/didaske.com\/pl\/Biblia\/TNP\/J\/3\/#v15\)/);
  assert.match(text,/### \[Ewangelia Jana 3:18\]/);
  assert.match(text,/### \[Ewangelia Jana 4:1\]/);
  assert.doesNotMatch(text,/> 17\./);
});

test("Markdown renders the exact headings, links, verse order and spacing across chapters",()=>{
  const expected=`### [Ewangelia Jana 3:15–16](https://didaske.com/pl/Biblia/TNP/J/3/#v15)

> 15. Text 15
> 16. Text 16

### [Ewangelia Jana 3:18](https://didaske.com/pl/Biblia/TNP/J/3/#v18)

> 18. Text 18

### [Ewangelia Jana 4:1](https://didaske.com/pl/Biblia/TNP/J/4/#v1)

> 1. Text 1`;
  assert.equal(markdown([v(16),v(15),v(18),v(1,4)]),expected);
});

test("Markdown returns an empty string for an empty selection",()=>{
  assert.equal(markdown([]),"");
});

import { whatsapp } from "../../app/src/verse-selection.js";

test("WhatsApp renders exact verse blocks and preserves Markdown output and input order",()=>{
  const verses=[v(16),v(15),v(18),v(1,4)];
  const originalOrder=[...verses];
  const before=markdown(verses);
  assert.deepEqual(verses,originalOrder);
  const expected=`*Ewangelia Jana 3:15–16 (TNP)*
15. Text 15
16. Text 16
https://didaske.com/pl/Biblia/TNP/J/3/#v15

*Ewangelia Jana 3:18 (TNP)*
18. Text 18
https://didaske.com/pl/Biblia/TNP/J/3/#v18

*Ewangelia Jana 4:1 (TNP)*
1. Text 1
https://didaske.com/pl/Biblia/TNP/J/4/#v1`;
  assert.equal(whatsapp(verses),expected);
  assert.deepEqual(verses,originalOrder);
  assert.equal(markdown(verses),before);
  assert.deepEqual(verses,originalOrder);
});

test("WhatsApp returns an empty string for an empty selection",()=>{
  assert.equal(whatsapp([]),"");
});

test("WhatsApp preserves Polish and Greek text in the exact single-verse output",()=>{
  const verse={...v(16),text:"Łaska καὶ εἰρήνη"};
  const expected=`*Ewangelia Jana 3:16 (TNP)*
16. Łaska καὶ εἰρήνη
https://didaske.com/pl/Biblia/TNP/J/3/#v16`;
  assert.equal(whatsapp([verse]),expected);
});

test("WhatsApp renders separate blocks with translation codes and URLs in order of first appearance",()=>{
  const tnp=v(16);
  const other={...tnp,source:"TEST"};
  const tnpBlock=`*Ewangelia Jana 3:16 (TNP)*
16. Text 16
https://didaske.com/pl/Biblia/TNP/J/3/#v16`;
  const testBlock=`*Ewangelia Jana 3:16 (TEST)*
16. Text 16
https://didaske.com/pl/Biblia/TEST/J/3/#v16`;
  assert.equal(whatsapp([tnp,other]),`${tnpBlock}\n\n${testBlock}`);
  assert.equal(whatsapp([other,tnp]),`${testBlock}\n\n${tnpBlock}`);
});

test("LXX sharing preserves source labels and print order, not internal numeric anchors",()=>{
  const base={...v(48,31),source:"LXX",book:"LXX-Rdz",name:"Genesis"};
  const a={...base,verse:48,label:"48a",sourceOrder:1,text:"α"};
  const b={...base,verse:47,label:"47",sourceOrder:2,text:"β"};
  const c={...base,verse:1056,label:"48b",sourceOrder:3,text:"γ"};
  const text=markdown([c,b,a]);
  assert.match(text,/31:48a\]\(.*#v48\)/);
  assert.match(text,/31:48b\]\(.*#v1056\)/);
  assert.ok(text.indexOf("> 48a. α") < text.indexOf("> 47. β"));
  assert.ok(text.indexOf("> 47. β") < text.indexOf("> 48b. γ"));
  assert.doesNotMatch(text,/> 1056\./);
  assert.match(whatsapp([c]),/31:48b \(LXX\)\*\n48b\. γ/);
});
