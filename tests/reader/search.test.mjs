import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import queries from "../../app/src/queries.json" with {type:"json"};
import literatureQueries from "../../app/src/literature-queries.json" with {type:"json"};
import { searchExpression, searchParts, initialContextFilters, composeSearch, routeSearchFilters, mergeSearchFilters, strongIdentifier, globalStrongQuery } from "../../app/src/search-query.js";
import { readSearchPage } from "../../app/src/search-results.js";
import { searchView } from "../../app/src/views/search.js";

const open = name => new DatabaseSync(fileURLToPath(new URL(`../../build/${name}.sqlite3`, import.meta.url)), {readOnly:true});
const db = open("content"), literature = open("literature");
const read = (name, params) => Object.hasOwn(literatureQueries, name)
  ? literature.prepare(literatureQueries[name]).all(...params)
  : db.prepare(queries[name]).all(...params);
const tnp = q => [{id:"core", query:"filteredBibleSearch", params:[searchExpression(q, true), "TNP", null, null]}];
const search = (q, page = 1) => readSearchPage(read, tnp(q), page);

test("FTS compiler separates literals from syntax and normalizes Polish and Greek", () => {
  assert.equal(searchExpression("ĄĆĘŁŃÓŚŹŻ"), '"acelnoszz"*');
  assert.equal(searchExpression("άέήίόύώϊϋς"), '"αεηιουωιυσ"*');
  assert.equal(searchExpression("ΛΌΓΟΣ"), searchExpression("λογος"));
  assert.equal(searchExpression("mił*"), searchExpression("MIL"));
  assert.equal(searchExpression('"miłuję"'), '"miluje"');
  assert.equal(searchExpression('"życie wieczne"'), '"zycie wieczne"');
  assert.equal(searchExpression('"życie wieczne"', true), 'normalized : "zycie wieczne"');
  assert.equal(searchExpression('"agape"', true), '"agape"');
  assert.equal(searchExpression("mił Bóg"), '"mil"* AND "bog"*');
  assert.equal(searchExpression("(mił OR koch) NOT Bóg"), '( "mil"* OR "koch"* ) NOT "bog"*');
  assert.equal(searchExpression("column:NEAR(foo)"), '"column"* AND "near"* AND ( "foo"* )');
  for (const invalid of ['"', '""', 'AND x', 'x OR', '(x', 'x)', 'x NOT', '()']) assert.throws(() => searchExpression(invalid), SyntaxError);
  assert.deepEqual(searchParts("translation:TNP book:J lang:pl mił"), {filters:{translation:"TNP",book:"J",lang:"pl"},text:"mił"});
});

test("Real TNP prefix, exact word, phrase, diacritics and Boolean results", async () => {
  const prefix = await search("mił");
  assert.ok(prefix.total > 50);
  assert.deepEqual(await search("mil"), prefix);
  assert.deepEqual(await search("mił*"), prefix);
  assert.deepEqual(await search("MIŁ"), prefix);
  const exact = await search('"miłuję"');
  assert.ok(exact.total > 0 && exact.total < prefix.total);
  assert.ok(exact.hits.core.every(hit => /(?:^|[^\p{L}])miłuj[ęe](?!\p{L})/iu.test(hit.text)));
  const phrase = await search('"życie wieczne"');
  assert.ok(phrase.total > 0);
  assert.deepEqual(await search('"zycie wieczne"'), phrase);
  assert.deepEqual(await search("lozko"), await search("łóżko"));
  assert.deepEqual(await search("loz"), await search("łoż"));
  assert.ok((await search("loz")).total > 0);
  const both = await search("mił AND Bóg");
  assert.ok(both.total > 0 && both.total <= prefix.total);
  const either = await search("mił OR koch");
  assert.ok(either.total >= prefix.total);
  const excluded = await search("(mił OR koch) NOT Bóg");
  assert.ok(excluded.total < either.total);
  assert.equal(excluded.unavailable.length, 0);
  assert.ok(prefix.hits.core.every(hit => hit.source_id === "TNP"));
});

