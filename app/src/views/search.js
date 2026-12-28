import { catalog } from "../i18n/index.js";
import { localized } from "../routes.js";
import { searchExpression, searchParts, routeSearchFilters } from "../search-query.js";
import { readSearchPage, searchPageSize } from "../search-results.js";
import { editionLanguage } from "./literature.js";
import { esc, link, section } from "./html.js";

export async function searchView(route, read, {preview=false} = {}) {
  const {locale, q = ""} = route, scope = route.scope ?? "all";
  const t = catalog[locale], to = (kind, properties = {}) => ({kind, locale, ...properties});
  const filters = routeSearchFilters(route), {text} = searchParts(q);
  let body = `<noscript><p>${t.searchDisabled}</p>${link(to("catalog"), t.catalog)} · ${link(to("literature"), t.literature)}</noscript>`;
  const language = filters.lang?.toLowerCase() ?? null, book = filters.book ?? null;
  const source = filters.translation ?? null;
  const {author,work,edition} = filters;
  const collection = filters.in?.toLowerCase();
  const validCollection = !collection || ["bible", "literature"].includes(collection);
  const wantsBibleOnly = Boolean(source || book || collection === "bible");
  const wantsLiteratureOnly = Boolean(author || work || edition || collection === "literature");
  const bible = validCollection && !wantsLiteratureOnly;
  const literature = validCollection && !wantsBibleOnly;
  const coreOnly = wantsBibleOnly || Boolean(language);
  let expression, coreExpression;
  try {
    expression = searchExpression(text);
    coreExpression = searchExpression(text, true);
    if (!validCollection) throw new SyntaxError();
  } catch {
    expression = undefined;
    body += `<p role="status">${esc(t.searchSyntax)}</p>`;
  }
  if (expression === "" && q.trim()) body += `<p role="status">${esc(t.searchEnterText)}</p>`;
  if (expression) {
    const groups = [];
    if (bible) groups.push({id:"core", query:coreOnly ? "filteredBibleSearch" : "search",
      params:coreOnly ? [coreExpression, source, book, language] : [coreExpression]});
    if (literature) groups.push({id:"literature", query:language ? "filteredLiteratureSearch" : "literatureSearch",
      params:[expression, author ?? null, work ?? null, edition ?? null, ...(language ? [language] : [])]});
    const {hits, total, page, pages, unavailable} = preview ? await previewSearch(read,groups,coreOnly ? null : coreExpression) : await readSearchPage(read, groups, route.page);
    const core = hits.core ?? [], literary = hits.literature ?? [];
    if (unavailable.length) {
      const labels = unavailable.map(id => id === "literature" ? t.literature : coreOnly ? t.catalog : t.catalog + " · " + t.dictionary);
      body += `<p role="status">${esc(labels.join(" · "))} — ${esc(t.searchUnavailable)}</p>`;
    } else if (total && !preview) {
      body += `<p role="status" class="search-count">${esc(t.searchTotal)}: ${total.toLocaleString(locale)}</p>`;
    }
    const result = (anchor, text, language) =>
      `<li>${anchor}<p lang="${esc(language ?? "und")}">${esc(text.slice(0,preview ? 180 : 400))}</p></li>`;
    const coreItems = core.map(hit => {
      const anchor = hit.kind === "entry" ? link(to("entry", {key:hit.target}), hit.target, {detail:!preview}) :
        link(to("chapter", {source:hit.source_id, book:hit.target, chapter:hit.chapter}),
          `${hit.source_id} · ${hit.target} ${hit.chapter},${hit.verse}`, {fragment:"v" + hit.verse, query:"?sel="+encodeURIComponent(JSON.stringify([[hit.source_id,hit.target,hit.chapter,hit.verse]]))});
      return result(anchor, hit.text, hit.language);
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
      if (!coreItems.length && !litItems.length && !unavailable.length) body += `<p role="status">${esc(t.noHits)}</p>`;
      return {body};
    }
    if (coreItems.length) body += scope === "all" ? section(coreOnly ? t.catalog : t.catalog + " · " + t.dictionary, list(coreItems, offset)) : list(coreItems, offset);
    if (litItems.length) body += scope === "all" ? section(t.literature, list(litItems, offset + coreItems.length)) : list(litItems, offset + coreItems.length);
    if (!coreItems.length && !litItems.length && !unavailable.length) body += `<p role="status">${esc(t.noHits)} · ${esc(t.searchTotal)}: 0</p>`;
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
