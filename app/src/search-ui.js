import { bookName, catalog } from "./i18n/index.js";
import { pathFor } from "./routes.js";
import { maxSearchLength, searchParts, initialContextFilters, mergeSearchFilters, composeSearch } from "./search-query.js";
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
    if (!form.querySelector(".search-suggestions")) enhanceSearch(form, t, locale, read, route, root.querySelector("#reader > main") ?? root);
  }
}

function enhanceSearch(form, t, locale, read, route, contextRoot) {
  const input = form.elements.q;
  const row = input.parentElement;
  row.classList.add("search-input-row");
  const displayed = searchParts(contextRoot.querySelector("[data-search-context]")?.dataset.searchContext ?? "").filters;
  let filters = initialContextFilters(route, displayed);
  if (route.kind === "search") input.value = searchParts(route.q ?? "").text;
  const chips = document.createElement("div");
  chips.className = "search-filter-chips";
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", t.searchScope);
  row.before(chips);
  const names = {in:t.searchScope, translation:t.translation, book:t.searchBook, lang:t.language,
    author:t.searchAuthor, work:t.searchWork, edition:t.edition};
  const labels = new Map();
  function labelFor(key,value) {
    if (key === "in") return value === "bible" ? t.catalog : value === "literature" ? t.literature : value;
    if (key === "lang") return t.languageNames[value] ?? value;
    return labels.get(key + ":" + value) ?? value;
  }
  function renderChips() {
    chips.replaceChildren();
    for (const [key,value] of Object.entries(filters)) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "search-filter-chip";
      chip.dataset.filter = key;
      chip.dataset.value = value;
      const label = labelFor(key,value);
      chip.setAttribute("aria-label", t.searchRemoveFilter + " " + names[key] + ": " + label);
      const caption = document.createElement("span");
      caption.textContent = key === "in" ? label : names[key] + ": " + label;
      const cross = document.createElement("span");
      cross.setAttribute("aria-hidden", "true");
      cross.textContent = "×";
      chip.append(caption, cross);
      chip.addEventListener("click", event => {
        if (form.hasAttribute("data-search-pending")) return;
        delete filters[key];
        renderChips();
        if (event.detail === 0) (chips.querySelector("button") ?? input).focus();
      });
      chips.append(chip);
    }
    chips.hidden = !Object.keys(filters).length;
    input.maxLength = Math.max(0, maxSearchLength - (chips.hidden ? 0 : composeSearch(filters).length + 1));
  }
  renderChips();

  // Existing keyboard qualifiers remain supported. Convert only complete
  // prefixes (followed by whitespace), not half-typed qualifiers.
  input.addEventListener("input", () => {
    const typed = searchParts(input.value, true);
    if (!Object.keys(typed.filters).length) return;
    filters = mergeSearchFilters(filters, typed.filters);
    input.value = typed.text;
    renderChips();
    void resolveLabels();
  });
  // This also covers programmatic form submission, native and SPA routing.
  form.addEventListener("formdata", event => {
    const typed = searchParts(input.value);
    event.formData.set("q", composeSearch(mergeSearchFilters(filters, typed.filters), typed.text));
  });
  async function resolveLabels() {
    const context = {...filters};
    const set = (key,value,label) => { if (label) labels.set(key + ":" + value,label); };
    try {
      if (context.book) {
        const [book] = await read("lookupBook", [context.book]);
        if (book) set("book", context.book, bookName(locale,book));
      }
      if (context.author) {
        const authors = await read("literatureAuthors");
        set("author", context.author, authors.find(item => item.author_id === context.author)?.["name_" + locale]);
        if (context.work) {
          const works = await read("literatureWorks", [context.author]);
          set("work", context.work, works.find(item => item.work_id === context.work)?.["title_" + locale]);
          if (context.edition) {
            const editions = await read("literatureEditions", [context.author,context.work]);
            set("edition", context.edition, editions.find(item => item.edition_id === context.edition)?.name);
          }
        }
      }
    } catch { /* Stable identifiers remain visible when a catalog is unavailable. */ }
    if (!form.isConnected) return;
    // Do not replace a focused removal control or reintroduce a removed filter.
    for (const chip of chips.querySelectorAll("button")) {
      const {filter:key,value} = chip.dataset;
      const label = labelFor(key,value);
      chip.firstElementChild.textContent = key === "in" ? label : names[key] + ": " + label;
      chip.setAttribute("aria-label", t.searchRemoveFilter + " " + names[key] + ": " + label);
    }
  }
  void resolveLabels();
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
    const typed = searchParts(input.value);
    filters = mergeSearchFilters(mergeSearchFilters(filters, typed.filters), {[key]:value});
    renderChips();
    void resolveLabels();
    const wrap = phrase && !typed.text;
    replaceQuery(wrap ? '""' : typed.text, wrap ? 1 : undefined);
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
      const source = mergeSearchFilters(filters, searchParts(input.value).filters).translation;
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