test("Real corpus pagination covers Bible, dictionary and literature with unique stable results", async () => {
  const exp = searchExpression("λογ"), groups = [
    {id:"core",query:"search",params:[exp]},
    {id:"literature",query:"literatureSearch",params:[exp,null,null,null]}
  ];
  const coreCount = read("searchCount",[exp])[0].total;
  const litCount = read("literatureSearchCount",[exp,null,null,null])[0].total;
  assert.ok(coreCount > 50 && litCount > 0);
  const first = await readSearchPage(read, groups);
  assert.equal(first.total, coreCount + litCount);
  assert.equal(first.hits.core.length, 50);
  assert.deepEqual(await readSearchPage(read,groups),first);
  const next = await readSearchPage(read, groups, 2);
  const key = hit => JSON.stringify([hit.kind,hit.source_id,hit.target,hit.chapter,hit.verse]);
  assert.equal(new Set([...first.hits.core,...next.hits.core].map(key)).size,100);
  const boundary = await readSearchPage(read, groups, Math.ceil(coreCount/50));
  assert.equal(boundary.hits.core.length + boundary.hits.literature.length, 50);
  const last = await readSearchPage(read,groups,first.pages);
  assert.equal(last.hits.core.length+last.hits.literature.length, first.total%50 || 50);
  const scoped = await readSearchPage(read,[{id:"core",query:"filteredBibleSearch",params:[searchExpression("λόγος"),"TR","J","grc"]}]);
  assert.ok(scoped.total > 0);
  assert.ok(scoped.hits.core.every(hit => hit.source_id === "TR" && hit.target === "J" && hit.language === "grc"));
});

test("Partial failure does not report unavailable corpus as verified", async () => {
  const groups = [{id:"core",query:"search",params:['"mil"*']},{id:"literature",query:"literatureSearch",params:['"mil"*',null,null,null]}];
  const result = await readSearchPage((name, params) => {
    if (name.startsWith("literature")) throw new Error("Unavailable");
    return read(name,params);
  },groups);
  assert.deepEqual(result.unavailable,["literature"]);
  assert.ok(result.hits.core.length);
});


test("Context filters preserve independent qualifiers and old scoped URLs", () => {
  const initial = initialContextFilters({kind:"chapter",source:"TNP",book:"J"}, {lang:"pl"});
  assert.deepEqual(initial, {in:"bible",translation:"TNP",book:"J",lang:"pl"});
  delete initial.book;
  assert.equal(composeSearch(initial,"mił"), "in:bible translation:TNP lang:pl mił");
  const literary = initialContextFilters({kind:"literaryDivision",author:"philo",work:"tlg001",edition:"1st1K-eng1"}, {lang:"en"});
  assert.deepEqual(literary, {in:"literature",author:"philo",work:"tlg001",edition:"1st1K-eng1",lang:"en"});
  assert.deepEqual(routeSearchFilters({scope:"literature",author:"philo",work:"tlg001",edition:"1st1K-eng1",q:"lang:en creation"}), literary);
  assert.deepEqual(searchParts(composeSearch(literary,"creation")), {filters:literary,text:"creation"});
  assert.deepEqual(mergeSearchFilters(literary,{translation:"TNP",lang:"pl"}),{lang:"pl",translation:"TNP"});
  assert.deepEqual(searchParts("translation:TN",true),{filters:{},text:"translation:TN"});
  assert.deepEqual(searchParts("translation:TNP ",true),{filters:{translation:"TNP"},text:""});
});

test("Replacing search context discards only stale dependent filters", () => {
  const reading = {in:"bible",translation:"TNP",book:"J",lang:"pl"};
  const greek = {translation:"TR"};
  assert.deepEqual(mergeSearchFilters(reading,greek,true), {in:"bible",translation:"TR",book:"J"});
  assert.deepEqual(mergeSearchFilters(reading,greek), {...reading,translation:"TR"});
  assert.deepEqual(mergeSearchFilters(reading,{book:"Mt"},true), {...reading,book:"Mt"});
  assert.deepEqual(mergeSearchFilters(reading,{in:"literature"},true), {in:"literature"});
  const division = {in:"literature",author:"philo",work:"tlg001",edition:"1st1K-eng1",lang:"en"};
  assert.deepEqual(mergeSearchFilters(division,{author:"ignatius"},true), {in:"literature",author:"ignatius"});
  assert.deepEqual(mergeSearchFilters(division,{work:"tlg002"},true), {in:"literature",author:"philo",work:"tlg002"});
  assert.deepEqual(routeSearchFilters({scope:"literature",author:"philo",work:"tlg001",edition:"1st1K-eng1",q:"IN:BIBLE lang:GRC λόγος"}), {in:"bible",lang:"grc"});
});


