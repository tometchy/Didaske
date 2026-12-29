import { isLiteratureRoute, literatureNavigation, literatureView } from "./literature.js";
import { dictionaryFamilies, familyView, wordParts } from "./word-families.js";
import { searchView } from "./search.js";
import { wordBody } from "../word-study.js";
import { downloadsView } from "../downloads.js";
import { greekChapter, grammarDescription, knownForms, formKey, words } from "../greek.js";
import { catalog, bookName } from "../i18n/index.js";
import { basePath, localized } from "../routes.js";
import { editionSwitcher, esc, grid, link, section, searchMetadata } from "./html.js";

function chapterLinks(t, chapters, anchor) {
  return grid(chapters.map(chapter => anchor(chapter, {label:t.chapter + " " + chapter})), "numbers");
}

function groupByVerse(rows) {
  const verses=new Map();
  for (const row of rows) {
    if (!verses.has(row.verse)) verses.set(row.verse,[]);
    verses.get(row.verse).push(row);
  }
  return verses;
}
function sourceCredit(source, t) {
  const notices = {TNP:t.tnpCredit, UBG:t.ubgCredit};
  const family = {
    "F35-GRC": ["Copyright © 2020 Wilbur N. Pickering; Dwayne Green, Robert A. Boyd", "grcf35", "CC BY-NC-ND 4.0", "by-nc-nd"],
    "F35-ENG": ["Copyright © 2016 Wilbur N. Pickering, second edition", "engf35", "CC BY-SA 4.0", "by-sa"]
  };
  const credits = [source].flat().map(id => {
    const f = family[id];
    return f ? `${esc(f[0])} · <a href="https://ebible.org/${f[1]}/">eBible.org</a> · <a href="https://creativecommons.org/licenses/${f[3]}/4.0/">${f[2]}</a>` : notices[id] ? esc(notices[id]) : "";
  }).filter(Boolean);
  return credits.length ? `<aside class="credit">${credits.join("<br>")}</aside>` : "";
}
function verseText(text, runs, route, t) {
  if (!runs?.length) return esc(text);
  return runs.map(run => {
    if (run.kind === "footnoteRef") {
      const ordinal = run.note_ordinal;
      return ordinal ? `<sup>${link({...route, kind:"note", ordinal},run.text,{detail:true,label:`${t.note} ${ordinal} · ${route.book} ${route.chapter},${route.verse}`})}</sup>` : `<sup>${esc(run.text)}</sup>`;
    }
    if (run.kind !== "text") return "";
    const styles = JSON.parse(run.styles);
    let value = esc(run.text);
    if (styles.includes("added_text")) value = `<i>${value}</i>`;
    if (styles.includes("jesus_quote") || styles.includes("bold")) value = `<strong>${value}</strong>`;
    if (styles.includes("italic")) value = `<i>${value}</i>`;
    if (styles.includes("superscript")) value = `<sup>${value}</sup>`;
    if (styles.includes("small_caps")) value = `<span style="font-variant:small-caps">${value}</span>`;
    return value;
  }).join("");
}
function trText(text, words, route) {
  if (!words?.length) return esc(text);
  let pos = 0;
  const fragments = [];
  for (const word of words) {
    const start = text.indexOf(word.greek,pos);
    if (start < pos) continue;
    fragments.push(esc(text.slice(pos,start)),link({...route,kind:"word",ordinal:word.position},word.greek,{detail:true,className:"token"}));
    pos = start + word.greek.length;
  }
  return fragments.join("") + esc(text.slice(pos));
}
function fatherText(text,known,route) {
  let end=0;
  const parts=[];
  for(const word of words(text)) {
    const i=text.indexOf(word,end), key=formKey(word);
    parts.push(esc(text.slice(end,i)),known.has(key) ? link({...route,kind:"entry",key},word,{detail:true}) : `<span>${esc(word)}</span>`);
    end=i+word.length;
  }
  return parts.join("")+esc(text.slice(end));
}
function fatherPassage(row,route,known) {
  return `<span class="father-text aligned" lang="grc" data-father>${fatherText(row.text,known,route)}</span>`;
}
function byReference(rows) {
  const index=new Map();
  for (const row of rows) {
    const ref=[row.book_id,row.chapter,row.verse].join("/");
    if (!index.has(ref)) index.set(ref,[]);
    index.get(ref).push(row);
  }
  return index;
}
const annotationKeys = {polish:"glossPl",morphology:"greekStrongGloss",english:"glossEn",code:"grammar",pronunciation:"pronunciation"};
function layerSelector(t,layers) {
  return `<details class="layer-selector"><summary>${t.layers}</summary><fieldset><legend>${t.alignedTitle}</legend>${Object.entries(annotationKeys).map(([key,label])=>`<label><input type="checkbox" data-layer="${key}" ${layers[key] ? "checked" : ""}> ${t[label]}</label>`).join("")}</fieldset></details>`;
}
function alignment(source,book,chapter,verse) {
  return ["TR","F35-GRC"].includes(source) ? ` class="aligned" data-book="${esc(book)}" data-chapter="${chapter}" data-verse="${verse}"${source==="F35-GRC" ? ' data-greek-source="F35-GRC"' : ""}` : "";
}
function definitionList(items) {
  return '<dl>' + items.filter(([,v]) => v != null && v !== "").map(([label,value,lang]) => `<div><dt>${esc(label)}</dt><dd${lang ? ` lang="${lang}"` : ""}>${esc(value)}</dd></div>`).join("") + '</dl>';
}
// The dictionary is indexed by a normalized form, but each corpus occurrence
// may have its own capitalization and gloss. Collapse display-equivalent
// records without changing corpus data or merging distinct grammatical senses.
function senses(rows,t) {
  const clean = value => String(value ?? "").normalize("NFC").trim().replace(/\s+/gu," ");
  const folded = value => clean(value).toLowerCase();
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify([folded(row.form),folded(row.lemma),row.source,row.attribution,
      row.grammar,row.code,row.pronunciation,row.english_kind]);
    if (!groups.has(key)) groups.set(key,{row,polish:new Map(),english:new Map()});
    const group = groups.get(key);
    for (const lang of ["polish","english"]) {
      const value = clean(row[lang]), normalized = folded(value);
      if (value && !group[lang].has(normalized)) group[lang].set(normalized,value);
    }
  }
  return [...groups.values()].map(({row,polish,english}) => `<article class="sense">${definitionList([[t.form,row.form,"grc"],[t.glossPl,[...polish.values()].join(" / "),"pl"],[row.english_kind==="dictionary" ? t.greekDictionaryMeaning : t.glossEn,[...english.values()].join(" / "),"en"],[t.grammar,row.code ?? row.grammar],[t.pronunciation,row.pronunciation],[t.source,row.attribution || row.source]])}</article>`).join("");
}
function pager(ids,current,anchor,t) {
  const index = ids.indexOf(current);
  const nextOnly = index === 0 && index+1 < ids.length;
  return '<div class="pager' + (nextOnly ? ' next-only' : '') + '">' + (index > 0 ? anchor(ids[index-1], "← "+t.previous) : "") + (index >= 0 && index+1 < ids.length ? anchor(ids[index+1], t.next+" →") : "") + '</div>';
}
export async function view(route, read, layers = {}, continuous = false) {
  const {locale,kind,source,chapter,verse} = route, t = catalog[locale];
  if (isLiteratureRoute(kind)) return literatureView(route, read);
  if (kind === "search") return searchView(route, read);
  const to = (kind,params={}) => ({...route,...params,kind});
  const a = (kind,title,params={},opts={}) => link(to(kind,params),title,opts);
  const group = ({home:"catalog",translation:"catalog",book:"catalog",chapter:"catalog",verse:"catalog",note:"catalog",word:"catalog",family:"dictionary",entry:"dictionary",dictionaryLetter:"dictionary",fathers:"literature",author:"literature",work:"literature",passage:"literature",tag:"tags"})[kind] ?? kind;
  const crumbs = kind !== "home" ? [a("home","Didaske")] : [];
  if (group!==kind && kind !== "home") crumbs.push(a(group,t[group]));
  const model = (title,body,description) => ({title,body,group,crumbs,description});
  const missing = () => ({...model(t.unavailable,a("catalog",t.catalog)),missing:true});
  if (["home", "catalog", "translation"].includes(kind)) {
    const sources = await read("translations");
    const preferred = locale === "pl" ? "UBG" : "KJV";
    const selected = source ?? (sources.find(row => row.source_id === preferred) ?? sources[0])?.source_id;
    if (!selected || !sources.some(row => row.source_id === selected)) return missing();
    const books = await read("books", [selected]);
    const contents = [t.oldTestament, t.newTestament].map((heading, testament) => {
      const links = books.filter(row => row.new_testament === testament)
        .map(row => a("book", bookName(locale, row), {book:row.abbr, source:selected}));
      return links.length ? `<section class="testament"><h2>${esc(heading)}</h2>${grid(links, "books")}</section>` : "";
    });
    return model(t.catalog, editionSwitcher(t.translation, selected, sources.filter(row => row.source_id !== selected)
      .map(row => a("translation", row.source_id + " · " + row.name, {source:row.source_id})), undefined, {translation:selected, lang:sources.find(row => row.source_id === selected).language}) +
      contents.join("") + sourceCredit(selected, t));
  }
  if (route.book) {
    const [b] = await read("lookupBook",[route.book]);
    if (!b) return missing();
    const id = b.book_id, name = bookName(locale,b);
    const ref = `${name} ${chapter}${verse ? "," + verse : ""}`;
    const back = (s="TNP") => a("chapter", "← "+t.back,{source:s},{fragment:"v"+verse});
    if (source) crumbs.push(a("translation",source));
    if (kind === "book" || kind === "chapter") {
      const sources = await read("translations");
      const editions = await Promise.all(sources.map(async row => ({
        ...row, chapters:(await read("chapters", [row.source_id, id])).map(entry => entry.chapter)
      })));
      const chapters = editions.find(row => row.source_id === source)?.chapters;
      if (!chapters?.length) return missing();
      const picker = editionSwitcher(t.translation, source, editions.filter(row => row.source_id !== source).map(row => {
        const target = row.chapters.includes(chapter) ? "chapter" : row.chapters.length ? "book" : "translation";
        return a(target, row.source_id, {source:row.source_id});
      }), undefined, {translation:source, lang:editions.find(row => row.source_id === source).language}, {book:name});
      if (kind === "book") return model(name, picker + section(t.chapters,
        chapterLinks(t, chapters, (chapter, options) => a("chapter", chapter, {chapter}, options))) + sourceCredit(source,t));
      if (!chapters.includes(chapter)) return missing();
      crumbs.push(a("book",name));
      const passages = [];
      let description;
      for (const number of continuous ? chapters : [chapter]) {
        const part = {...route, chapter:number};
        const [rows,runs,words] = await Promise.all([read("chapter",[source,id,number]),
          (source==="TNP" || source.startsWith("F35-")) ? read("chapterRuns",[source,id,number]) : [],
          source==="TR" ? read("words",[id,number]) : []]);
        if (number === chapter) description = rows[0]?.text;
        const grouped = groupByVerse(runs), tokens = groupByVerse(words);
        const heading = `<h2>${esc(t.chapter)} ${number}</h2>`;
        // Keep the address of the requested chapter's #v fragment stable.
        const prefix = number === chapter ? "" : `c${number}-`;
        const body = rows.map(v=>{
          const r = {...part,verse:v.verse};
          const text = source==="TR" ? trText(v.text,tokens.get(v.verse),r) : verseText(v.text,grouped.get(v.verse),r,t);
          const compare = link({...r,kind:"verse"},"⇄",{detail:true,label:`${t.compare} · ${route.book} ${number},${v.verse}`,className:"verse-compare"});
          return `<p class="verse" id="${prefix}v${v.verse}"><span class="verse-tools"><span>${v.verse}</span>${compare}</span><span lang="${esc(v.language)}"${alignment(source,id,number,v.verse)}>${text}</span></p>`;
        }).join("");
        passages.push(`<div class="passage" data-chapter="${number}">${heading}${body}</div>`);
      }
      const navigation = continuous || chapters.length < 2 ? "" : pager(chapters,chapter,(ch,s)=>a("chapter",s,{chapter:ch}),t);
      return model(continuous ? name : ref, picker+(["TR","F35-GRC"].includes(source) ? layerSelector(t,layers) : "")+
        navigation+passages.join("")+navigation+sourceCredit(source,t), description);
    }
    if (kind === "verse") {
      const [rows,runs,tags,neighbors] = await Promise.all([read("comparison",[id,chapter,verse]),read("verseRuns",[id,chapter,verse]),read("verseTags",[id,chapter,verse]),read("neighbors",[id,chapter,verse,id,chapter,verse])]);
      if (!rows.length) return missing();
      const tr=rows.some(s=>s.source_id==="TR") ? await read("greekVerseWords",[id,chapter,verse]) : [];
      const items = rows.map(s=>{
        const title = a("chapter",s.source_id,{source:s.source_id},{fragment:"v"+verse});
        const text = s.source_id==="TR" ? trText(s.text,tr,route) : verseText(s.text,runs.filter(run=>(run.source_id ?? "TNP")===s.source_id),{...route,source:s.source_id},t);
        return `<section class="comparison"><h2>${title} <small>${esc(s.name)}</small></h2><p lang="${esc(s.language)}"${alignment(s.source_id,id,chapter,verse)}>${text}</p></section>`;
      }).join("");
      const credits = sourceCredit(rows.map(row=>row.source_id),t);
      return model(ref,`<p class="edition-line"${searchMetadata({book:route.book},{book:name})}>${t.compare}</p>`+items+((tr.length || rows.some(s=>s.source_id==="F35-GRC")) ? layerSelector(t,layers) : "")+(tags.length ? section(t.tags,grid(tags.map(tag=>a("tag",tag.title,{slug:tag.slug},{detail:true})))) : "")+back(rows[0].source_id)+'<div class="pager">'+neighbors.map(n=>a("verse",t[n.direction],n)).join("")+'</div>'+credits, rows[0].text);
    }
    if (kind === "note") {
      const edition = source ?? "TNP";
      const [note] = edition === "TNP" ? await read("note",[id,chapter,verse,route.ordinal])
        : await read("editionNote",[edition,id,chapter,verse,route.ordinal]);
      if (!note) return missing();
      return model(`${ref} · ${t.note} ${route.ordinal}`,`<p class="edition-line"${searchMetadata({book:route.book},{book:name})}>${esc(edition)} · ${esc(note.label)}</p><blockquote lang="${edition === "TNP" ? "pl" : "en"}">${esc(note.body)}</blockquote>`+back(edition)+sourceCredit(edition,t));
    }
    if (kind === "word") {
      const [word] = await read("word",[id,chapter,verse,route.ordinal]);
      if (!word) return missing();
      const tokens=(await greekChapter(read,id,chapter)).get(verse) ?? [];
      const selected=tokens.findIndex(token=>token.source?.position===word.position);
      const analyzed=tokens[selected];
      const morphology=analyzed?.morphology;
      const start=Math.max(0,selected-2);
      const context=selected<0 ? "" : tokens.slice(start,selected+3).map((token,i)=>
        i+start===selected ? "<b>"+esc(token.greek)+"</b>" : esc(token.greek)).join(" ");
      const lines=[[t.grammar,word.grammar+" · "+grammarDescription(word.grammar,t.greekGrammar)],
        [t.lemma,word.lemma,"grc"],[t.strong,word.strong ? "G"+word.strong : null],
        [t.glossPl,analyzed?.polish.join(" / "),"pl"],
        [t.greekStrongGloss,morphology?.values.join(" / ") || (morphology?.state==="missing" ? t.greekMissing : t.greekUnavailable)],
        [analyzed?.translationKind==="dictionary" ? t.greekDictionaryMeaning : t.glossEn,analyzed?.english.join(" / "),"en"],
        [t.pronunciation,analyzed?.pronunciation.join(" / ")],[t.definition,word.definition,"en"]];
      const [rows,parts]=await Promise.all([read("senses",[word.form_key]),read("wordParts",[word.strong])]);
      const wordStudy={reference:`TR · ${esc(ref)}`,context,lines,parts:wordParts(parts,locale,t.families),
        dictionary:rows.length ? a("entry",t.dictionary,{key:word.form_key},{detail:true}) : "",
        back:back("TR"),englishDictionary:analyzed?.translationKind==="dictionary"};
      return {...model(word.greek,wordBody(wordStudy)),wordStudy};
    }
  }
  if (kind === "family") {
    const rows = await read("familyMembers",[route.family]);
    if (!rows.length) return missing();
    const {title,body} = familyView(rows,locale,t.families);
    return model(title,body);
  }
  if (kind === "dictionary") {
    const chars = await read("dictionaryInitials");
    return model(t.dictionary,grid(chars.map(({initial})=>a("dictionaryLetter",initial,{initial})),"numbers"));
  }
  if (kind === "dictionaryLetter") {
    const entries = await read("dictionaryPage",[route.initial]);
    return entries.length ? model(route.initial,grid(entries.map(e=>a("entry",e.form,{key:e.form_key},{detail:true})),"books")) : missing();
  }
  if (kind === "entry") {
    const [rows,forms] = await Promise.all([read("senses",[route.key]),read("familyForms",[route.key])]);
    return rows.length ? model(rows[0].form,dictionaryFamilies(forms,locale,t.families)+section(t.senses,senses(rows,t))+`<aside class="credit">${esc(t.interlinearCredit)}</aside>`) : missing();
  }
  if (kind === "fathers") return model(t.fathers,grid([a("literature",t.literature),a("author",t.author)]));
  if (kind === "author") return model(t.author,grid((await read("works")).map(w=>a("work",t.works[w.work_id] ?? w.work_id,{work:w.work_id}))));
  if (kind === "work" || kind === "passage") {
    const w = t.works[route.work] ?? route.work, chapters = (await read("workChapters",[route.work])).map(c=>c.chapter);
    if (!chapters.length) return missing();
    const [work] = await read("literatureLegacyWork", [route.work]);
    const navigation = work && await literatureNavigation(read, {
      locale, author:work.author_id, work:work.work_id, legacyWork:work.legacy_work_id,
      legacy:true, division:chapter?.toString(), searchLabels:{author:t.author,work:w}
    });
    const picker = navigation?.picker ?? "";
    const links = section(t.chapters, chapterLinks(t, chapters, (chapter, options) => a("passage", chapter, {chapter}, options)));
    if (kind === "work") return model(w, picker + links);
    const rows = await read("passage",[route.work,chapter]);
    if (!rows.length) return missing();
    crumbs.push(a("work",w));
    const known=await knownForms(read,rows.map(row=>row.text));
    return model(`${w} · ${chapter}`,picker+layerSelector(t,layers)+rows.map(r=>`<p class="verse" id="v${r.ordinal}"><small>${esc(r.ordinal)}</small>${fatherPassage(r,route,known)}</p>`).join("")+pager(chapters,chapter,(ch,s)=>a("passage",s,{chapter:ch}),t)+`<aside class="credit">${esc(t.fathersCredit)}</aside>`);
  }
  if (kind === "tags") return model(t.tags,grid((await read("tags")).map(tag=>a("tag",tag.title,{slug:tag.slug}))));
  if (kind === "tag") {
    const [tag] = await read("tag",[route.slug]);
    if (!tag) return missing();
    const [refs,ranges,texts,runs, tokens,fathers]=await Promise.all([
      read("tagReferences",[route.slug]),read("tagRanges",[route.slug]),read("greekTagTexts",[route.slug]),
      read("greekTagRuns",[route.slug]),read("greekTagWords",[route.slug]),read("greekTagFathers",[route.slug])]);
    const strong=byReference(tokens);
    let editions="";
    for (const {source_id:source} of await read("translations")) {
      const selected=texts.filter(row=>row.source_id===source);
      const notes=byReference(runs.filter(row=>(row.source_id ?? "TNP")===source));
      if (!selected.length || selected.length!==refs.length) continue;
      const body=selected.map(row=>{
        const r={...route,source,book:row.abbr,chapter:row.chapter,verse:row.verse}, ref=[row.book_id,row.chapter,row.verse].join("/");
        const text=source==="TR" ? trText(row.text,strong.get(ref),r)
          : verseText(row.text,notes.get(ref),r,t);
        const reference = esc(JSON.stringify({source,book:row.abbr,chapter:row.chapter,verse:row.verse,name:bookName(locale,row) || row.abbr}));
        const compare = link({...r,kind:"verse"},"⇄",{detail:true,label:t.compare,className:"verse-compare"});
        return `<p class="verse tag-verse"><span class="verse-tools" data-reference="${reference}"><span>${esc(row.abbr)} ${row.chapter}:${row.verse}</span>${compare}</span><span lang="${esc(row.language)}"${alignment(source,row.book_id,row.chapter,row.verse)}>${text}</span></p>`;
      }).join("");
      editions+=`<details name="tag-edition"${editions ? "" : " open"}><summary>${esc(source)}</summary>${body}${sourceCredit(source,t)}</details>`;
    }
    const known=await knownForms(read,fathers.map(f=>f.text));
    const fatherRows=fathers.map(f=>`<p>${a("passage",(t.works[f.work_id] ?? f.work_id)+" "+f.chapter+","+f.ordinal,{work:f.work_id,chapter:f.chapter},{fragment:"v"+f.ordinal})} ${fatherPassage(f,route,known)}</p>`).join("");
    return model(tag.title,`<p>${esc(tag.description)}</p><p>${ranges.map(r=>esc(r.fragment)).join(" · ")}</p>`+
      ((tokens.length || fathers.length || texts.some(row=>row.source_id==="F35-GRC")) ? layerSelector(t,layers) : "")+section(t.references,editions+fatherRows));
  }
  if (kind === "knowledge") return model(t.knowledge,grid(["literature","dictionary","tags"].map(kind=>a(kind,t[kind]))));
  if (kind === "personalNotes") return model(t.personalNotes, `<p>${esc(t.notesRequiresJavaScript)}</p>`);
  if (kind === "application") return model(t.application,downloadsView(locale));
  if (kind === "help") return model(t.help,`<p>${t.helpBody}</p><p>${t.helpDock}</p><p>${t.families.help}</p><p>${t.helpPanels}</p><p>${t.searchHelp}</p><p>${esc(t.licenseScope)} <a href="${basePath}LICENSE.txt">${esc(t.codeLicense)}</a> · <a href="${basePath}THIRD_PARTY_LICENSES.md">${esc(t.contentLicenses)}</a></p>`);
  return missing();
}
