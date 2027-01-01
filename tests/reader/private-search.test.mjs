import test from "node:test";
import assert from "node:assert/strict";
import {indexPrivateNote,compilePrivateQuery,searchPrivateIndex,requestPrivateNote,takePrivateNote} from "../../app/src/private-search.js";
import {compareVersions} from "../../app/src/notes-history.js";
import {requestPrivateBook,takePrivateBook} from "../../app/src/private-library.js";
import {readZip,bodyText} from "../../app/src/private-epub.js";
const doc=indexPrivateNote({path:"test",markdown:"Łaska i miłość. Dobra wiadomość."});
test("Private word index supports folding, prefixes, phrases and Boolean operators",()=>{
  for(const query of ["lask","mił AND dobra",'"dobra wiadomość"','"łaska" NOT gniew','gniew OR mił'])assert.equal(compilePrivateQuery(query)(doc),true,query);
  for(const query of ["gniew","mił NOT dobra",'"miłość cudowna wiadomość"','"mił"'])assert.equal(compilePrivateQuery(query)(doc),false,query);
  const hits=searchPrivateIndex({documents:[doc],partial:true},"mił","pl");
  assert.equal(hits.total,1);assert.equal(hits.partial,true);
  assert.equal(Object.hasOwn(hits.notes[0],"words"),false);
});
test("Private note handoff is one-shot and tied to account, repository and branch",()=>{
  const binding={accountId:1,repositoryId:2,branch:"main"};
  const pane={},otherPane={};
  requestPrivateNote({path:"test",binding},pane);
  assert.equal(takePrivateNote(binding,otherPane),null);
  assert.equal(takePrivateNote({...binding,accountId:2},pane),null);
  assert.equal(takePrivateNote(binding,pane),null);
  requestPrivateNote({path:"test",binding},pane);
  assert.equal(takePrivateNote(binding,pane),"test");assert.equal(takePrivateNote(binding,pane),null);
});
test("History comparison exposes added and removed text without discarding changes",()=>{
  assert.deepEqual(compareVersions("same\nold\nend","same\nnew\nmore\nend"),{removed:["old"],added:["new","more"],same:false});
  assert.equal(compareVersions("same","same").same,true);
  assert.deepEqual(compareVersions("a","a\nb").added,["b"]);
});
test("EPUB ZIP reader rejects truncated input and malformed archive metadata",()=>{
  assert.throws(()=>readZip(new Uint8Array(10)),/INVALID_EPUB/);
  const malformed=new Uint8Array(22);new DataView(malformed.buffer).setUint32(0,0x06054b50,true);
  assert.throws(()=>readZip(malformed),/INVALID_EPUB/);
});


test("Synthetic EPUB entries are decompressed and verified using the real archive format",async()=>{
  const {readFile}=await import("node:fs/promises");
  const read=readZip(new Uint8Array(await readFile(new URL("../fixtures/private-book.epub",import.meta.url))));
  assert.equal((await read("mimetype")).trim(),"application/epub+zip");
  assert.match(await read("META-INF/container.xml"),/rootfile/);
  const bytes=new Uint8Array(await readFile(new URL("../fixtures/private-book.epub",import.meta.url)));
  // A modified first local-file payload cannot be returned as valid text.
  const view=new DataView(bytes.buffer);
  bytes[30+view.getUint16(26,true)+view.getUint16(28,true)]^=1;
  await assert.rejects(readZip(bytes)("mimetype"),/INVALID_EPUB/);
});


test("Private book handoff is tied to the destination pane and local scope",()=>{
  const pane={},otherPane={},hit={scope:"account:1",id:"book",section:1};
  requestPrivateBook(hit,pane);
  assert.equal(takePrivateBook(otherPane,hit.scope),null);
  assert.deepEqual(takePrivateBook(pane,hit.scope),hit);
  assert.equal(takePrivateBook(pane,hit.scope),null);
  requestPrivateBook(hit,pane);
  assert.equal(takePrivateBook(pane,"account:2"),null);
});

test("EPUB plain text retains CDATA and ignores executable nodes",()=>{
  const text=(nodeValue,nodeType=3)=>({nodeType,nodeValue});
  const el=(localName,...childNodes)=>({nodeType:1,localName,childNodes});
  assert.equal(bodyText(el("body",el("p",text("Ordinary "),text("CDATA",4)),
    el("script",text("not reader text",4)))),"Ordinary CDATA");
});

test("Private Strong search is literal, exact and exposes the occurrence in its snippet",()=>{
  const docs=[
    indexPrivateNote({path:"a",markdown:"Earlier text ".repeat(35)+"G4983: literal note"}),
    indexPrivateNote({path:"b",markdown:"G49830 and XG4983 and G4983extra"}),
    indexPrivateNote({path:"c",bookTitle:"Private book",markdown:"(g4983)"}),
    indexPrivateNote({path:"d",markdown:"G04983"})
  ];
  const result=searchPrivateIndex({documents:docs,partial:false},"G4983","en");
  assert.deepEqual(result.notes.map(hit=>hit.path),["a","c"]);
  assert.match(result.notes[0].preview,/G4983: literal note/);
  assert.deepEqual(searchPrivateIndex({documents:docs},"G04983","en").notes.map(hit=>hit.path),["d"]);
  assert.deepEqual(searchPrivateIndex({documents:docs},"g04983","en").notes.map(hit=>hit.path),["d"]);
});