test("Latin Greek search includes the dictionary and both Greek editions without scope filters", async () => {
  assert.deepEqual(searchParts(composeSearch({}, "agape")), {filters:{},text:"agape"});
  assert.deepEqual(routeSearchFilters({kind:"search",q:"agape"}), {});
  const expression = searchExpression("agape");
  const count = read("searchCount",[expression])[0].total;
  const hits = read("searchPage",[expression,count,0]);
  assert.ok(hits.some(hit => hit.kind === "entry" && hit.target === "ἀγάπη"));
  for (const edition of ["TR","F35-GRC"]) {
    assert.ok(hits.some(hit => hit.kind === "verse" && hit.source_id === edition && /ἀγάπη/u.test(hit.text.normalize("NFC"))));
    const scoped = await readSearchPage(read,[{id:"core",query:"filteredBibleSearch",params:[expression,edition,null,"grc"]}]);
    assert.ok(scoped.total > 0);
    assert.ok(scoped.hits.core.every(hit => hit.source_id === edition && hit.kind === "verse"));
  }
  assert.equal(read("searchCount",[searchExpression("AGAPĒ")])[0].total,count);
  assert.ok(read("searchCount",[searchExpression("agap")])[0].total >= count);
});

test("Strong identifiers and grammar codes search annotated Greek words", () => {
  assert.equal(searchExpression("G0026"), searchExpression("g26"));
  assert.equal(searchExpression("G26"), '"g26"');
  assert.equal(searchExpression("N-NSF"), '"morphnnsf"');
  for (const query of ["G26", "N-NSF"]) {
    const exp = searchExpression(query);
    const total = read("searchCount",[exp])[0].total;
    const hits = read("searchPage",[exp,total,0]);
    assert.ok(hits.some(hit => hit.kind === "entry" && hit.target === "ἀγάπη"));
    assert.ok(hits.some(hit => hit.source_id === "TR" && hit.kind === "verse"));
    assert.ok(hits.some(hit => hit.source_id === "F35-GRC" && hit.kind === "verse"));
    assert.ok(!hits.some(hit => ["TNP","KJV","UBG"].includes(hit.source_id)));
    if (query === "N-NSF") assert.ok(!hits.some(hit => hit.source_id === "F35-ENG"));
  }
  const exact = db.prepare("SELECT d.source,d.target,d.chapter,d.verse FROM corpus_fts JOIN search_documents d ON d.doc_id=corpus_fts.rowid WHERE corpus_fts MATCH ? AND d.kind='verse' AND d.source='TR'").all(searchExpression("G26"));
  const hasStrong = db.prepare("SELECT 1 FROM strong_tokens WHERE book_id=? AND chapter=? AND verse=? AND strong=26");
  assert.ok(exact.length && exact.every(hit => hasStrong.get(hit.target,hit.chapter,hit.verse)));
});

test("Chapter filter scopes both the exact result count and ranked page to one book chapter",async()=>{
  const params=[searchExpression("mił",true),"TNP","J",null,3];
  const scoped=await readSearchPage(read,[{id:"core",query:"chapterBibleSearch",params}]);
  assert.ok(scoped.total>0);
  assert.ok(scoped.hits.core.every(hit=>hit.target==="J" && hit.chapter===3 && hit.source_id==="TNP"));
  assert.deepEqual(searchParts("book:J chapter:3 mił"),{filters:{book:"J",chapter:"3"},text:"mił"});
  assert.deepEqual(mergeSearchFilters({book:"J",chapter:"3"},{book:"Mt"}),{book:"Mt"});
  assert.deepEqual(mergeSearchFilters({in:"bible",book:"J",chapter:"3"},{in:"notes"}),{in:"notes"});
  assert.ok(read("searchChapters",["TNP","J"]).some(row=>row.chapter===3));
});

