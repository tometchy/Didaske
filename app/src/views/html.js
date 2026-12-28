import { basePath, localized, pathFor, publicOrigin } from "../routes.js";
import { catalog } from "../i18n/index.js";
import { composeSearch, maxSearchLength, routeSearchFilters, searchParts } from "../search-query.js";

export const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export function link(route, text, options = {}) {
  const { detail, fragment = "", label, lang, className, query = "" } = options;
  const href = pathFor(route) + query + (fragment ? "#" + encodeURIComponent(fragment) : "");
  return `<a href="${esc(href)}"${detail ? ' data-detail' : ''}${label ? ` aria-label="${esc(label)}"` : ''}${lang ? ` lang="${esc(lang)}"` : ''}${className ? ` class="${esc(className)}"` : ''}>${esc(text)}</a>`;
}
export const grid = (items, className = "") => `<ul class="grid ${className}">${items.map(i => `<li>${i}</li>`).join("")}</ul>`;
export const section = (title, body) => `<section><h2>${esc(title)}</h2>${body}</section>`;
export function searchMetadata(context, labels = {}) {
  return ` data-search-context="${esc(composeSearch(context))}" data-search-labels="${esc(JSON.stringify(labels))}"`;
}
export function editionSwitcher(label, selected, links, workKey, searchContext, searchLabels) {
  const caption = esc(label + " · " + selected);
  const work = workKey ? ` data-edition-work="${esc(workKey)}"` : "";
  const context = searchContext ? searchMetadata(searchContext, searchLabels) : "";
  return links.length
    ? `<details class="edition-switcher"${work}${context}><summary>${caption}</summary><div>${links.join("")}</div></details>`
    : `<p class="edition-line"${context}>${caption}</p>`;
}
// Render the search route's only primary form directly in its header. Other
// static reader pages keep their compact HTML and mount the same form at runtime.
export function searchFormMarkup(route, header = false) {
  const {locale} = route, t = catalog[locale];
  const query = route.kind === "search" ? composeSearch(routeSearchFilters(route), searchParts(route.q ?? "").text) : "";
  const icon = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3.5 3.5"/></svg>';
  return `<form action="${esc(pathFor({kind:"search", locale}))}" class="search${header ? " header-search" : ""}" role="search"><div class="search-input-row"><div class="search-controls"><input type="search" name="q" value="${esc(query)}" aria-label="${esc(t.search)}" placeholder="${esc(t.search)}" maxlength="${maxSearchLength}"><button type="submit" class="search-submit" aria-label="${esc(t.search)}" title="${esc(t.search)}">${header ? icon : esc(t.search)}</button></div></div></form>`;
}

export function chrome(route, model) {
  const { locale } = route, t = catalog[locale];
  const other = locale === "pl" ? "en" : "pl";
  const group = ["literature","dictionary","tags","knowledge"].includes(model.group) ? "knowledge" : model.group;
  const nav = [["catalog","bible"],["knowledge","library"],["personalNotes","notes"]];
  const items = nav.map(([kind,icon])=>`<a class="nav-icon ${group===kind ? "active" : ""}" href="${pathFor({kind,locale})}"${group===kind?' aria-current="page"':''}><i class="ui-icon ${icon}" aria-hidden="true"></i>${esc(t[kind])}</a>`).join("");
  return `<div id="reader"><a class="skip" href="#main-content">${esc(t.skip)}</a><header><nav class="compact-nav" aria-label="${esc(t.navigation)}"><a class="brand" href="${pathFor({kind:"home",locale})}">Didaske</a>${items}<a class="nav-action" data-open-search href="${pathFor({kind:"search",locale})}" aria-label="${esc(t.search)}"><i class="ui-icon search-icon" aria-hidden="true"></i></a><a class="nav-action" data-open-settings href="${pathFor({kind:"application",locale})}" aria-label="${esc(t.settings)}"><i class="ui-icon settings-icon" aria-hidden="true"></i></a></nav></header><main id="main-content" up-main tabindex="-1"><div class="page"><h1>${esc(model.title)}</h1><div data-body>${model.body}</div></div></main><footer><span>Didaske</span><div>${["application","help"].map(kind => link({kind,locale},t[kind])).join("")}</div></footer></div>`;

}
export function documentHtml(route, model, assets, study = "") {
  const canonical = new URL(pathFor(route),publicOrigin).href;
  return `<!doctype html><html lang="${route.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(model.title)} · Didaske</title><meta name="description" content="${esc(model.description ?? model.title)}"><link rel="canonical" href="${esc(canonical)}">${["pl","en","x-default"].map(tag => `<link rel="alternate" hreflang="${tag}" href="${esc(new URL(pathFor({...route,locale:tag === "x-default" ? "pl" : tag}),publicOrigin).href)}">`).join("")}${["search","literatureFilter"].includes(route.kind) ? '<meta name="robots" content="noindex,follow">' : ""}${assets.css.map(css => `<link rel="stylesheet" href="${esc(basePath+css)}">`).join("")}<script type="module" src="${esc(basePath+assets.file)}"></script></head><body><div id="app">${chrome(route,model)}</div>${study}</body></html>`;
}

export function detailNavigation(route) {
  const other = route.locale === "en" ? "pl" : "en";
  return `<nav><a href="${basePath+route.locale}/">Didaske</a><a hreflang="${other}" lang="${other}" href="${esc(pathFor({...route, locale:other}))}">${other === "pl" ? "Polski" : "English"}</a></nav>`;
}

// Dedicated public details share their content with the dialog. A compact document
// keeps the site small while its visible locale and library links also work offline.
export function standaloneHtml(route,model,assets,study = "") {
  const path=decodeURI(pathFor(route)), abs=new URL(pathFor(route),publicOrigin).origin+path;
  const title=esc(model.title);
  const html=`<!doctype html><html lang=${route.locale}><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${title} · Didaske</title><link rel=canonical href="${esc(abs)}"><link rel=stylesheet href="${basePath+assets.css[0]}"><script type=module src="${basePath+assets.file}"></script><div id=app><main class=page>${detailNavigation(route)}<h1>${title}</h1><div data-body>${model.body}</div></main></div>${study}`;
  // HTML permits unquoted attributes without whitespace or delimiters. Omit only
  // end tags with an unambiguous following element under the HTML parsing rules.
  return html.replace(/<[^>]+>/g,tag=>tag
    // Literal Unicode IRIs resolve to the same URL. Keep delimiters and
    // escaped ASCII intact, including percent signs in authored path segments.
    .replace(/href="\/[^"]*"/g, href => href.replace(/%[C-F][0-9A-F](?:%[89AB][0-9A-F])+/gi, bytes => decodeURIComponent(bytes)))
    .replace(/ ([\w:-]+)="([^\s"'`=<>]+)"/g," $1=$2"))
    .replace(/<\/dt>(?=<dd\b)|<\/dd>(?=<dt\b|<\/d(?:l|iv)>)/g, "")
    .replace(/<\/p>(?=<(?:p|dl|section|ul|ol|h[1-6])(?: |>|\/))/g,"");
}
