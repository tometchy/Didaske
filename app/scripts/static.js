import { createHash } from "node:crypto";
import { createReadStream,createWriteStream } from "node:fs";
import { createGzip,gzipSync } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { SiteTar } from "./tar.js";
import { HtmlCompactor } from "./compact-html.js";
import { packWordStudy } from "../src/word-study.js";
import { verifyWordStudy } from "./verify-word-study.js";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import "./build-literature.js";
import literatureQueries from "../src/literature-queries.json" with {type:"json"};
import queries from "../src/queries.json" with {type:"json"};
import { view } from "../src/views/reader.js";
import { detailNavigation, documentHtml, standaloneHtml, esc } from "../src/views/html.js";
import { basePath, pathFor, publicOrigin, studyId } from "../src/routes.js";

const started=Date.now();
const sample=process.argv.includes("--sample");
const archive=process.argv.includes("--tar");
const appRoot=fileURLToPath(new URL("..",import.meta.url)), dir=join(appRoot,archive ? "dist-tar-assets" : sample ? "dist" : "dist-preview"), build=join(appRoot,"../build");
if (!sample && !archive && !process.argv.includes("--full-local-preview")) throw new Error("Select --sample or --full-local-preview. Source redistribution and device releases require review.");
const dataDir=join(dir,"data");
mkdirSync(dataDir,{recursive:true});
async function packageDatabase(filename, manifestName) {
  const snapshot = join(build, filename);
  const manifestPath = join(build, manifestName);
  const sourceManifest = readFileSync(manifestPath);
  const expected = JSON.parse(sourceManifest);
  const digest = createHash("sha256");
  const stream = createReadStream(snapshot);
  stream.on("data", chunk => digest.update(chunk));
  const compressed = join(dataDir, filename + ".gz");
  await pipeline(stream, createGzip({level:9}), createWriteStream(compressed));
  if (digest.digest("hex") !== expected.sha256) throw new Error("Snapshot changed during static build: " + filename);
  writeFileSync(join(dataDir, manifestName), sourceManifest);
  return {db:new DatabaseSync(snapshot, {readOnly:true}), sourceManifest, manifestPath, expected, gzipBytes:statSync(compressed).size};
}
const core = await packageDatabase("content.sqlite3", "manifest.json");
const literature = await packageDatabase("literature.sqlite3", "literature-manifest.json");
const {db, expected} = core;
function checkGenerations() {
  for (const pack of [core, literature]) {
    if (!pack.sourceManifest.equals(readFileSync(pack.manifestPath))) throw new Error("Snapshot changed before rendering finished");
  }
}
checkGenerations();

