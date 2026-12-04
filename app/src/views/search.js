import { catalog } from "../i18n/index.js";
import { localized, pathFor } from "../routes.js";
import { editionLanguage } from "./literature.js";
import { esc, link, section } from "./html.js";

export async function searchView(route, read) {
  const {locale, q, author, work, edition} = route, scope = route.scope ?? "all";
  const t = catalog[locale], to = (kind, properties = {}) => ({kind, locale, ...properties});
  const searchForm = {kind:"search", locale};
  const restricted = (scope === "literature" && author) || (scope === "bible" && route.source);
  let selector;
  if (restricted) {
    const person = author && (await read("literatureAuthors")).find(row => row.author_id === author);
    const labels = [route.source || person?.["name_" + locale] || author];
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
  } else {
    const options = [["all", t.allSources], ["bible", t.catalog], ["literature", t.literature]];
    selector = `<label for="scope">${esc(t.searchScope)}</label><select name="scope" id="scope">` +
      options.map(([value, name]) => `<option value="${value}"${scope === value ? " selected" : ""}>${esc(name)}</option>`).join("") + "</select>";
  }
  let body = `<form action="${pathFor(searchForm)}" class="search">${selector}<label for="q">${esc(t.searchLibrary)}</label>` +
    `<div><input id="q" type="search" name="q" value="${esc(q)}" maxlength="160"><button>${t.search}</button></div></form>` +
    `<noscript><p>${t.searchDisabled}</p>${link(to("catalog"), t.catalog)} · ${link(to("literature"), t.literature)}</noscript>`;
  if (q?.trim()) {
    const normalized = q.trim().slice(0,160).toLowerCase().normalize("NFD").replace(/\p{Mn}/gu,"")
      .replaceAll("ł","l").replaceAll("ς","σ").replaceAll('"','""');
    const expression = '"' + normalized + '"';
    const [coreResult, literaryResult] = await Promise.allSettled([
      scope === "literature" ? [] : route.source ? read("bibleEditionSearch", [expression, route.source]) :
        read(scope === "bible" ? "bibleSearch" : "search", [expression]),
      scope === "bible" ? [] : read("literatureSearch", [expression, author ?? null, work ?? null, edition ?? null])
    ]);
    const core = coreResult.status === "fulfilled" ? coreResult.value : [];
    const literary = literaryResult.status === "fulfilled" ? literaryResult.value : [];
    const unavailable = [];
    if (coreResult.status === "rejected") unavailable.push(scope === "bible" ? t.catalog : t.catalog + " · " + t.dictionary);
    if (literaryResult.status === "rejected") unavailable.push(t.literature);
    if (unavailable.length) body += `<p role="status">${esc(unavailable.join(" · "))} — ${esc(t.searchUnavailable)}</p>`;
    const result = (anchor, text, language) =>
      `<li>${anchor}<p lang="${esc(language ?? "und")}">${esc(text.slice(0,400))}</p></li>`;
    const coreItems = core.filter(hit => hit.kind !== "fathers").map(hit => {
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
    const list = items => '<ol class="hits">' + items.join("") + '</ol>';
    if (coreItems.length) body += scope === "all" ? section(t.catalog + " · " + t.dictionary, list(coreItems)) : list(coreItems);
    if (litItems.length) body += scope === "all" ? section(t.literature, list(litItems)) : list(litItems);
    if (!coreItems.length && !litItems.length && !unavailable.length) body += `<p role="status">${t.noHits}</p>`;
  }
  return {title:t.search, group:"search", crumbs:[link(to("home"), "Didaske")], body};
}
