import { catalog } from "../i18n/index.js";
import { localized, pathFor } from "../routes.js";
import { maxSearchLength, searchExpression, searchParts } from "../search-query.js";
import { readSearchPage, searchPageSize } from "../search-results.js";
import { editionLanguage } from "./literature.js";
import { esc, link, section } from "./html.js";

export async function searchView(route, read) {
  const {locale, q = "", author, work, edition} = route, scope = route.scope ?? "all";
  const t = catalog[locale], to = (kind, properties = {}) => ({kind, locale, ...properties});
  const searchForm = {kind:"search", locale};
  const restricted = scope !== "all";
  let selector = "";
  if (restricted) {
    const person = author && (await read("literatureAuthors")).find(row => row.author_id === author);
    const labels = [route.source || person?.["name_" + locale] || author || (scope === "bible" ? t.catalog : t.literature)];
    if (work) {
      const currentWork = (await read("literatureWorks", [author])).find(row => row.work_id === work);
      labels.push(currentWork?.["title_" + locale] ?? work);
    }
    if (edition) {
      const currentEdition = (await read("literatureEditions", [author, work])).find(row => row.edition_id === edition);
      labels.push(currentEdition ? editionLanguage(currentEdition.language, t) + " · " + edition : edition);
    }
    selector = `<p>${esc(t.searchScope)} · ${esc(labels.join(" / "))}</p>` +
      ["scope", "source", "author", "work", "edition"].filter(key => route[key])
        .map(key => `<input type="hidden" name="${key}" value="${esc(route[key])}">`).join("") +
      `<a href="${esc(localized({...searchForm, q}, locale))}">${esc(t.showAllSearch)}</a>`;
  }
  let body = `<form action="${pathFor(searchForm)}" class="search">${selector}<label for="q">${esc(t.searchLibrary)}</label>` +
    `<div><input id="q" type="search" name="q" value="${esc(q)}" maxlength="${maxSearchLength}"><button>${t.search}</button></div></form>` +
    `<noscript><p>${t.searchDisabled}</p>${link(to("catalog"), t.catalog)} · ${link(to("literature"), t.literature)}</noscript>`;
  const {filters, text} = searchParts(q);
  const language = filters.lang?.toLowerCase() ?? null, book = filters.book ?? null;
  const source = filters.translation ?? route.source ?? null;
  const collection = filters.in?.toLowerCase();
  const validCollection = !collection || ["bible", "literature"].includes(collection);
  const matchesScope = scope === "all" || !collection || scope === collection;
  const wantsBibleOnly = Boolean(source || book);
  const bible = validCollection && matchesScope && scope !== "literature" && collection !== "literature" &&
    (!route.source || route.source.toLowerCase() === source.toLowerCase());
  const literature = validCollection && matchesScope && !wantsBibleOnly && scope !== "bible" && collection !== "bible";
  const coreOnly = wantsBibleOnly || scope === "bible" || collection === "bible" || Boolean(language);
  let expression;
  try {
    expression = searchExpression(text);
    if (!validCollection) throw new SyntaxError();
  } catch {
    expression = undefined;
    body += `<p role="status">${esc(t.searchSyntax)}</p>`;
  }
  if (expression === "" && q.trim()) body += `<p role="status">${esc(t.searchEnterText)}</p>`;
  if (expression) {
    const groups = [];
    if (bible) groups.push({id:"core", query:coreOnly ? "filteredBibleSearch" : "search",
      params:coreOnly ? [expression, source, book, language] : [expression]});
    if (literature) groups.push({id:"literature", query:language ? "filteredLiteratureSearch" : "literatureSearch",
      params:[expression, author ?? null, work ?? null, edition ?? null, ...(language ? [language] : [])]});
    const {hits, total, page, pages, unavailable} = await readSearchPage(read, groups, route.page);
    const core = hits.core ?? [], literary = hits.literature ?? [];
    if (unavailable.length) {
      const labels = unavailable.map(id => id === "literature" ? t.literature : coreOnly ? t.catalog : t.catalog + " · " + t.dictionary);
      body += `<p role="status">${esc(labels.join(" · "))} — ${esc(t.searchUnavailable)}</p>`;
    } else if (total) {
      body += `<p role="status" class="search-count">${esc(t.searchTotal)}: ${total.toLocaleString(locale)}</p>`;
    }
    const result = (anchor, text, language) =>
      `<li>${anchor}<p lang="${esc(language ?? "und")}">${esc(text.slice(0,400))}</p></li>`;
    const coreItems = core.map(hit => {
      const anchor = hit.kind === "entry" ? link(to("entry", {key:hit.target}), hit.target, {detail:true}) :
        link(to("chapter", {source:hit.source_id, book:hit.target, chapter:hit.chapter}),
          `${hit.source_id} · ${hit.target} ${hit.chapter},${hit.verse}`, {fragment:"v" + hit.verse});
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