const manifest=JSON.parse(readFileSync(join(dir,".vite/manifest.json"),"utf8"));
const assets=Object.values(manifest).find(e=>e.isEntry && e.src==="index.html");
const prepared = Object.fromEntries([
  ...Object.entries(queries).map(([name, sql]) => [name, db.prepare(sql)]),
  ...Object.entries(literatureQueries).map(([name, sql]) => [name, literature.db.prepare(sql)]),
]);
const lookups=new Map(), perRoute=new Map();
function read(name,params=[]) {
  const cached=["translations","books","lookupBook","chapters","works","workChapters","literatureAuthors","literatureWorks","literatureLegacyWork","literatureEditions","literatureDivisions"].includes(name);
  const key=JSON.stringify([name,...params]);
  if (cached && lookups.has(key)) return lookups.get(key);
  if (perRoute.has(key)) return perRoute.get(key);
  const rows=prepared[name].all(...params);
  if (cached) lookups.set(key,rows);
  else perRoute.set(key,rows);
  return rows;
}
function* literatureRoutes() {
  for (const classification of ["christian", "non-christian"]) yield {kind:"literatureFilter", classification};
  for (const {author_id:author} of read("literatureAuthors")) {
    yield {kind:"literaryAuthor", author};
    for (const {work_id:work, legacy_work_id} of read("literatureWorks", [author])) {
      if (!legacy_work_id) yield {kind:"literaryWork", author, work};
      for (const {edition_id:edition, legacy} of read("literatureEditions", [author, work])) {
        if (legacy) continue; // This edition uses its original Ojcowie addresses.
        yield {kind:"literaryEdition", author, work, edition};
        for (const {division_id:division} of read("literatureDivisions", [author, work, edition])) {
          yield {kind:"literaryDivision", author, work, edition, division};
        }
      }
    }
  }
}
function* inventory() {
  for (const kind of ["home","catalog","help","application","personalNotes","knowledge","literature","fathers","author","tags","dictionary","search"]) yield {kind};
  yield* literatureRoutes();
  for (const {slug} of read("tags")) yield {kind:"tag",slug};
  for (const {work_id:work} of read("works")) {
    yield {kind:"work",work};
    for (const {chapter} of read("workChapters",[work])) yield {kind:"passage",work,chapter};
  }
  for (const {source_id:source} of read("translations")) {
    yield {kind:"translation",source};
    for (const {book_id:id,abbr:book} of read("books",[source])) {
      yield {kind:"book",source,book};
      const chapters=read("chapters",[source,id]);
      for (const {chapter} of chapters) if (!sample || (book==="J" && [1,2,3,4].includes(chapter)) || (source==="LXX" && book==="LXX-Rdz" && [1,2].includes(chapter)) || (source==="LXX" && book==="LXX-Ps" && [22,23,151].includes(chapter))) yield {kind:"chapter",source,book,chapter};
    }
  }
  // Include the cross-book example reached through the root of John 1:5.
  const where="WHERE v.source_id != 'LXX'" + (sample ? " AND ((b.abbr='J' AND v.chapter IN (1,2,3,4)) OR (b.abbr='Mt' AND v.chapter=1 AND v.verse=20))" : "");
  for (const row of db.prepare(`SELECT DISTINCT b.abbr AS book,v.chapter,v.verse FROM verses v JOIN books b USING(book_id) ${where} ORDER BY book,chapter,verse`).iterate()) yield {kind:"verse",...row};
  for (const {family} of db.prepare("SELECT family FROM greek_families ORDER BY family").iterate()) yield {kind:"family",family};
  if (sample) {
    const rows=db.prepare("SELECT DISTINCT form_key AS key FROM form_senses WHERE form_key IN (SELECT form_key FROM strong_tokens WHERE book_id='John' AND chapter=1 AND verse=1)").all();
    for (const {key} of rows) yield {kind:"entry",key};
  } else {
    for (const {initial} of read("dictionaryInitials")) yield {kind:"dictionaryLetter",initial};
    for (const {key} of db.prepare("SELECT DISTINCT form_key AS key FROM form_senses").iterate()) yield {kind:"entry",key};
  }
}
const notesForVerse = db.prepare("SELECT source_id AS source,note_ordinal AS ordinal FROM verse_footnotes WHERE book_id=? AND chapter=? AND verse=? ORDER BY source_id,note_ordinal");

function* studyRoutes(route) {
  if (route.kind === "verse") {
    const [{book_id}] = read("lookupBook", [route.book]);
    const reference = [book_id, route.chapter, route.verse];
    for (const {source,ordinal} of notesForVerse.all(...reference)) yield {...route, kind:"note", source, ordinal};
    for (const {position} of read("greekVerseWords", reference)) yield {...route, kind:"word", ordinal:position};
  } else if (route.kind === "literaryDivision") {
    const passages = read("literaturePassages", [route.author, route.work, route.edition, route.division]);
    for (const passage of passages) {
      let ordinal = 0;
      for (const part of JSON.parse(passage.segments)) {
        if (Object.hasOwn(part, "note")) yield {...route, kind:"literaryNote", section:passage.section_id, ordinal:++ordinal};
      }
    }
  }
}

async function studySections(route) {
  const sections = [], notes=[], words=[];
  for (const detail of studyRoutes(route)) {
    const model = await view(detail, read);
    if (model.missing) throw new Error("Missing detail: " + pathFor(detail));
    const section=`<section id="${esc(studyId(detail))}" data-study>${detailNavigation(detail)}<h1>${esc(model.title)}</h1><div data-body>${model.body}</div></section>`;
    sections.push(section);
    if(detail.kind==="word") words.push({route:detail,model});
    else notes.push(section);
  }
  const wrap=parts=>parts ? `<main class="page" id="study-sections">${parts}</main>` : "";
  const original=wrap(sections.join(""));
  const packed=packWordStudy(words,route.locale);
  if (!packed) return {original,selected:original,words:0};
  verifyWordStudy(packed,words);
  const candidate=wrap(notes.join("")+packed);
  return Buffer.byteLength(candidate)<Buffer.byteLength(original)
    ? {original,selected:candidate,words:words.length} : {original,selected:original,words:0};
}