test("Missing beginning of a Bible word falls back to normalized text in preview and full results", async () => {
  const route = {kind:"search", locale:"en", q:"in:bible lang:pl translation:TNP wyczaju"};
  const preview = await searchView(route, read, {preview:true});
  const full = await searchView(route, read);
  for (const result of [preview, full]) {
    assert.match(result.body, /TNP · Łk 2,42|TNP · Lk 2,42/);
    assert.match(result.body, /TNP · 1Kor 11,16/);
    assert.match(result.body, /zwyczaju/i);
    assert.doesNotMatch(result.body, /UBG ·|No passages found/);
  }
  assert.equal((await searchView({...route,q:route.q.replace("wyczaju","WYCZAJU")},read)).body,full.body);
  // Book identifiers come from the corpus. Verify the actual abbreviated
  // identifier via lookup rather than assuming a localized display spelling.
  const [luke] = read("searchBooks",[]).filter(row => row.name_en === "Luke");
  assert.ok(luke);
  const scoped = await searchView({...route,q:"in:bible lang:pl translation:TNP book:"+luke.abbr+" wyczaju"},read);
  assert.match(scoped.body, /2,42/);
  assert.doesNotMatch(scoped.body, /1Kor/);
  for (const preview of [true,false]) {
    const chapterQuery = "in:bible lang:pl translation:TNP book:"+luke.abbr+" chapter:2 wyczaju";
    const chapterScoped = await searchView({...route,q:chapterQuery},read,{preview});
    assert.match(chapterScoped.body,/2,42/);
    assert.doesNotMatch(chapterScoped.body,/1Kor|No passages found/);
    const wrongChapter = await searchView({...route,q:chapterQuery.replace("chapter:2","chapter:9999")},read,{preview});
    assert.match(wrongChapter.body,/No passages found/);
  }
  assert.match((await searchView({...route,q:route.q.replace("wyczaju",'"wyczaju"')},read)).body,/No passages found/);
  assert.match((await searchView({...route,q:route.q.replace("wyczaju","wyczaju AND Bóg")},read)).body,/No passages found/);
});

test("Existing indexed results never trigger the substring fallback", async () => {
  const queries = [];
  const recordingRead = (name,params) => { queries.push(name); return read(name,params); };
  for (const preview of [true,false]) {
    const result = await searchView({locale:"en",kind:"search",q:"in:bible lang:pl zwyczaju"}, recordingRead, {preview});
    assert.match(result.body,/zwyczaju/i);
  }
  assert.ok(!queries.some(name => name.includes("Substring")));
});

test("Strong concordance qualifier is separate from literal search and context", () => {
  assert.equal(strongIdentifier(" G04983 "), "g4983");
  assert.equal(strongIdentifier("h7225"), "h7225");
  assert.equal(strongIdentifier("G4983x"), null);
  assert.equal(searchExpression("G4983",true,{concordanceOnly:true}), 'annotations : "strongg4983"');
  assert.equal(searchExpression("H07225 AND G26",true,{concordanceOnly:true}), 'annotations : "strongh7225" AND annotations : "strongg26"');
  assert.equal(searchExpression("G04983",false,{literalStrong:true}), '"g04983"');
  assert.equal(searchExpression("G4983",true), '(normalized : "g4983" OR annotations : "strongg4983" OR annotations : "entrystrongg4983")');
  assert.throws(()=>searchExpression("body",true,{concordanceOnly:true}),SyntaxError);
  assert.deepEqual(searchParts("concordance:ONLY G4983"),{filters:{concordance:"only"},text:"G4983"});
  assert.deepEqual(mergeSearchFilters({in:"literature",author:"philo",work:"x"},{concordance:"only"}),{concordance:"only"});
  assert.deepEqual(mergeSearchFilters({concordance:"only"},{in:"books"}),{in:"books"});
  assert.deepEqual(mergeSearchFilters({concordance:"only"},{translation:"TR"}),{concordance:"only",translation:"TR"});
  assert.deepEqual(mergeSearchFilters({translation:"TR"},{concordance:"only"}),{translation:"TR",concordance:"only"});
  assert.equal(globalStrongQuery("G4983"),true);
  assert.equal(globalStrongQuery("concordance:only G4983"),false);
  assert.equal(globalStrongQuery("translation:TR G4983"),false);
});

