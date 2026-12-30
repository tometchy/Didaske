import assert from "node:assert/strict";
import test from "node:test";
import {DatabaseSync} from "node:sqlite";
import {fileURLToPath} from "node:url";
import queries from "../../app/src/queries.json" with {type:"json"};
import literatureQueries from "../../app/src/literature-queries.json" with {type:"json"};
import {align, annotationDisplay, describePassage, describeFamilyToken, familyTokens, formKey, grammarDescription, greekChapter, morphology, words} from "../../app/src/greek.js";
import {catalog} from "../../app/src/i18n/index.js";

const db=new DatabaseSync(fileURLToPath(new URL("../../build/content.sqlite3",import.meta.url)),{readOnly:true});
const literature=new DatabaseSync(fileURLToPath(new URL("../../build/literature.sqlite3",import.meta.url)),{readOnly:true});
const read=(name,args=[])=>Object.hasOwn(literatureQueries, name)
  ? literature.prepare(literatureQueries[name]).all(...args)
  : db.prepare(queries[name]).all(...args);

test("lookup retains breathing, iota subscript and diaeresis while aligning repeated words in order",()=>{
  assert.equal(formKey("ΛΌΓΟΣ"),formKey("λὸγος".normalize("NFD")));
  assert.notEqual(formKey("ὡς"),formKey("ὠς"));
  assert.notEqual(formKey("ᾧ"),formKey("ὧ"));
  assert.notEqual(formKey("ϊ"),formKey("ι"));
  assert.deepEqual(words("καὶ, Βίβλος· λόγος!"),["καὶ","Βίβλος","λόγος"]);
  assert.deepEqual([...align(["ὁ","λόγος","ὁ"],["ὁ","δέ","λόγος","ὁ"])],[[0,0],[1,2],[2,3]]);
  assert.equal(align(["ὁ","λόγος","ἐν","σοφία"],["ὁ","λόγος"]).size,0);
  assert.deepEqual([...align(["καί"],["οὐ","καὶ"])],[[0,1]]);
});

test("passage glosses and exact pronunciation have independent evidence requirements",()=>{
  const key=formKey("ὡς");
  const forms=new Map([[key,[{english:"as",pronunciation:"hos"}]]]);
  const [w]=describePassage(["ὡς"],[{greek:"ὠς",polish:"jak",pronunciation:"os"}],
    [{greek:"ὠς",strong:5613,grammar:"ADV",form_key:formKey("ὠς")}],forms,new Map());
  assert.deepEqual(w.polish,["jak"]);
  assert.deepEqual(w.pronunciation,["hos"]);
  assert.equal(w.source,null);
  assert.equal(w.morphology.state,"unavailable");
  const [missing]=describePassage(["ὡς"],[{greek:"ὠς",polish:"jak",pronunciation:"os"}],[],new Map(),new Map());
  assert.deepEqual(missing.pronunciation,[]);
});

test("Strong lookup excludes wrong inflections, orders variants by frequency and bounds compatible forms",()=>{
  const token={form_key:"actual",strong:4536,grammar:"N-DSF"};
  const senses=new Map([["actual",[{polish:"trąbą",code:"N-DSF"},{polish:"trąbie",code:"N-DSF / N-DSM"},
    {polish:"trąby",code:"N-GSF"},{english:"a trumpet",polish:"-",code:"N-DSF"}]],
    ["also",[{polish:"TRĄBIE",code:"N-DSF"}]]]);
  assert.deepEqual(morphology(token,["also","actual"],senses),{state:"variants",values:["trąbie","trąbą"]});
  assert.deepEqual(morphology(token,[],senses),{state:"missing",values:[]});
  const keys=Array.from({length:40},(_,i)=>"a"+i.toString().padStart(2,"0"));
  assert.deepEqual(morphology(token,[...keys,"actual"],new Map([["a31",[{polish:"invalid",code:"N-DSF"}]]])),
    {state:"missing",values:[]});
});

test("real John passage uses the selected occurrence with its dictionary and grammar provenance",async()=>{
  const tokens=(await greekChapter(read,"John",1)).get(1);
  const first=tokens[4], last=tokens.at(-1);
  assert.equal(first.source.position,5);
  assert.equal(last.source.position,17);
  assert.equal(first.source.strong,3056);
  assert.equal(first.source.form_key,"λόγοσ");
  assert.deepEqual(tokens[1].polish,["początku"]);
  assert.ok(first.morphology.values.length);
  assert.equal(first.source.grammar,"N-NSM");
  for(const [lang,expected] of [["en","noun, nominative, singular, masculine"],["pl","rzeczownik, mianownik, liczba pojedyncza, rodzaj męski"]]) {
    assert.equal(grammarDescription(first.source.grammar,catalog[lang].greekGrammar),expected);
    assert.equal(grammarDescription("unknown",catalog[lang].greekGrammar),catalog[lang].greekGrammar.unknown);
  }
  const exceptions=read("greekHomographs",[]);
  assert.ok(exceptions.length>0);
  const {grammar,form_key:key}=exceptions[0];
  const ids=db.prepare("SELECT DISTINCT strong FROM strong_tokens WHERE grammar=? AND form_key=? AND strong>0").all(grammar,key);
  assert.ok(ids.length>1);
});

