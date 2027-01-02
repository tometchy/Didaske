import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import queries from "../../app/src/queries.json" with {type:"json"};
import literatureQueries from "../../app/src/literature-queries.json" with {type:"json"};
import { parseRoute, pathFor, localized } from "../../app/src/routes.js";
import { view } from "../../app/src/views/reader.js";
import { catalog, pendingCount } from "../../app/src/i18n/index.js";
import { documentHtml } from "../../app/src/views/html.js";

const db=new DatabaseSync(fileURLToPath(new URL("../../build/content.sqlite3",import.meta.url)),{readOnly:true});
const literature=new DatabaseSync(fileURLToPath(new URL("../../build/literature.sqlite3",import.meta.url)),{readOnly:true});
function read(name,params=[]) {
  if (Object.hasOwn(literatureQueries, name)) return literature.prepare(literatureQueries[name]).all(...params);
  return db.prepare(queries[name]).all(...params);
}
function render(path) { return view(parseRoute(path),read); }
test("Public detail routes round trip across interface languages",()=>{
  for (const path of ["/pl/Biblia/Werset/Łk/3/16/#note-2","/en/Biblia/Werset/J/3/16/","/pl/Ojcowie/Ignatius/Ef/0/","/en/Dictionary/ἐν/","/pl/Biblia/Werset/J/1/1/#word-4"]) {
    const route=parseRoute(path);
    assert.equal(decodeURIComponent(pathFor(route)),path);
    assert.equal(parseRoute(localized(route,"en")).locale,"en");
  }
  for (const path of ["/pl/Biblia/TNP/J/-1/","/en/Study/TNP/J/0/16/notes/1/","/pl/Dictionary/a%2Fb/","/pl/%GG/"]) assert.equal(parseRoute(path),null);
});
for (const locale of ["en", "pl"]) {
  test(`Literature discovery, original references and source notes in ${locale}`, async () => {
    const root = "/" + locale + "/Teksty/";
    const catalog = await render(root);
    assert.doesNotMatch(catalog.body, /data-pdf|compare\.html/);
    assert.ok(catalog.body.includes(root + "philo/"));
    assert.ok(catalog.body.includes(root + "ignatius/"));
    const christian = await render(root + "filters/christian/");
    assert.ok(christian.body.includes(root + "ignatius/"));
    assert.ok(!christian.body.includes(root + "philo/"));
    const other = await render(root + "filters/non-christian/");
    assert.ok(other.body.includes(root + "philo/"));
    assert.ok(!other.body.includes(root + "ignatius/"));
    assert.ok((await render(root + "ignatius/")).body.includes("/" + locale + "/Ojcowie/Ignatius/Ef/"));
    const polishPath = root + "ignatius/Ef/lisiecki-1924-pl/";
    const ignatius = await render("/" + locale + "/Ojcowie/Ignatius/Ef/1/");
    assert.ok(ignatius.body.includes(polishPath + "1/"));
    const polish = await render(polishPath + "1/");
    assert.match(polish.body, /<span lang="pl">Powitałem Twoje/);
    assert.ok(polish.body.includes("Arkadiusz Lisiecki (1924)"));
    assert.ok(polish.body.includes("https://creativecommons.org/publicdomain/mark/1.0/"));
    assert.ok(polish.body.includes(locale === "pl" ? "Domena publiczna" : "Public domain"));
    assert.ok(polish.body.includes("/" + locale + "/Ojcowie/Ignatius/Ef/1/"));
    assert.ok(polish.body.includes(root + "ignatius/Ef/perseus-eng1/1/"));
    const base = root + "philo/tlg001/";
    const editions = await render(base);
    assert.ok(editions.body.includes(base + "1st1K-eng1/"));
    assert.ok(editions.body.includes(base + "1st1K-grc1/"));
    assert.ok(!editions.body.includes(base + "1st1K-pol"));
    const greekPath = base + "1st1K-grc1/1-25/";
    const greek = await render(greekPath);
    const english = await render(base + "1st1K-eng1/1-25/");
    assert.match(english.body, /id="s-24"><small>24<\/small><span lang="en">And if any one/);
    assert.match(greek.body, /id="s-24"><small>24<\/small><span lang="grc">εἰ δέ τις/);
    const notePath = greekPath + "#note-1-1";
    assert.ok(greek.body.includes('href="' + notePath + '" data-detail'));
    const note = await render(notePath);
    assert.ok(note.body.includes("I p. 1 M."));
    assert.ok(note.body.includes(greekPath + "#s-1"));
    assert.ok(note.body.includes("creativecommons.org"));
    assert.equal((await render(greekPath + "notes/1/999/")).missing, true);
    assert.equal((await render(base + "unknown/")).missing, true);
  });
}
test("Bible and literary search scopes retain their source and exact destination", async () => {
  const uri = "/en/Search/?scope=literature&author=philo&work=tlg001&edition=1st1K-eng1&q=creation";
  const route = parseRoute(uri);
  assert.deepEqual(parseRoute(localized(route, "pl")), {...route, locale:"pl"});
  const results = await view(route, read);
  assert.match(results.body, /class="hits"/);
  assert.match(results.body, /\/en\/Teksty\/philo\/tlg001\/1st1K-eng1\/[^/]+\/#s-/);
  assert.doesNotMatch(results.body, /<li><a href="[^"]*Biblia/);
  const lake = await render("/en/Search/?scope=literature&author=ignatius&work=Ef&edition=perseus-eng1&q=Theophorus");
  assert.match(lake.body, /\/en\/Teksty\/ignatius\/Ef\/perseus-eng1\/0\/#s-1/);
  assert.doesNotMatch(lake.body, /<li><a href="[^"]*Ojcowie/);
  const polish = await render("/pl/Search/?" + new URLSearchParams({scope:"literature",author:"ignatius",work:"Smyr",edition:"lisiecki-1924-pl",q:"kościół katolicki"}));
  assert.match(polish.body, /\/pl\/Teksty\/ignatius\/Smyr\/lisiecki-1924-pl\/8\/#s-2/);
  const qualifiers = await render("/en/Search/?" + new URLSearchParams({q:"in:literature author:philo work:tlg001 edition:1st1K-eng1 lang:en creation"}));
  assert.match(qualifiers.body, /\/en\/Teksty\/philo\/tlg001\/1st1K-eng1\/[^/]+\/#s-/);
  assert.doesNotMatch(qualifiers.body, /<li><a href="[^"]*Biblia/);
  const bible = await render("/en/Search/?q=creation&scope=bible");
  assert.match(bible.body, /<li><a href="\/en\/Biblia\//);
  assert.doesNotMatch(bible.body, /<li><a href="[^"]*(?:Dictionary|Teksty)/);
});
test("Catalog parity and Polish plural categories",()=>{
  assert.deepEqual(Object.keys(catalog.pl).sort(),Object.keys(catalog.en).sort());
  assert.deepEqual([1,2,5,12,22].map(n=>pendingCount("pl",n)),["1 oczekująca zmiana","2 oczekujące zmiany","5 oczekujących zmian","12 oczekujących zmian","22 oczekujące zmiany"]);
  assert.equal(pendingCount("en",1),"1 pending change");
});
for (const locale of ["pl","en"]) {
  test(`TNP direct, repeated and independently addressed source annotations in ${locale}`,async()=>{
    const renderAt=p=>render("/"+locale+p);
    const chapter=await renderAt("/Biblia/TNP/J/1/");
    const verse=chapter.body.split('id="v38"')[1].split("</p>")[0];
    assert.deepEqual([...verse.matchAll(/<strong>(.*?)<\/strong>/g)].map(m=>m[1]),["Czego szukacie?"]);
    const cmp=await renderAt("/Biblia/Werset/J/3/16/");
    assert.match(cmp.body,/#note-1"/);assert.match(cmp.body,/#note-2"/);
    const notes=await Promise.all([1,2].map(n=>renderAt("/Study/TNP/J/3/16/notes/"+n+"/")));
    assert.notEqual(notes[0].body,notes[1].body);assert.match(notes[0].body,/houto/);
    const repeated=await renderAt("/Biblia/TNP/1Kor/2/");
    const p=repeated.body.split('id="v15"')[1].split("</p>")[0];
    assert.equal((p.match(/#note-1"/g)??[]).length,2);
    const html=documentHtml(parseRoute("/"+locale+"/Biblia/TNP/J/1/"),chapter,{file:"assets/main.js",css:[]});
    assert.match(html,new RegExp('<html lang="'+locale+'"'));
    assert.match(html,/hreflang="x-default"/);
  });
}
test("Greek words, source annotations and introductions are real linked content",async()=>{
  const chapter=await render("/en/Biblia/TR/J/1/");
  assert.match(chapter.body,/\/en\/Biblia\/Werset\/J\/1\/1\/#word-2"/);
  assert.match(chapter.body,/data-book="John" data-chapter="1" data-verse="1"/);
  const word=await render("/pl/Study/TR/J/1/1/words/2/");
  assert.match(word.body,/początku/);assert.match(word.body,/ἀρχή/);assert.match(word.body,/N-DSF/);
  const fathers=await render("/en/Ojcowie/Ignatius/Ef/0/");
  assert.equal(fathers.missing,undefined);assert.match(fathers.body,/lang="grc"/);
  assert.equal((await render("/en/Biblia/TNP/Rdz/1/")).missing,true);
});
test("Search preserves ranked public destinations across language and Greek accents",async()=>{
  const hits=(html)=>Array.from(html.matchAll(/<li><a href="([^"]+)"/g),m=>m[1].replace(/^\/(pl|en)\//,"/"));
  const en=await render("/en/Search/?q="+encodeURIComponent("λόγος"));
  const pl=await render("/pl/Search/?q="+encodeURIComponent("λογος"));
  assert.deepEqual(hits(en.body),hits(pl.body));
  assert.ok(hits(en.body).length);
  const english=await render("/en/Search/?q=grace");
  assert.match(english.body,/class="hits"/);
  for(const route of hits(english.body)) assert.ok(parseRoute("/en"+route));
});

test("Whole books use the edition's chapters and retain direct verse, note and word links", async () => {
  for (const [source,book,id] of [["TNP","J","John"],["TR","Flm","Phlm"],["UBG","Rt","Ruth"]]) {
    const route = parseRoute(`/pl/Biblia/${source}/${book}/1/`);
    const {body} = await view(route,read,{},true);
    const chapters = read("chapters",[source,id]).map(row => row.chapter);
    assert.ok(chapters.length);
    assert.deepEqual([...body.matchAll(/class="passage" data-chapter="(\d+)"/g)].map(m=>Number(m[1])),chapters);
    assert.doesNotMatch(body,/class="pager"/);
    const ids = [...body.matchAll(/class="verse" id="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(ids).size,ids.length);
    assert.ok(ids.includes("v1"));
    if (source==="TNP") {
      assert.match(body,/id="c3-v16"/);
      assert.match(body,/Werset\/J\/3\/16\/#note-2/);
    }
    if (source==="TR") assert.match(body,/Werset\/Flm\/1\/1\/#word-1/);
  }
});

test("Chapter headings appear immediately before the first verse in both reading modes and locales", async () => {
  for (const [locale,label] of [["pl","Rozdział"],["en","Chapter"]]) {
    const route = parseRoute(`/${locale}/Biblia/TNP/J/3/`);
    for (const continuous of [false,true]) {
      const {body} = await view(route,read,{},continuous);
      const headings = [...body.matchAll(/<div class="passage" data-chapter="(\d+)"><h2>([^<]+)<\/h2><p class="verse" id="([^"]+)"/g)];
      const expected = continuous ? read("chapters",["TNP","John"]).map(row => row.chapter) : [3];
      assert.deepEqual(headings.map(match => Number(match[1])),expected);
      for (const [,number,heading,firstId] of headings) {
        assert.equal(heading,`${label} ${number}`);
        assert.equal(firstId,number === "3" ? "v1" : `c${number}-v1`);
      }
    }
  }
});

for (const locale of ["pl","en"]) {
  test(`Chapter navigation brackets the text and follows edition boundaries in ${locale}`, async () => {
    for (const [source,book,chapter,neighbors] of [
      ["TNP","J",1,[2]], ["TNP","J",3,[2,4]], ["TNP","J",21,[20]], ["TR","Flm",1,[]]
    ]) {
      const base = `/${locale}/Biblia/${source}/${book}/`;
      const {body} = await render(base + chapter + "/");
      const pagers = [...body.matchAll(/<div class="pager(?: next-only)?">([\s\S]*?)<\/div>/g)];
      assert.equal(pagers.length, neighbors.length ? 2 : 0);
      if (source === "TNP" && chapter === 1) {
        assert.ok(pagers.every(pager => pager[0].includes('class="pager next-only"')));
      } else {
        assert.ok(pagers.every(pager => !pager[0].includes("next-only")));
      }
      if (!neighbors.length) continue;
      const passage = body.indexOf('<div class="passage"');
      assert.ok(passage > pagers[0].index);
      assert.ok(passage < pagers[1].index);
      assert.equal(pagers[0][0], pagers[1][0]);
      for (const pager of pagers) {
        assert.deepEqual([...pager[1].matchAll(/href="([^"]+)"/g)].map(m=>m[1]), neighbors.map(n=>base+n+"/"));
      }
    }
  });
}

test("Dictionary entries compact casing and gloss variants but retain distinct grammatical and source groups", async () => {
  const first = {form:"Τότε",lemma:"τότε",source:"interlinear",polish:"Wtedy",english:"At that time",grammar:"ADV",code:"ADV",pronunciation:"tote"};
  const rows = [
    first,
    {...first,english:"At the same time"},
    {...first,polish:"Wówczas",english:"Then"},
    {...first,form:"τότε",polish:"wtedy",english:"then"},
    {...first,form:"τότε",polish:"wtedy",english:"at that time"},
    {...first,form:"τότε",polish:"wtedy",english:"at the time"},
    {...first,form:"τότε",polish:"wtedy",english:"that time"},
    {...first,code:"CONJ",grammar:"CONJ"},
    {...first,source:"supplement",english_kind:"dictionary"},
    {...first,lemma:"ἄλλος"},
  ];
  for (const locale of ["pl","en"]) {
    const entry = await view({kind:"entry",locale,key:"τοτε"}, async name => {
      if (name === "senses") return rows;
      if (name === "familyForms") return [];
      throw Error("Unexpected query: " + name);
    });
    const cards = [...entry.body.matchAll(/<article class="sense">([\s\S]*?)<\/article>/g)];
    assert.equal(cards.length,4);
    assert.match(cards[0][1], /Wtedy \/ Wówczas/);
    assert.match(cards[0][1], /At that time \/ At the same time \/ Then \/ at the time \/ that time/);
    assert.equal((cards[0][1].match(/<dd lang="grc">/g) ?? []).length,1);
    assert.match(cards[1][1], /CONJ/);
    assert.match(cards[2][1], /supplement/);
    const html = documentHtml({kind:"entry",locale,key:"τοτε"},entry,{css:[],file:"fixture.js"});
    const footer = html.match(/<footer>([\s\S]*?)<\/footer>/)[1];
    assert.equal((footer.match(/<a /g) ?? []).length,2);
    assert.ok(footer.includes(catalog[locale].application));
    assert.ok(footer.includes(catalog[locale].help));
    assert.ok(!footer.includes(catalog[locale].literature));
  }
});

for (const locale of ["pl", "en"]) {
  test(`Code and corpus notices remain separate in ${locale}`, async () => {
    const t = catalog[locale];
    const tnp = await render("/" + locale + "/Biblia/TNP/J/1/");
    const ubg = await render("/" + locale + "/Biblia/UBG/J/1/");
    const compared = await render("/" + locale + "/Biblia/Werset/J/3/16/");
    const help = await render("/" + locale + "/Help/");
    assert.ok(tnp.body.includes(t.tnpCredit));
    assert.ok(ubg.body.includes(t.ubgCredit));
    assert.ok(compared.body.includes(t.tnpCredit));
    assert.ok(compared.body.includes(t.ubgCredit));
    assert.ok(help.body.includes(t.licenseScope));
    assert.match(help.body, /href="\/LICENSE\.txt"/);
    assert.match(help.body, /href="\/THIRD_PARTY_LICENSES\.md"/);
    assert.match(t.tnpCredit, /Fundacja Świadome Chrześcijaństwo/);
    assert.match(t.tnpCredit, locale === "pl" ? /bez korzyści finansowych i bez zmian tekstu/ : /without financial benefit or changes to the text/);
  });
}

test("Septuagint is discoverable in both locales with native chapter and verse destinations", async () => {
  for (const locale of ["pl", "en"]) {
    const prefix = "/" + locale;
    const root = await render(prefix + "/Biblia/LXX/");
    assert.ok(root.body.includes(prefix + "/Biblia/LXX/LXX-Rdz/"));
    assert.ok(root.body.includes(prefix + "/Biblia/LXX/LXX-Ps/"));
    assert.ok(root.body.includes(prefix + "/Biblia/LXX/LXX-4Mch/"));
    assert.ok(root.body.includes("https://github.com/openlxx/openlxx.org/tree/f24676c4e5b61405d80d43e0ddad883b3d5c4014/data/sources/swete"));
    assert.equal(read("books",["LXX"]).length,55);
    assert.ok(read("books",["LXX"]).every(row=>row.new_testament===0));
    const genesis = await render(prefix + "/Biblia/LXX/LXX-Rdz/1/");
    assert.match(genesis.body, /id="v1"/);
    assert.match(genesis.body, /ΕΝ ΑΡΧΗ ἐποίησεν/);
    assert.doesNotMatch(genesis.body, /verse-compare/);
    const psalm = await render(prefix + "/Biblia/LXX/LXX-Ps/23/");
    assert.match(psalm.body, /Τοῦ κυρίου ἡ γῆ/);
    assert.ok((await render(prefix + "/Biblia/Werset/LXX-Ps/23/1/")).missing);
    const lament = await render(prefix + "/Biblia/LXX/LXX-Lm/1/");
    assert.ok(lament.body.indexOf("ΚΑΙ ἐγένετο") > lament.body.indexOf('id="v1"'));
    assert.match(lament.body,/ΚΑΙ ἐγένετο/);
    const split = await render(prefix + "/Biblia/LXX/LXX-Rdz/31/");
    assert.match(split.body, /<span>48a<\/span>/);
    assert.match(split.body, /<span>48b<\/span>/);
    assert.ok(split.body.indexOf("<span>48a</span>") < split.body.indexOf("<span>47</span>"));
    assert.ok(split.body.indexOf("<span>47</span>") < split.body.indexOf("<span>48b</span>"));
    const extra = await render(prefix + "/Biblia/LXX/LXX-Ps/151/");
    assert.match(extra.body, /Μικρὸς ἤμην/);
    const old = await render(prefix + "/Biblia/Werset/Ps/23/1/");
    assert.doesNotMatch(old.body, /Septuagint/);
  }
  const found=read("filteredBibleSearch", ['"αρχη"', "LXX", "LXX-Rdz","grc"]);
  assert.ok(found.length);
  assert.ok(found.every(row=>row.source_id==="LXX" && row.target==="LXX-Rdz"));
});