test("Literal Strong spellings stay distinct from canonical concordance identities", async () => {
  const fixture = new DatabaseSync(":memory:");
  try {
    fixture.exec("CREATE VIRTUAL TABLE sample USING fts5(normalized,annotations)");
    const add = fixture.prepare("INSERT INTO sample(rowid,normalized,annotations) VALUES (?,?,?)");
    add.run(1,"G4983","");
    add.run(2,"G04983","");
    add.run(3,"G049830","");
    add.run(4,"σῶμα","strongg4983");
    add.run(5,"σῶμα","entrystrongg4983");
    const find = expression => fixture.prepare("SELECT rowid FROM sample WHERE sample MATCH ? ORDER BY rowid").all(expression).map(row=>row.rowid);
    assert.deepEqual(find(searchExpression("G04983",false,{literalStrong:true})),[2]);
    assert.deepEqual(find(searchExpression("G4983",false,{literalStrong:true})),[1]);
    assert.deepEqual(find(searchExpression("G04983",true)),[2,4,5]);
    assert.deepEqual(find(searchExpression("G4983",true)),[1,4,5]);
    assert.deepEqual(find(searchExpression("G04983",true,{concordanceOnly:true})),[4]);
    assert.deepEqual(find(searchExpression("G4983",true,{concordanceOnly:true})),[4]);
    // The real public literature view must use the exact spelling rather
    // than silently substituting the canonical concordance identifier.
    for (const preview of [true,false]) {
      const calls = [];
      const reader = (query,params) => {
        calls.push([query,params[0]]);
        return query.endsWith("Count") ? [{total:0}] : [];
      };
      await searchView({kind:"search",locale:"en",q:"in:literature G04983"},reader,{preview});
      assert.ok(calls.length);
      assert.ok(calls.every(([query,expression])=>query.startsWith("literatureSearch") && expression==='"g04983"'));
    }
  } finally { fixture.close(); }
});

test("Strong concordance distinguishes conflicting filters from malformed identifiers", async () => {
  const unexpectedRead = () => assert.fail("Invalid searches must not query the corpus");
  for (const locale of ["en","pl"]) {
    const scopeMessage = locale === "pl" ? /Konkordancję Stronga można przeszukiwać tylko w Biblii/ : /Strong concordance searches only Bible texts/;
    const syntaxMessage = locale === "pl" ? /Wpisz kod Stronga/ : /Enter a Strong code/;
    const filterMessage = locale === "pl" ? /Sprawdź filtry wyszukiwania/ : /Check the search filters/;
    for (const preview of [true,false]) {
      for (const q of ["concordance:only in:literature G4983","concordance:only author:x G4983"]) {
        const {body} = await searchView({kind:"search", locale, q},unexpectedRead,{preview});
        assert.match(body,scopeMessage);
        assert.doesNotMatch(body,syntaxMessage);
      }
      const invalid = await searchView({kind:"search",locale,q:"concordance:only chapter:3 G4983"},unexpectedRead,{preview});
      assert.match(invalid.body,filterMessage);
      assert.doesNotMatch(invalid.body,syntaxMessage);
      const malformed = await searchView({kind:"search",locale,q:"concordance:only agape"},unexpectedRead,{preview});
      assert.match(malformed.body,syntaxMessage);
    }
  }
});

