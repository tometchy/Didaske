import { catalog, bookName } from "../i18n/index.js";
import { localized } from "../routes.js";
import { searchExpression, searchParts, routeSearchFilters, globalStrongQuery } from "../search-query.js";
import { readSearchPage, searchPageSize } from "../search-results.js";
import { editionLanguage } from "./literature.js";
import { verseText, trText, alignment, layerSelector } from "./verse-markup.js";
import { esc, link, section } from "./html.js";

export async function searchView(route, read, {preview=false,layers={}} = {}) {
  const {locale, q = ""} = route, scope = route.scope ?? "all";
  const t = catalog[locale], to = (kind, properties = {}) => ({kind, locale, ...properties});
  const filters = routeSearchFilters(route), {text} = searchParts(q);
  let body = `<noscript><p>${t.searchDisabled}</p>${link(to("catalog"), t.catalog)} · ${link(to("literature"), t.literature)}</noscript>`;
  const concordanceOnly = filters.concordance === "only";
  const globalStrong = globalStrongQuery(q, filters);
  // Only public counts belong to the snapshot results. Private hits are
  // mounted on-device separately, never stored in the HTML or search URLs.
  const language = filters.lang?.toLowerCase() ?? null, book = filters.book ?? null;
  const source = filters.translation ?? null;
  const chapter = filters.chapter === undefined ? null : Number(filters.chapter);
  const {author,work,edition} = filters;
  const collection = filters.in?.toLowerCase();
  const validCollection = !collection || ["bible", "literature"].includes(collection);
  const wantsBibleOnly = Boolean(concordanceOnly || source || book || chapter || collection === "bible");
  const wantsLiteratureOnly = Boolean(author || work || edition || collection === "literature");
  const bible = validCollection && !wantsLiteratureOnly;
  const literature = validCollection && !wantsBibleOnly;
  const coreOnly = wantsBibleOnly || Boolean(language);
  let expression, coreExpression;
  const conflictingScope = concordanceOnly && wantsLiteratureOnly;
  const invalidFilters = (filters.concordance && !concordanceOnly) || !validCollection ||
    (chapter !== null && (!book || !/^[1-9]\d{0,4}$/.test(filters.chapter)));
  if (conflictingScope || invalidFilters) {
    body += `<p role="status">${esc(conflictingScope ? t.searchStrongScope : t.searchInvalidFilters)}</p>`;
  } else {
    try {
      expression = searchExpression(text, false, {literalStrong:true});
      coreExpression = searchExpression(text, true, {concordanceOnly});
    } catch {
      expression = undefined;
      body += `<p role="status">${esc(concordanceOnly ? t.searchStrongSyntax : t.searchSyntax)}</p>`;
    }
  }
  if (expression === "" && q.trim()) body += `<p role="status">${esc(t.searchEnterText)}</p>`;
  if (expression) {
    if (globalStrong && !preview) body += '<div data-strong-private-results></div>';
    const groups = [];
    if (bible) groups.push({id:"core", query:chapter !== null ? "chapterBibleSearch" : coreOnly ? "filteredBibleSearch" : "search",
      params:coreOnly ? [coreExpression, source, book, language,...(chapter !== null ? [chapter] : [])] : [coreExpression]});
    if (literature) groups.push({id:"literature", query:language ? "filteredLiteratureSearch" : "literatureSearch",
      params:[expression, author ?? null, work ?? null, edition ?? null, ...(language ? [language] : [])]});
    const fetchResults = (currentGroups, unscopedExpression) => preview
      ? previewSearch(read,currentGroups,unscopedExpression)
      : readSearchPage(read,currentGroups,route.page);
    let results = await fetchResults(groups, coreOnly ? null : coreExpression);
    // Keep fast indexed prefix search, ranked results and advanced syntax.
    // If a simple word fragment yields no results, look for it within the
    // normalized core text (e.g. "wyczaju" in "zwyczaju"). Never reinterpret
    // exact phrases, Boolean expressions, grammar codes or Strong numbers.
    const fragment = /^"([\p{L}\p{N}]{4,64})"\*$/u.exec(coreExpression)?.[1];
    const empty = preview ? Object.values(results.hits).every(rows => !rows.length) : results.total === 0;
    if (fragment && empty && !results.unavailable.length && bible) {
      const fallback = groups.filter(group => group.id === "core").map(group => ({
        ...group,
        query:chapter !== null ? "chapterBibleSubstringSearch" : coreOnly ? "filteredBibleSubstringSearch" : "coreSubstringSearch",
        params:[fragment,...group.params.slice(1)]
      }));
      results = await fetchResults(fallback, null);
    }
    const {hits, total, page, pages, unavailable} = results;
    const core = hits.core ?? [], literary = hits.literature ?? [];
    if (unavailable.length) {
      const labels = unavailable.map(id => id === "literature" ? t.literature : coreOnly ? t.catalog : t.catalog + " · " + t.dictionary);
      body += `<p role="status">${esc(labels.join(" · "))} — ${esc(t.searchUnavailable)}</p>`;
    } else if (total && !preview) {
      body += `<p role="status" class="search-count">${esc(globalStrong ? t.searchPublicTotal : t.searchTotal)}: ${total.toLocaleString(locale)}</p>`;
    }
    const result = (anchor, text, language) =>
      `<li>${anchor}<p lang="${esc(language ?? "und")}">${esc(text.slice(0,preview ? 180 : 400))}</p></li>`;
    const verseHits = core.filter(hit=>hit.kind==="verse");
    const keys = hit=>JSON.stringify([hit.source_id,hit.target,hit.chapter,hit.verse]);
    const grouped = rows=>{
      const result=new Map();
      for(const row of rows){const key=keys(row);if(!result.has(key))result.set(key,[]);result.get(key).push(row);}
      return result;
    };
    let books=new Map(), runs=new Map(), words=new Map();
    if (!preview && verseHits.length) {
      const refs=JSON.stringify(verseHits.map(hit=>JSON.parse(keys(hit))));
      const results=await Promise.allSettled([
        read("searchResultBooks",[JSON.stringify([...new Set(verseHits.map(hit=>hit.target))])]),
        read("searchResultRuns",[refs]),read("searchResultWords",[refs])
      ]);
      if(results[0].status==="fulfilled")books=new Map(results[0].value.map(row=>[row.abbr,row]));
      if(results[1].status==="fulfilled")runs=grouped(results[1].value);
      if(results[2].status==="fulfilled")words=grouped(results[2].value);
      if(results.some(item=>item.status==="rejected"))body+=`<p role="status">${esc(t.searchUnavailable)}</p>`;
      if(verseHits.some(hit=>["TR","F35-GRC"].includes(hit.source_id)))body+=layerSelector(t,layers);
    }
    const coreItems = core.map(hit => {
      const anchor = hit.kind === "entry" ? link(to("entry", {key:hit.target}), hit.target, {detail:!preview}) :
        link(to("chapter", {source:hit.source_id, book:hit.target, chapter:hit.chapter}),
          `${hit.source_id} · ${hit.target} ${hit.chapter},${hit.verse_label ?? hit.verse}`, {fragment:"v" + hit.verse, query:"?sel="+encodeURIComponent(JSON.stringify([[hit.source_id,hit.target,hit.chapter,hit.verse]]))});
      if(preview || hit.kind!=="verse")return result(anchor,hit.text,hit.language);
      const source=hit.source_id, row=books.get(hit.target);
      const ref={source,book:hit.target,chapter:hit.chapter,verse:hit.verse,locale};
      const reference=esc(JSON.stringify({...ref,name:row ? bookName(locale,row) : hit.target,...(hit.verse_label != null ? {label:hit.verse_label,sourceOrder:hit.verse_order} : {})}));
      const rendered=source==="TR" ? trText(hit.text,words.get(keys(hit)),ref) : verseText(hit.text,runs.get(keys(hit)),ref,t);
      const compare=source==="LXX" ? "" : link({...ref,kind:"verse"},"⇄",{detail:true,label:t.compare,className:"verse-compare"});
      return `<li>${anchor}<p class="verse tag-verse search-verse" lang="${esc(hit.language ?? "und")}"><span class="verse-tools" data-reference="${reference}"><span>${esc(hit.verse_label ?? hit.verse)}</span>${compare}</span><span${row ? alignment(source,row.book_id,hit.chapter,hit.verse) : ""}>${rendered}</span></p></li>`;
    });
    const litItems = literary.map(hit => {
      const target = hit.legacy_work_id
        ? to("passage", {work:hit.legacy_work_id, chapter:hit.division_id})
        : to("literaryDivision", {author:hit.author_id, work:hit.work_id, edition:hit.edition_id, division:hit.division_id});
      const citation = [hit["author_name_" + locale], hit["title_" + locale], editionLanguage(hit.language, t), hit.reference].filter(Boolean);
      const anchor = link(target, citation.join(" · "),
        {fragment:(hit.legacy_work_id ? "v" : "s-") + hit.section_id});
      return result(anchor, hit.text, hit.language);
    });
    const list = (items, offset) => `<ol class="hits" start="${offset + 1}">` + items.join("") + '</ol>';
    const offset = (page - 1) * searchPageSize;
    if (preview) {
      body += list([...coreItems,...litItems],0);
      if (!coreItems.length && !litItems.length && !unavailable.length) body += `<p role="status">${esc(globalStrong ? t.searchNoPublicHits : t.noHits)}</p>`;
      return {body};
    }
    if (coreItems.length) body += scope === "all" ? section(coreOnly ? t.catalog : t.catalog + " · " + t.dictionary, list(coreItems, offset)) : list(coreItems, offset);
    if (litItems.length) body += scope === "all" ? section(t.literature, list(litItems, offset + coreItems.length)) : list(litItems, offset + coreItems.length);
    if (!coreItems.length && !litItems.length && !unavailable.length) body += `<p role="status">${esc(globalStrong ? t.searchNoPublicHits : t.noHits)} · ${esc(globalStrong ? t.searchPublicTotal : t.searchTotal)}: 0</p>`;
    if (pages > 1) {
      const pageLink = (number, label) => `<a data-search-page href="${esc(localized({...route, page:number}, locale))}">${esc(label)}</a>`;
      body += `<div class="pager search-pager" aria-label="${esc(t.searchPages)}">` +
        (page > 1 ? pageLink(page - 1, t.searchPrevious) : "") +
        `<span aria-current="page">${esc(t.searchPages)} ${page} / ${pages}</span>` +
        (page < pages ? pageLink(page + 1, t.searchNext) : "") + "</div>";
    }
  }
  return {title:t.search, group:"search", crumbs:[link(to("home"), "Didaske")], body};
}

