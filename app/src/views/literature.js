import { localized } from "../routes.js";
import { catalog } from "../i18n/index.js";
import { esc, grid, link, section } from "./html.js";
import { pdfView } from "./pdf.js";

const classifications = ["christian", "non-christian"];
const localTitle = (row, locale) => row["title_" + locale] || row.title_en || row.work_id;
export const editionLanguage = (language, t) => t.languageNames[language] ?? language;
export function isLiteratureRoute(kind) {
  return ["literature", "literatureFilter", "literaryAuthor", "literaryWork", "literaryEdition", "literaryDivision", "literaryNote"].includes(kind);
}

function credit(edition, t) {
  const links = [[edition.source_url, t.sourceEdition], [edition.license_url, t.license]]
    .filter(([url]) => /^https?:\/\//i.test(url))
    .map(([url, label]) => `<a href="${esc(url)}">${esc(label)}</a>`);
  return `<aside id="credits" class="credit">${[esc(edition.attribution), ...links].filter(Boolean).join(" · ")}</aside>`;
}

export async function literatureView(route, read) {
  const {kind, locale, author, work, edition, division} = route, t = catalog[locale];
  const a = (kind, title, params = {}, options = {}) => link({...route, ...params, kind}, title, options);
  const crumbs = [a("home", "Didaske")];
  const model = (title, body) => ({title, body, crumbs, group:"literature"});
  const missing = () => ({...model(t.unavailable, a("literature", t.literature)), missing:true});
  if (kind !== "literature") crumbs.push(a("literature", t.literature));

  const authors = await read("literatureAuthors");
  const search = (label) => {
    const href = localized({kind:"search", locale, scope:"literature", author, work, edition}, locale);
    return `<p><a href="${esc(href)}">${esc(t.search)} · ${esc(label)}</a></p>`;
  };
  if (kind === "literature" || kind === "literatureFilter") {
    const active = route.classification ?? "all";
    if (active !== "all" && !classifications.includes(active)) return missing();
    const filters = ["all", ...classifications].map(id => {
      const label = id === "all" ? t.allAuthors : t[id];
      if (id === active) return `<span aria-current="page">${esc(label)}</span>`;
      return id === "all" ? a("literature", label) : a("literatureFilter", label, {classification:id});
    }).join("");
    const list = authors.filter(row => active === "all" || row.classification === active)
      .map(row => a("literaryAuthor", row["name_" + locale], {author:row.author_id}));
    return model(t.literature, section(t.authors,
      `<nav class="catalog-filters" aria-label="${esc(t.authors)}">${filters}</nav>` + grid(list)) +
      search(t.literature) + (kind === "literature" ? pdfView(locale) : ""));
  }

  const person = authors.find(row => row.author_id === author);
  if (!person) return missing();
  const name = person["name_" + locale];
  const works = await read("literatureWorks", [author]);
  if (kind === "literaryAuthor") {
    const description = person["description_" + locale];
    const items = works.map(row => row.legacy_work_id
      ? a("work", localTitle(row, locale), {work:row.legacy_work_id})
      : a("literaryWork", localTitle(row, locale), {work:row.work_id}));
    return model(name, (description ? `<p>${esc(description)}</p>` : "") +
      section(t.workList, grid(items)) + search(name));
  }

  crumbs.push(a("literaryAuthor", name));
  const selectedWork = works.find(row => row.work_id === work);
  if (!selectedWork) return missing();
  const title = localTitle(selectedWork, locale);
  const editions = await read("literatureEditions", [author, work]);
  const editionLabel = (row) => {
    const name = editionLanguage(row.language, t);
    return editions.some(other => other !== row && other.language === row.language)
      ? name + " · " + row.edition_id : name;
  };
  if (kind === "literaryWork") {
    return model(title, section(t.editionList, grid(editions.map(row =>
      a("literaryEdition", editionLabel(row), {edition:row.edition_id})))) + search(title));
  }

  crumbs.push(a("literaryWork", title));
  const selected = editions.find(row => row.edition_id === edition);
  if (!selected) return missing();
  const label = editionLabel(selected);
  const divisions = await read("literatureDivisions", [author, work, edition]);
  if (kind === "literaryEdition") {
    return model(title + " · " + label, section(t.divisions, grid(divisions.map(row =>
      a("literaryDivision", row.label, {division:row.division_id})), "numbers")) +
      search(title + " · " + label) + credit(selected, t));
  }

  crumbs.push(a("literaryEdition", label));
  const index = divisions.findIndex(row => row.division_id === division);
  if (index < 0) return missing();
  const passages = await read("literaturePassages", [author, work, edition, division]);
  const divisionLabel = divisions[index].label;
  const heading = title + " · " + divisionLabel;
  if (kind === "literaryNote") {
    const row = passages.find(p => p.section_id === route.section);
    const note = row && JSON.parse(row.segments).filter(part => Object.hasOwn(part, "note"))[route.ordinal - 1];
    if (!note) return missing();
    crumbs.push(a("literaryDivision", divisionLabel));
    const license = selected.license_url === "https://creativecommons.org/licenses/by-sa/4.0/" ? "CC BY-SA 4.0" : t.license;
    const rights = /^https?:\/\//i.test(selected.license_url)
      ? ` · <a href="${esc(selected.license_url)}">${license}</a>` : "";
    const attribution = `<aside class="credit">${esc(name)}${rights} · ${a("literaryEdition", t.editionCredit, {}, {fragment:"credits"})}</aside>`;
    return model(heading + " · " + t.note + " " + route.ordinal,
      `<p>${esc(label)} · ${esc(row.reference)}</p><blockquote lang="${esc(selected.language)}">${esc(note.note)}</blockquote>` +
      a("literaryDivision", "← " + t.back, {}, {fragment:"s-" + row.section_id}) + attribution);
  }

  const paragraphs = passages.map(row => {
    let ordinal = 0;
    const text = JSON.parse(row.segments).map(part => {
      if (!Object.hasOwn(part, "note")) return esc(part.text);
      ordinal += 1;
      return "<sup>" + a("literaryNote", part.label || ordinal, {section:row.section_id, ordinal},
        {detail:true, label:t.note + " " + ordinal + " · " + row.reference}) + "</sup>";
    }).join("");
    return `<p class="verse" id="s-${esc(row.section_id)}"><small>${esc(row.reference)}</small><span lang="${esc(selected.language)}">${text}</span></p>`;
  }).join("");
  const adjacent = [[divisions[index - 1], "← " + t.previous], [divisions[index + 1], t.next + " →"]]
    .filter(([row]) => row).map(([row, text]) => a("literaryDivision", text, {division:row.division_id}));
  return model(heading, `<p class="edition-line">${esc(label)}</p><div class="literary-passages">${paragraphs}</div>` +
    `<div class="pager">${adjacent.join("")}</div>` + credit(selected, t));
}