test("Strong-only returns every independently tagged verse exactly once across editions", async () => {
  const expression=searchExpression("G4983",true,{concordanceOnly:true});
  const tr=db.prepare("SELECT DISTINCT 'TR' AS source,book_id,chapter,verse FROM strong_tokens WHERE strong=4983").all();
  const tagged=db.prepare("SELECT DISTINCT source_id AS source,book_id,chapter,verse,locator FROM verse_runs WHERE kind='text' AND locator LIKE 'usfx:strong:%'").all()
    .filter(row=>row.locator.split(":")[2].trim().split(/[\s,;]+/).some(code=>strongIdentifier(code)==="g4983"));
  const rows=[...tr,...tagged];
  const expected=new Set(rows.map(row=>JSON.stringify([row.source,row.book_id,row.chapter,row.verse])));
  const total=read("filteredBibleSearchCount",[expression,null,null,null])[0].total;
  assert.ok(total>50);
  const actual=db.prepare("SELECT d.source,d.target AS book_id,d.chapter,d.verse FROM corpus_fts JOIN search_documents d ON d.doc_id=corpus_fts.rowid WHERE corpus_fts MATCH ? AND d.kind='verse'").all(expression);
  assert.equal(actual.length,total);
  assert.deepEqual(new Set(actual.map(row=>JSON.stringify([row.source,row.book_id,row.chapter,row.verse]))),expected);
  assert.ok(actual.some(row=>row.source==="TR"));
  assert.ok(actual.some(row=>row.source==="F35-GRC"));
  assert.ok(actual.some(row=>row.source==="F35-ENG"));
  const normal=read("searchPage",[searchExpression("G4983",true),10000,0]);
  const normalKeys=new Set(normal.filter(row=>row.kind==="verse").map(row=>JSON.stringify([row.source_id,row.target,row.chapter,row.verse])));
  for(const hit of read("filteredBibleSearchPage",[expression,null,null,null,total,0]))
    assert.ok(normalKeys.has(JSON.stringify([hit.source_id,hit.target,hit.chapter,hit.verse])));
  // Combining the two filters must return exactly the selected edition's
  // concordance references, not literal matches or another tagged edition.
  const bookIds=new Map(db.prepare("SELECT abbr,book_id FROM books").all().map(row=>[row.abbr,row.book_id]));
  const key=hit=>JSON.stringify([hit.source_id,bookIds.get(hit.target),hit.chapter,hit.verse]);
  const trExpected=new Set([...expected].filter(ref=>JSON.parse(ref)[0]==="TR"));
  const groups=[{id:"core",query:"filteredBibleSearch",params:[expression,"TR",null,null]}];
  const first=await readSearchPage(read,groups);
  assert.equal(first.total,trExpected.size);
  assert.ok(first.pages>1);
  const hits=[];
  for(let page=1;page<=first.pages;page++){
    const result=await readSearchPage(read,groups,page);
    assert.equal(result.total,trExpected.size);
    assert.deepEqual(result.unavailable,[]);
    assert.ok(result.hits.core.every(hit=>hit.kind==="verse"&&hit.source_id==="TR"));
    hits.push(...result.hits.core.map(key));
  }
  assert.equal(hits.length,trExpected.size);
  assert.deepEqual(new Set(hits),trExpected);
  for(const q of ["concordance:only translation:TR G4983","translation:TR concordance:only G4983"]){
    const route={kind:"search",locale:"en",q};
    for(const preview of [true,false]){
      const result=await searchView(route,read,{preview});
      assert.match(result.body,/TR ·/);
      assert.doesNotMatch(result.body,/F35-(?:GRC|ENG) ·|data-strong-private-results|\/Dictionary\//);
      if(!preview)assert.match(result.body,new RegExp('class="search-count"[^>]*>[^<]*: '+trExpected.size+'<'));
    }
  }
  assert.match((await searchView({kind:"search",locale:"en",q:"G4983"},read)).body,/data-strong-private-results/);
});

test("Switching to or from native LXX numbering clears inherited incompatible references",()=>{
  assert.deepEqual(mergeSearchFilters({in:"bible",translation:"UBG",book:"Ps",chapter:"23",lang:"pl"},{translation:"LXX"},true),
    {in:"bible",translation:"LXX"});
  assert.deepEqual(mergeSearchFilters({in:"bible",translation:"LXX",book:"LXX-Ps",chapter:"23"},{translation:"UBG"},true),
    {in:"bible",translation:"UBG"});
  assert.deepEqual(mergeSearchFilters({translation:"UBG",book:"Ps",chapter:"23"},{translation:"LXX",book:"LXX-Ps",chapter:"22"}),
    {translation:"LXX",book:"LXX-Ps",chapter:"22"});
});