// The live preview uses exactly the same named queries, qualifiers and hit links,
// but avoids complete counts and transfers only a bounded first batch per source.
async function previewSearch(read,groups,unscopedBibleExpression) {
  const results=await Promise.allSettled(groups.map(group=>read(group.query+"Page",[...group.params,8,0])));
  const unavailable=[];
  const hits=Object.fromEntries(groups.map((group,index)=>{
    const result=results[index];
    if(result.status==="fulfilled")return [group.id,result.value];
    unavailable.push(group.id);return [group.id,[]];
  }));
  // A dictionary prefix can occupy the entire first ranked core batch. In the
  // unscoped preview also surface actual matching verses from the SAME indexed
  // Bible query used on the complete scoped results page. Never synthesize hits.
  if(unscopedBibleExpression && groups.some(group=>group.id==="core") &&
      hits.core?.length && !hits.core.some(hit=>hit.kind==="verse")) {
    try {
      const verses=await read("filteredBibleSearchPage",[unscopedBibleExpression,null,null,null,4,0]);
      const dictionary=hits.core;
      hits.core=dictionary.flatMap((hit,index)=>verses[index]?[hit,verses[index]]:[hit]).slice(0,12);
    } catch { /* The unscoped ranked batch remains valid. */ }
  }
  return {hits,total:0,page:1,pages:1,unavailable};
}