const archivePath=join(build,"pages.tar");
const tar=archive ? new SiteTar(archivePath+".partial") : null;
const archiveDigest=createHash("sha256");
function addMember(path,content) {
  const data=Buffer.isBuffer(content) ? content : Buffer.from(content);
  // Both writers receive the same render output. The independent verifier
  // recomputes this unambiguous framed digest using the archived bytes.
  archiveDigest.update(path+"\0"+data.length+"\0").update(data);
  tar.add(path,data);
}
let files=0,bytes=0,mapFiles=0;
let urls=[];
function write(rel,content) {
  if (tar) addMember(rel,content);
  else {
    const dest=join(dir,rel);
    mkdirSync(dirname(dest),{recursive:true});
    writeFileSync(dest,content);
  }
  bytes+=Buffer.byteLength(content);files++;
}
function flushMap() {
  if (!urls.length) return;
  write("sitemap-"+(++mapFiles)+".xml.gz",gzipSync(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join("")}</urlset>`));
  urls=[];
}
const groups={};
const compactor=new HtmlCompactor();
const studyPacking={documents:0,words:0,savedBytes:0,tarPayloadSavedBytes:0};
const rounded=n=>Math.ceil(n/512)*512;
for (const row of inventory()) {
  perRoute.clear();
  for (const locale of ["pl","en"]) {
    const route={...row,locale}, url=pathFor(route), rel=decodeURIComponent(url.slice(basePath.length));
    const model=await view(route,read);
    if (model.missing) throw new Error("Inventory references absent content: "+url);
    const study = await studySections(route);
    const render=["entry","verse","family"].includes(route.kind) ? standaloneHtml : documentHtml;
    const original=render(route,model,assets,study.selected);
    if(study.words) {
      const before=Buffer.byteLength(render(route,model,assets,study.original));
      const after=Buffer.byteLength(original);
      studyPacking.documents++;studyPacking.words+=study.words;
      studyPacking.savedBytes+=before-after;
      studyPacking.tarPayloadSavedBytes+=rounded(before)-rounded(after);
    }
    const html=await compactor.compact(original,route.kind+"-"+locale);
    write(join(rel,"index.html"),html);
    groups[row.kind]=(groups[row.kind] ?? 0)+Buffer.byteLength(html);
    if (!["literatureFilter","search"].includes(route.kind)) {
      const alternate=lang=>new URL(pathFor({...route,locale:lang==="x-default" ? "pl" : lang}),publicOrigin).href;
      const links=["pl","en","x-default"].map(lang=>`<xhtml:link rel="alternate" hreflang="${lang}" href="${esc(alternate(lang))}"/>`).join("");
      urls.push(`<url><loc>${esc(new URL(url,publicOrigin).href)}</loc>${links}</url>`);
    }
    if (urls.length===10000) flushMap();
    if (locale==="pl" && ["catalog","translation","book","chapter","verse","fathers","author","work","passage","tags","tag","literature"].includes(route.kind)) {
      const alias=rel.slice(3);
      write(join(alias,"index.html"),`<!doctype html><html lang="pl"><meta charset="utf-8"><title>${esc(model.title)} · Didaske</title><meta name="robots" content="noindex,follow"><link rel="canonical" href="${esc(new URL(url,publicOrigin).href)}"><meta http-equiv="refresh" content="0;url=${esc(url)}"><a href="${esc(url)}">${esc(model.title)}</a></html>`);
    }
  }
}
flushMap();
write("sitemap.xml",`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Array.from({length:mapFiles},(_,i)=>"<sitemap><loc>"+esc(new URL(basePath+"sitemap-"+(i+1)+".xml.gz",publicOrigin).href)+"</loc></sitemap>").join("")}</sitemapindex>`);
const home=pathFor({kind:"home",locale:"pl"});
write("index.html",`<!doctype html><html lang="pl"><meta charset="utf-8"><title>Didaske</title><meta http-equiv="refresh" content="0;url=${home}"><a href="${home}">Polski</a> · <a href="${basePath}en/" lang="en">English</a></html>`);
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${new URL(basePath + "sitemap.xml", publicOrigin).href}\n`);
write("404.html",`<!doctype html><html lang="pl"><meta charset="utf-8"><title>404 · Didaske</title><h1>404</h1><a href="${home}">Wróć do biblioteki</a> · <a href="${basePath}en/" lang="en">Return to the library</a></html>`);
checkGenerations();
const report={mode:archive ? "full-tar" : sample ? "sample" : "full-local-preview",documents:files,documentBytes:bytes,snapshotBytes:expected.bytes,snapshotGzipBytes:core.gzipBytes,literatureBytes:literature.expected.bytes,literatureGzipBytes:literature.gzipBytes,snapshotSha256:expected.sha256,elapsedSeconds:(Date.now()-started)/1000};
const assetDir=join(dir,"assets");
const builtAssets=readdirSync(assetDir,{recursive:true,withFileTypes:true}).filter(e=>e.isFile());
const assetBytes=builtAssets.reduce((sum,file)=>sum+statSync(join(file.parentPath,file.name)).size,0);
const publicFiles=readdirSync(join(appRoot,"public"),{recursive:true,withFileTypes:true}).filter(e=>e.isFile());
const publicBytes=publicFiles.reduce((sum,file)=>sum+statSync(join(file.parentPath,file.name)).size,0);
report.siteFiles=files+builtAssets.length+publicFiles.length+5;
report.siteBytes=bytes+core.gzipBytes+literature.gzipBytes+core.sourceManifest.length+literature.sourceManifest.length+assetBytes+publicBytes+statSync(join(dir,".vite/manifest.json")).size;
report.sizeBudgetBytes=800_000_000;
report.withinSizeBudget=report.siteBytes<=report.sizeBudgetBytes;
report.documentBytesByKind=groups;
report.htmlOptimization=compactor.report;
report.studyPacking=studyPacking;
report.siteBytesBeforeHtmlOptimization=report.siteBytes+compactor.report.originalBytes-compactor.report.optimizedBytes+studyPacking.savedBytes;
if (tar) {
  for (const file of readdirSync(dir,{recursive:true,withFileTypes:true})) {
    if (!file.isFile()) continue;
    const absolute=join(file.parentPath,file.name), path=absolute.slice(dir.length+1);
    // The canonical root page was already rendered above.
    if (path!=="index.html") addMember(path,readFileSync(absolute));
  }
  tar.finish();
  renameSync(archivePath+".partial",archivePath);
  report.memberSha256=archiveDigest.digest("hex");
  report.tarBytes=statSync(archivePath).size;
  report.tarBytesBeforeHtmlOptimization=report.tarBytes+compactor.report.tarPayloadSavedBytes+studyPacking.tarPayloadSavedBytes;
}
report.elapsedSeconds=(Date.now()-started)/1000;
writeFileSync(join(build,sample ? "sample-site-report.json" : "full-site-report.json"),JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify(report));
if (archive && process.env.GITHUB_STEP_SUMMARY) {
  const h=report.htmlOptimization;
  const summary=[
    "## HTML optimization (same corpus and renderer)",
    "| Metric | Before | After |",
    "| --- | ---: | ---: |",
    "| Served site bytes | "+report.siteBytesBeforeHtmlOptimization+" | "+report.siteBytes+" |",
    "| TAR bytes | "+report.tarBytesBeforeHtmlOptimization+" | "+report.tarBytes+" |",
    "| Rendered HTML bytes | "+h.originalBytes+" | "+h.optimizedBytes+" |",
    "",
    "Changed documents: "+h.changed+" / "+h.documents+". Rejected candidates: "+h.rejected+"; minifier errors: "+h.errors+" (originals retained). Optimization seconds: "+h.elapsedSeconds.toFixed(2)+".",
    "Shared word-detail table: "+studyPacking.savedBytes+" bytes saved across "+studyPacking.words+" word fragments in "+studyPacking.documents+" documents.",
    "Per-route gzip/Brotli samples and whitespace candidate comparison are in full-site-report.json.",
    ""
  ].join("\n");
  writeFileSync(process.env.GITHUB_STEP_SUMMARY,summary+"\n",{flag:"a"});
}
db.close();
literature.db.close();
