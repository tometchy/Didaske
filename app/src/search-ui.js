import { bookName, catalog } from "./i18n/index.js";
import { pathFor } from "./routes.js";
import { maxSearchLength, searchParts } from "./search-query.js";
import { esc } from "./views/html.js";

let headerObserver;

export function mountSearch(root, route, read) {
  const {locale} = route, t = catalog[locale];
  const header = root.querySelector("#reader > header"), top = header?.querySelector(".top");
  if (top && !top.querySelector(".header-search")) {
    const path = pathFor({kind:"search", locale});
    const form = document.createElement("form");
    form.className = "search header-search";
    form.action = path;
    form.setAttribute("role", "search");
    form.innerHTML = `<div><input type="search" name="q" aria-label="${esc(t.searchLibrary)}"
      placeholder="${esc(t.searchLibrary)}" maxlength="${maxSearchLength}"><button aria-label="${esc(t.search)}">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3.5 3.5"/></svg></button></div>`;
    top.querySelector(".tools").before(form);
    header.querySelector(`nav a[href="${path}"]`)?.remove();
    headerObserver?.disconnect();
    const measure = () => document.documentElement.style.setProperty("--reader-header-height", header.offsetHeight + "px");
    measure();
    headerObserver = new ResizeObserver(measure);
    headerObserver.observe(header);
  }
  for (const form of root.querySelectorAll("form.search")) {
    if (!form.querySelector(".search-suggestions")) enhanceSearch(form, t, locale, read);
  }
}

function enhanceSearch(form, t, locale, read) {
  const input = form.elements.q;
  const row = input.parentElement;
  row.classList.add("search-input-row");
  const suggestions = document.createElement("div");
  suggestions.className = "search-suggestions";
  suggestions.hidden = true;
  row.append(suggestions);
  // Keep the search interaction open while a mouse activates a suggestion on WebKit.
  suggestions.addEventListener("mousedown", event => {
    if (event.target.closest("button")) event.preventDefault();
  });

  let version = 0;
  function close() {
    version++;
    suggestions.hidden = true;
  }
  function button(label, action, value) {
    const element = document.createElement("button");
    element.type = "button";
    element.append(label);
    if (value) {
      const code = document.createElement("code");
      code.textContent = value;
      element.append(code);
    }
    element.addEventListener("click", action);
    return element;
  }
  function choose(key, value, phrase = false) {
    const {filters, text} = searchParts(input.value);
    filters[key] = value;
    if (key === "in" && value === "literature") {
      delete filters.book;
      delete filters.translation;
    }
    if (key === "book" || key === "translation") delete filters.in;
    const prefix = Object.entries(filters).map(([field, option]) => field + ":" + option).join(" ") + " ";
    const wrap = phrase && !text;
    replaceQuery(prefix + (wrap ? '""' : text), wrap ? prefix.length + 1 : undefined);
  }
  function replaceQuery(value, cursor = value.length) {
    input.value = value;
    input.focus();
    input.setSelectionRange(cursor, cursor);
    show();
  }
  function insertOperator(operator) {
    const before = input.value.trimEnd();
    replaceQuery(before ? before + " " + operator + " " : "");
  }
  function show() {
    version++;
    suggestions.replaceChildren();
    suggestions.hidden = false;
    const choices = [
      button(t.translation, () => options("translation"), "translation:"),
      button(t.searchBook, () => options("book"), "book:"),
      button(t.catalog, () => choose("in", "bible"), "in:bible"),
      button(t.literature, () => choose("in", "literature"), "in:literature"),
      button(t.searchGreekWord, () => choose("lang", "grc"), "lang:grc"),
      button(t.searchPolishPhrase, () => choose("lang", "pl", true), "lang:pl"),
      button(t.searchEnglishPhrase, () => choose("lang", "en", true), "lang:en")
    ];
    const note = document.createElement("small");
    note.textContent = t.searchOperators;
    const operators = document.createElement("div");
    operators.className = "search-operators";
    operators.append(...["AND", "OR", "NOT"].map(operator => button(operator, () => insertOperator(operator))));
    suggestions.append(...choices, operators, note);
  }
  async function options(key) {
    const request = ++version;
    const back = button(t.searchBack, () => {
      show();
      suggestions.querySelector("button")?.focus();
    });
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = t.searchLoading;
    suggestions.replaceChildren(back, status);
    back.focus();
    try {
      const {filters} = searchParts(input.value);
      const source = filters.translation ?? form.elements.source?.value;
      const rows = await (key === "translation" ? read("translations") : source ? read("books", [source]) : read("searchBooks"));
      if (request !== version || !suggestions.isConnected) return;
      if (!rows.length) {
        status.textContent = t.noHits;
        return;
      }
      status.replaceWith(...rows.map(item => {
        const value = key === "translation" ? item.source_id : item.abbr;
        const label = key === "translation" ? item.name : bookName(locale, item);
        return button(label, () => choose(key, value), value);
      }));
    } catch {
      if (request === version) status.textContent = t.searchUnavailable;
    }
  }

  input.addEventListener("focus", show);
  input.addEventListener("click", () => { if (suggestions.hidden) show(); });
  input.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown") return;
    if (suggestions.hidden) show();
    event.preventDefault();
    suggestions.querySelector("button")?.focus();
  });
  form.addEventListener("keydown", event => {
    if (event.key !== "Escape" || suggestions.hidden) return;
    event.preventDefault();
    input.focus();
    close();
  });
  form.addEventListener("focusout", () => queueMicrotask(() => {
    if (!form.contains(document.activeElement)) close();
  }));
  form.addEventListener("submit", close);
}