test("a misleading reference cannot lend Strong identity or an unattested dictionary gloss",()=>{
  const [row]=describePassage(["ἄλλος"],[],[{greek:"θεοῦ",form_key:formKey("θεοῦ"),strong:2316,grammar:"N-GSM"}],
    new Map([[formKey("ἄλλος"),[{english:"other",english_kind:"dictionary",lemma:"ἄλλος"}]]]),new Map());
  assert.equal(row.morphology.state,"unavailable");
  assert.equal(row.translationKind,"dictionary");
  assert.deepEqual(row.polish,[]);
});

test("comparisons and tagged excerpts link attested words, marked TNP notes and Fathers introductions", async()=>{
  const {parseRoute}=await import("../../app/src/routes.js");
  const {view}=await import("../../app/src/views/reader.js");
  const tables = ["tags", "tag_ranges", "tag_verses", "tag_fathers"];
  for (const table of tables) db.exec("CREATE TEMP TABLE " + table + " AS SELECT * FROM main." + table + " LIMIT 0");
  db.exec(`
    INSERT INTO temp.tags VALUES ('fixture','Test tag','','');
    INSERT INTO temp.tag_ranges VALUES ('fixture',1,'Mt1,18'),('fixture',2,'Ignatius/Ef0,1');
    INSERT INTO temp.tag_verses VALUES ('fixture','Matt',1,18);
    INSERT INTO temp.tag_fathers VALUES ('fixture','Ef',0,1);
  `);
  try {
    for(const locale of ["en","pl"]) {
      const render=async path=>(await view(parseRoute("/"+locale+path),read)).body;
      const comparison=await render("/Biblia/Werset/J/1/1/");
      assert.match(comparison,/Biblia\/Werset\/J\/1\/1\/#word-5"/);
      assert.match(comparison,/data-layer="morphology"/);
      const fathers=await render("/Ojcowie/Ignatius/Ef/0/");
      assert.match(fathers,/\/Dictionary\//);
      assert.match(fathers,/data-father/);
      const tag=await render("/Tag/fixture/");
      for(const edition of ["TNP","UBG","KJV","TR"]) assert.ok(tag.includes("<summary>"+edition+"</summary>"));
      assert.match(tag,/Werset\/Mt\/1\/18\/#note-/);
      assert.match(tag,/Werset\/Mt\/1\/18\/#word-/);
      assert.match(tag,/Ojcowie\/Ignatius\/Ef\/0\/#v1/);
      assert.match(tag,/\/Dictionary\//);
    }
  } finally {
    for (const table of tables) db.exec("DROP TABLE temp." + table);
  }
});

test("John 1:5 links the inflected compound to its components and root",async()=>{
  const {view}=await import("../../app/src/views/reader.js");
  const word=await view({kind:"word",locale:"pl",book:"J",chapter:1,verse:5,ordinal:13},read);
  assert.match(word.body,/G2638/);
  for(const id of ["G2596","G2983","lab"]) assert.ok(word.body.includes('/pl/Dictionary/family/'+id+'/'),id);
});

test("roots and direct derivations remain distinct and negative alpha is not the letter",()=>{
  const keys=strong=>read("wordParts",[strong]).map(row=>row.family);
  assert.deepEqual(keys(2424),[]); // Hebrew origin
  assert.ok(!keys(3441).includes("G3306")); // only a proposed derivation
  assert.ok(!keys(1232).includes("G1123")); // inconsistent source reference
  assert.ok(keys(249).includes("negative"));
  assert.ok(!keys(249).includes("G1"));
  assert.deepEqual(keys(3056),["G3004","G3056","leg"]);
  const roots=read("familyMembers",["leg"]).map(row=>row.strong);
  assert.ok(roots.includes(3004) && roots.includes(3056) && roots.includes(3053));
  assert.ok(!read("familyMembers",["G3004"]).some(row=>row.strong===3053));
  assert.deepEqual(read("familyForms",["γνῶσιν"]).map(row=>row.strong),[1097,1108]);
});

test("each family links distinct lemmas to real examples with the same Strong identity",()=>{
  const families=db.prepare("SELECT family FROM greek_families").all();
  const lookup=db.prepare(queries.word);
  for(const {family} of families) {
    const members=read("familyMembers",[family]);
    assert.ok(members.length>=2,family);
    assert.equal(new Set(members.map(row=>row.strong)).size,members.length);
    for(const row of members) {
      const [{book_id}]=read("lookupBook",[row.book]);
      assert.equal(lookup.get(book_id,row.chapter,row.verse,row.ordinal).strong,row.strong);
    }
  }
  assert.equal(db.prepare("SELECT count(*) AS n FROM greek_family_members").get().n,
    families.reduce((n,row)=>n+read("familyMembers",[row.family]).length,0));
});

test("Family 35 preserves its own Strong identifiers and refuses shifted or homographic glosses",()=>{
  const text="λόγος θεός";
  const tagged=familyTokens(text,[{text:"λόγος",locator:"usfx:strong:G3056"},{text:" ",locator:"usfx"},{text:"θεός",locator:"usfx:strong:G2316"}]);
  assert.deepEqual(tagged,[{greek:"λόγος",strong:3056},{greek:"θεός",strong:2316}]);
  assert.deepEqual(familyTokens(text,[{text:"θεός",locator:"usfx:strong:G2316"}]),
    [{greek:"λόγος",strong:null},{greek:"θεός",strong:null}]);
  const form_key=formKey("λόγος");
  const forms=[{polish:"słowo",english:"word",code:"N-NSM",pronunciation:"logos"}];
  const id={form_key,strong:3056,grammar:"N-NSM"};
  const good=describeFamilyToken(tagged[0],forms,[id]);
  assert.equal(good.source.strong,3056);
  assert.deepEqual(good.code,["N-NSM"]);
  assert.deepEqual(good.polish,["słowo"]);
  assert.deepEqual(good.english,["word"]);
  assert.deepEqual(good.morphology.values,["słowo"]);
  assert.deepEqual(good.pronunciation,["logos"]);
  const ambiguous=describeFamilyToken(tagged[0],forms,[id,{...id,grammar:"N-VSM"}]);
  assert.deepEqual(ambiguous.code,["N-NSM","N-VSM"]);
  assert.equal(ambiguous.source.grammar,null);
  assert.equal(ambiguous.morphology.state,"unavailable");
  const wrong=describeFamilyToken(tagged[0],forms,[{...id,strong:9999}]);
  assert.deepEqual(wrong.code,[]);
  assert.deepEqual(wrong.polish,[]);
  assert.deepEqual(wrong.english,[]);
  assert.equal(wrong.source.strong,3056);
  assert.deepEqual(wrong.pronunciation,["logos"]);
  const homograph=describeFamilyToken(tagged[0],forms,[id,{...id,strong:9999}]);
  assert.deepEqual(homograph.polish,[]);
  assert.equal(homograph.morphology.state,"unavailable");
});

test("real Family 35 John 1:1 has all five layers on matching forms and an independent chapter cache",async()=>{
  const family=await greekChapter(read,"John",1,"F35-GRC");
  const tr=await greekChapter(read,"John",1);
  assert.notEqual(family,tr);
  const verse=family.get(1);
  assert.equal(verse.length,17);
  assert.equal(verse[2].source.strong,1510);
  assert.equal(verse[4].greek,"Λόγος");
  assert.equal(verse[4].source.strong,3056);
  assert.ok(verse[4].code.includes("N-NSM"));
  for(const field of ["polish","english","pronunciation"]) assert.ok(verse[4][field].length,field);
  assert.ok(verse[4].morphology.values.length);
  assert.deepEqual(verse.map(token=>token.greek),words(read("chapter",["F35-GRC","John",1])[0].text));
});

test("Family 35 displays bounded alternatives without changing the existing TR display",()=>{
  const variants=["in","among","within","throughout","with"];
  assert.equal(annotationDisplay(variants,"english",true),"in…");
  assert.equal(annotationDisplay(variants,"english"),variants.join(" / "));
  assert.equal(annotationDisplay(variants,"morphology"),"in…");
  assert.equal(annotationDisplay(["N-NSM"],"code",true),"N-NSM");
  assert.equal(annotationDisplay([],"polish",true),"—");
  const long="a".repeat(80);
  assert.equal(annotationDisplay([long],"english",true),"a".repeat(27)+"…");
  assert.equal(annotationDisplay(["a".repeat(28),"b"],"english",true),"a".repeat(27)+"…");
  assert.equal(annotationDisplay(["a".repeat(28)],"english",true),"a".repeat(28));
  assert.deepEqual(variants,["in","among","within","throughout","with"]);
});

test("real corpus inflections reach the same localized word detail",async()=>{
  const {view}=await import("../../app/src/views/reader.js");
  const {inflectionParts}=await import("../../app/src/greek-inflection.js");
  const sample=db.prepare("SELECT t.*,b.abbr AS book FROM strong_tokens t JOIN books b USING(book_id) WHERE t.strong=4690 AND t.grammar='N-GSN' LIMIT 1").get();
  assert.ok(sample,"TR contains a genitive of σπέρμα");
  const analysis=inflectionParts(sample);
  assert.equal(analysis?.termination,"-ματος");
  for (const locale of ["pl","en"]) {
    const {body}=await view({kind:"word",locale,book:sample.book,chapter:sample.chapter,verse:sample.verse,ordinal:sample.position},read);
    assert.ok(body.includes(catalog[locale].families.inflection.extension));
    assert.match(body,/-ματος/);
  }
  const logos=read("word",["John",1,1,5])[0];
  assert.equal(inflectionParts(logos)?.stem,"λογο-");
  const compound=read("word",["John",1,5,13])[0];
  assert.equal(inflectionParts(compound)?.stem,"καταλαβ-");
});
