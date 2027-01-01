import { bookName, catalog } from "./i18n/index.js";
import { pathFor, localized } from "./routes.js";
import { maxSearchLength, searchParts, initialContextFilters, mergeSearchFilters, composeSearch, strongIdentifier, globalStrongQuery } from "./search-query.js";
import { searchFormMarkup, esc } from "./views/html.js";

const privateSearch=()=>import("./private-search.js");
import { popup } from "./content-navigation.js";

export function mountSearch(root, route, read, openPrimary) {
  const {locale}=route, t=catalog[locale];
  const header=root.querySelector("#reader > header");
  const trigger=header?.querySelector("[data-open-search]");
  if (!trigger || trigger.dataset.mounted) return;
  trigger.dataset.mounted="true";
  trigger.addEventListener("click",event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    const dialog=popup(t.search,trigger);
    dialog.classList.add("search-dialog");
    const content=dialog.querySelector(".dialog-content");
    content.innerHTML=searchFormMarkup(route,true)+'<div class="search-preview" aria-live="polite"></div><button class="all-search-results" type="submit">'+esc(t.allResults)+'</button>';
    const form=content.querySelector("form");
    const all=content.querySelector(".all-search-results");
    form.id="modal-search-form";all.setAttribute("form",form.id);
    // Keep pointer activation on a stable target when focus would otherwise
    // collapse the filter menu and recenter the modal before click dispatch.
    for (const button of [all,form.querySelector(".search-submit")])
      button?.addEventListener("pointerdown",event=>event.preventDefault());
    const observer=new MutationObserver(()=>{all.disabled=form.hasAttribute("data-search-pending");});
    observer.observe(form,{attributes:true,attributeFilter:["data-search-pending"]});
    const preview=content.querySelector(".search-preview");
    preview.addEventListener("pointerdown",event=>{if(event.target.closest("a,button.private-search-hit"))event.preventDefault();});
    const context=root.querySelector('[data-pane="main"] main') ?? root.querySelector("#reader > main") ?? root;
    let version=0,timer,working=false,queued=null,privateIndex=null,privateVersion=0,allPrivate=false,privateKind=null,stopGlobalPrivate=null;
    const invalidatePrivate=()=>{privateVersion++;privateIndex=null;if(form.dataset.privateSearch==="true"){version++;preview.replaceChildren();}};
    window.addEventListener("didaske-github-session",invalidatePrivate);
    const sessionChannel=typeof BroadcastChannel==="function"?new BroadcastChannel("didaske-github-session"):null;
    sessionChannel?.addEventListener("message",invalidatePrivate);
    async function showGlobalPrivate(task,container){
      const module=await privateSearch();
      if(task.version!==version || !dialog.open || !container.isConnected)return;
      stopGlobalPrivate=module.mountStrongPrivateResults(container,searchParts(task.query).text,locale,(kind,hit)=>{
        const pane=root.querySelector('[data-pane="main"] .reading-pane-body');
        if(!pane)return;
        if(kind==="books")module.requestPrivateBook(hit,pane);else module.requestPrivateNote(hit,pane);
        dialog.close();
        void openPrimary(pathFor({kind:kind==="books"?"literature":"personalNotes",locale}));
      },{preview:true,isCurrent:()=>task.version===version && dialog.open});
    }
    async function showPrivate(task){
      const privateRequest=privateVersion;
      const {privateNotesIndex,privateBooksIndex,searchPrivateIndex,requestPrivateNote,requestPrivateBook,privateIndexCurrent}=await privateSearch();
      const kind=searchParts(task.query).filters.in;
      if(privateKind!==kind){privateKind=kind;privateIndex=null;}
      const index=privateIndex ?? (kind==="books"?await privateBooksIndex():await privateNotesIndex(()=>dialog.open && privateVersion===privateRequest));
      if(!index || !await privateIndexCurrent(index,kind) || !dialog.open || privateVersion!==privateRequest)return;
      privateIndex=index;
      if(task.version!==version)return;
      const result=searchPrivateIndex(privateIndex,searchParts(task.query).text,locale,allPrivate?Number.MAX_SAFE_INTEGER:8);
      preview.replaceChildren();
      const status=document.createElement("p");status.setAttribute("role","status");
      status.textContent=(result.total ? t.searchTotal+": "+result.total : t.noHits)+(result.partial?" · "+t.privateSearchPartial:"");
      preview.append(status);
      for(const hit of result.notes){
        const button=document.createElement("button");button.type="button";button.className="private-search-hit";
        const title=document.createElement("strong"),snippet=document.createElement("span");
        title.textContent=hit.title;snippet.textContent=hit.preview;button.append(title,snippet);
        button.onclick=async()=>{
          if(!dialog.open || task.version!==version || privateVersion!==privateRequest || !await privateIndexCurrent(index,kind)) {
            invalidatePrivate();return;
          }
          if(!dialog.open || task.version!==version || privateVersion!==privateRequest)return;
          const pane=root.querySelector('[data-pane="main"] .reading-pane-body');
          if(!pane)return;
          if(kind==="books")requestPrivateBook(hit,pane);else requestPrivateNote(hit,pane);
          dialog.close();
          await openPrimary(pathFor({kind:kind==="books"?"literature":"personalNotes",locale}));
        };
        preview.append(button);
      }
    }
    const run=async()=>{
      if(working||!queued||!dialog.open)return;
      const task=queued;queued=null;working=true;
      let publicPreview=preview;
      try{
        if(["notes","books"].includes(searchParts(task.query).filters.in)){await showPrivate(task);return;}
        if(globalStrongQuery(task.query) && task.version===version && dialog.open){
          publicPreview=document.createElement("div");
          const local=document.createElement("div");local.className="strong-private-preview";
          publicPreview.textContent=t.searchSearching;
          preview.replaceChildren(local,publicPreview);
          void showGlobalPrivate(task,local).catch(()=>{
            if(task.version===version && dialog.open)local.textContent=t.searchUnavailable;
          });
        }
        const {searchView}=await import("./views/search.js");
        const result=await searchView({locale,kind:"search",q:task.query},read,{preview:true});
        if(task.version===version && dialog.open)publicPreview.innerHTML=result.body;
      }catch{if(task.version===version && dialog.open)publicPreview.textContent=t.searchUnavailable;}
      finally {working=false;if(queued)void run();}
    };
    const update=query=>{
      const current=++version;
      form.dataset.privateSearch=String(["notes","books"].includes(searchParts(query).filters.in));
      allPrivate=false;
      clearTimeout(timer);queued=null;stopGlobalPrivate?.();stopGlobalPrivate=null;preview.replaceChildren();
      if(form.hasAttribute("data-search-pending") || !searchParts(query).text.trim())return;
      preview.textContent=t.searchSearching;
      timer=setTimeout(()=>{queued={query,version:current};void run();},180);
    };
    const cleanup=enhanceSearch(form,t,locale,read,route,context,update);
    form.addEventListener("submit",()=>{
      const query=String(new FormData(form).get("q")??"");
      if(["notes","books"].includes(searchParts(query).filters.in)){
        form.dataset.privateSearch="true";
        if(!searchParts(query).text.trim())return;
        version++;clearTimeout(timer);allPrivate=true;queued={query,version};void run();return;
      }
      all.disabled=form.hasAttribute("data-search-pending");
      version++;queued=null;clearTimeout(timer);
      if(all.disabled)preview.textContent=t.searchSearching;
    });
    const close=()=>{version++;queued=null;clearTimeout(timer);stopGlobalPrivate?.();observer.disconnect();cleanup();sessionChannel?.close();window.removeEventListener("didaske-github-session",invalidatePrivate);privateVersion++;privateIndex=null;};
    dialog.addEventListener("close",close,{once:true});
    const viewport=window.visualViewport;
    const resize=()=>{
      if(!viewport)return;
      dialog.style.setProperty("--search-height",Math.floor(viewport.height)+"px");
      dialog.style.setProperty("--search-center",Math.round(viewport.offsetTop+viewport.height/2)+"px");
    };
    viewport?.addEventListener("resize",resize);
    viewport?.addEventListener("scroll",resize);
    resize();
    dialog.addEventListener("close",()=>{
      viewport?.removeEventListener("resize",resize);
      viewport?.removeEventListener("scroll",resize);
    },{once:true});
    form.elements.q.focus();
  });
  const settings=header.querySelector("[data-open-settings]");
  settings.addEventListener("click",event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    const dialog=popup(t.settings,settings);
    const other=locale==="pl"?"en":"pl";
    dialog.querySelector(".dialog-content").innerHTML=
      '<div class="location-options"><a data-language href="'+esc(localized(route,other))+'" hreflang="'+other+'">'+esc(t.language)+' · '+(other==="pl"?"Polski":"English")+'</a>'+
      ["help","application"].map(kind=>'<a href="'+esc(pathFor({kind,locale}))+'">'+esc(t[kind])+'</a>').join("")+'</div>';
  });
}

function enhanceSearch(form, t, locale, read, route, contextRoot, onQuery) {
  const input = form.elements.q;
  // The static input can already be focused and edited before startup mounts it.
  const wasFocused = document.activeElement === input;
  const typedBeforeMount = input.value !== input.defaultValue;
  const row = input.closest(".search-input-row") ?? input.parentElement;
  // Older cached static markup may not contain the new control wrapper yet.
  const submit = row.querySelector('button:not([type]),button[type="submit"]');
  if (submit) { submit.type = "submit"; submit.classList.add("search-submit"); }
  row.classList.add("search-input-row");
  if (!input.closest(".search-controls") && submit) {
    const controls = document.createElement("div");
    controls.className = "search-controls";
    row.insertBefore(controls,input);
    controls.append(input,submit);
  }
  const metadata = contextRoot.querySelector("[data-search-context]");
  const displayed = searchParts(metadata?.dataset.searchContext ?? "").filters;
  let filters = initialContextFilters(route, displayed);
  let privateAvailable=false,booksAvailable=false;
  void privateSearch().then(module=>Promise.all([module.hasPrivateNotes(),module.hasPrivateBooks()])).then(([notes,books])=>{
    privateAvailable=notes;booksAvailable=books;if((notes||books) && form.isConnected && document.activeElement===input)show();
  }).catch(()=>{});
  let inheritedLanguage = Boolean(displayed.lang && route.kind !== "search");
  let implicitContext = route.kind !== "search";
  function releaseImplicitContext() {
    filters={};inheritedLanguage=false;implicitContext=false;
  }
  function applyFilters(selection) {
    if (implicitContext && (selection.concordance==="only" || strongIdentifier(searchParts(input.value).text))) releaseImplicitContext();
    implicitContext=false;
    filters = mergeSearchFilters(filters, selection, inheritedLanguage);
    if (selection.lang || !filters.lang) inheritedLanguage = false;
  }
  if (!typedBeforeMount && route.kind === "search" && (route.q || !input.value)) input.value = searchParts(route.q ?? "").text;
  const chips = document.createElement("div");
  chips.className = "search-filter-chips";
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", t.searchScope);
  row.prepend(chips);
  const overflow = document.createElement("button");
  overflow.type = "button";
  overflow.className = "search-filter-overflow";
  overflow.hidden = true;
  overflow.addEventListener("mousedown", event => event.preventDefault());
  overflow.addEventListener("click", () => { input.focus(); if (!expanded) show(); });
  // The one-line field never expands vertically. While searching, move the
  // same filter controls into a dropdown above suggestions (not into a second
  // row of the navbar). The same DOM preserves focus, labels and query state.
  const popup = document.createElement("div");
  popup.className = "search-popover";
  popup.hidden = true;
  row.append(popup);
  let expanded = false;

  function fitChips() {
    const buttons = [...chips.querySelectorAll(".search-filter-chip")];
    overflow.hidden = true;
    for (const button of buttons) button.hidden = false;
    if (expanded || !buttons.length || !row.isConnected) return;
    const css = getComputedStyle(row);
    const gap = parseFloat(css.columnGap) || 0;
    const widths = buttons.map(button=>button.getBoundingClientRect().width);
    const total = widths.reduce((sum,width)=>sum+width,0) + gap*(widths.length-1);
    const minControls = parseFloat(getComputedStyle(input.closest(".search-controls")).minWidth) || 112;
    const budget = row.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - minControls - gap;
    if (total <= budget) return;
    overflow.hidden = false;
    let used = 0, visible = 0;
    for (const width of widths) {
      overflow.textContent = "… +" + (buttons.length-visible);
      const counterWidth = overflow.getBoundingClientRect().width;
      if (used + width + gap + counterWidth > budget) break;
      used += width + gap;
      visible++;
    }
    const hidden = buttons.length-visible;
    overflow.textContent = "… +" + hidden;
    // The accessible name must contain the visible label (WCAG label in name).
    overflow.setAttribute("aria-label",overflow.textContent+" — "+t.searchHiddenFilters);
    for (let i=visible;i<buttons.length;i++) buttons[i].hidden = true;
  }
  function expand(value) {
    if (expanded === value) return;
    expanded = value;
    if (value) {
      popup.hidden = false;
      popup.prepend(chips);
    } else {
      row.prepend(chips);
      popup.hidden = true;
    }
    row.classList.toggle("search-expanded",value);
    fitChips();
  }
  const filterObserver = new ResizeObserver(fitChips);
  filterObserver.observe(row);
  const names = {in:t.searchScope, translation:t.translation, book:t.searchBook, chapter:t.chapter, lang:t.language,
    author:t.searchAuthor, work:t.searchWork, edition:t.edition, concordance:t.searchConcordance};
  // Static pages already contain their reading context. Do not initialize the
  // SQLite worker (and download an entire corpus) just to render a filter.
  const labels = new Map();
  try {
    const rendered = JSON.parse((metadata ?? contextRoot.querySelector("[data-search-labels]"))?.dataset.searchLabels ?? "{}");
    for (const [key,label] of Object.entries(rendered)) {
      if (filters[key] && typeof label === "string" && label) labels.set(key + ":" + filters[key],label);
    }
  } catch { /* The stable qualifier identifier is always a safe fallback. */ }
  if (route.kind === "literaryAuthor" && filters.author) {
    const title = contextRoot.querySelector("h1")?.textContent;
    if (title) labels.set("author:" + filters.author,title);
  }
  function labelFor(key,value) {
    if (key === "in") return value === "bible" ? t.catalog : value === "literature" ? t.literature : value === "notes" ? t.personalNotes : value === "books" ? t.privateBooks : value;
    if (key === "lang") return t.languageNames[value] ?? value;
    if (key === "concordance" && value === "only") return t.searchConcordance;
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
      caption.textContent = label;
      chip.title = key + ":" + value;
      const cross = document.createElement("span");
      cross.setAttribute("aria-hidden", "true");
      cross.textContent = "×";
      chip.append(caption, cross);
      chip.addEventListener("mousedown", event => event.preventDefault());
      chip.addEventListener("click", event => {
        if (form.hasAttribute("data-search-pending")) return;
        implicitContext=false;
        delete filters[key];
        if (key === "book") delete filters.chapter;
        renderChips();
        input.focus();
        show();
      });
      chips.append(chip);
    }
    chips.append(overflow);
    chips.hidden = !Object.keys(filters).length;
    input.maxLength = Math.max(0, maxSearchLength - (chips.hidden ? 0 : composeSearch(filters).length + 1));
    fitChips();
  }
  renderChips();

  // Existing keyboard qualifiers remain supported. Convert only complete
  // prefixes (followed by whitespace), not half-typed qualifiers.
  function acceptTyped(completedOnly) {
    const typed = searchParts(input.value, completedOnly);
    if (!Object.keys(typed.filters).length) return false;
    applyFilters(typed.filters);
    input.value = typed.text;
    renderChips();
    void resolveLabels();
    return true;
  }
  input.addEventListener("input", event => {
    if (event.isComposing || form.hasAttribute("data-search-pending")) return;
    acceptTyped(true);
    show();
  });
  input.addEventListener("compositionend", () => { acceptTyped(true); show(); });
  row.addEventListener("click", event => {
    if (event.target === row || event.target === chips) { input.focus(); if (!expanded) show(); }
  });
  // This also covers programmatic form submission, native and SPA routing.
  form.addEventListener("formdata", event => {
    const typed = searchParts(input.value);
    event.formData.set("q", composeSearch(mergeSearchFilters(filters, typed.filters, inheritedLanguage), typed.text));
  });
  async function resolveLabels() {
    const context = {...filters};
    const set = (key,value,label) => { if (label) labels.set(key + ":" + value,label); };
    try {
      if (context.book && !labels.has("book:" + context.book)) {
        const [book] = await read("lookupBook", [context.book]);
        if (book) set("book", context.book, bookName(locale,book));
      }
      if (context.author) {
        if (!labels.has("author:" + context.author)) {
          const authors = await read("literatureAuthors");
          set("author", context.author, authors.find(item => item.author_id === context.author)?.["name_" + locale]);
        }
        if (context.work) {
          if (!labels.has("work:" + context.work)) {
            const works = await read("literatureWorks", [context.author]);
            set("work", context.work, works.find(item => item.work_id === context.work)?.["title_" + locale]);
          }
          if (context.edition && !labels.has("edition:" + context.edition)) {
            const editions = await read("literatureEditions", [context.author,context.work]);
            set("edition", context.edition, editions.find(item => item.edition_id === context.edition)?.name);
          }
        }
      }
    } catch { /* Stable identifiers remain visible when a catalog is unavailable. */ }
    if (!form.isConnected) return;
    // Do not replace a focused removal control or reintroduce a removed filter.
    for (const chip of chips.querySelectorAll(".search-filter-chip")) {
      const {filter:key,value} = chip.dataset;
      const label = labelFor(key,value);
      chip.firstElementChild.textContent = label;
      chip.setAttribute("aria-label", t.searchRemoveFilter + " " + names[key] + ": " + label);
    }
    fitChips();
  }
  // Static context labels do not depend on database warmup. Resolve missing
  // labels on the results route or after an explicit filter interaction.
  if (route.kind === "search" && route.q) void resolveLabels();
  const suggestions = document.createElement("div");
  suggestions.className = "search-suggestions";
  suggestions.hidden = true;
  popup.append(suggestions);
  // Keep the search interaction open while a mouse activates a suggestion on WebKit.
  suggestions.addEventListener("mousedown", event => {
    if (event.target.closest("button")) event.preventDefault();
  });

  let version = 0;
  function close() {
    version++;
    suggestions.hidden = true;
    expand(false);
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
  function choose(key, value, phrase = false, parents = {}) {
    const typed = searchParts(input.value);
    const partial = /^(translation|book|chapter|lang|in|author|work|edition|concordance):[^\s]*$/i.test(typed.text);
    applyFilters({...typed.filters, ...parents, [key]:value});
    renderChips();
    void resolveLabels();
    const text = partial ? "" : typed.text;
    const wrap = phrase && !text;
    replaceQuery(wrap ? '""' : text, wrap ? 1 : undefined);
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
    const typed = searchParts(input.value);
    // A standalone identifier is a cross-edition lookup, not a lookup
    // restricted to the chapter from which the reader opened the dialog.
    // Keep filters the user explicitly selected or restored from a search URL.
    if (implicitContext && strongIdentifier(typed.text) && !Object.keys(typed.filters).length) {
      releaseImplicitContext();renderChips();
    }
    onQuery?.(composeSearch(mergeSearchFilters(filters,typed.filters,inheritedLanguage),typed.text));
    if (form.hasAttribute("data-search-pending")) return;
    version++;
    expand(true);
    suggestions.replaceChildren();
    suggestions.classList.remove("search-option-list");
    suggestions.hidden = false;
    const partial = /^(translation|book|chapter|lang|in|author|work|edition|concordance):([^\s]*)$/i.exec(input.value);
    if (partial) { void options(partial[1].toLowerCase(), partial[2], false); return; }
    const choices = [
      button(t.searchConcordance, () => choose("concordance", "only"), "concordance:only"),
      button(t.translation, () => options("translation"), "translation:"),
      button(t.searchBook, () => options("book"), "book:"),
      ...(filters.book ? [button(t.chapter, () => options("chapter"), "chapter:")] : []),
      button(t.searchAuthor, () => options("author"), "author:"),
      button(t.searchWork, () => options("work"), "work:"),
      button(t.edition, () => options("edition"), "edition:"),
      button(t.catalog, () => choose("in", "bible"), "in:bible"),
      button(t.literature, () => choose("in", "literature"), "in:literature"),
      ...(privateAvailable ? [button(t.personalNotes,()=>choose("in","notes"),"in:notes")] : []),
      ...(booksAvailable ? [button(t.privateBooks,()=>choose("in","books"),"in:books")] : []),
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
  async function options(key, prefix = "", focusBack = true) {
    const request = ++version;
    const back = button(t.searchBack, () => {
      if (/^(translation|book|chapter|lang|in|author|work|edition|concordance):[^\s]*$/i.test(input.value)) input.value = "";
      show();
      suggestions.querySelector("button")?.focus();
    });
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = t.searchLoading;
    suggestions.classList.add("search-option-list");
    suggestions.replaceChildren(back, status);
    if (focusBack) back.focus();
    try {
      const context = {...filters};
      const source = context.translation;
      let rows;
      if (key === "translation") rows = (await read("translations")).map(item => ({value:item.source_id,label:item.name}));
      else if (key === "book") rows = (await (source ? read("books", [source]) : read("searchBooks"))).map(item => ({value:item.abbr,label:bookName(locale,item)}));
      else if (key === "chapter") rows = context.book ? (await read("searchChapters",[source ?? null,context.book])).map(item=>({value:String(item.chapter),label:t.chapter+" "+item.chapter})) : [];
      else if (key === "concordance") rows = [{value:"only",label:t.searchConcordance}];
      else if (key === "lang") rows = Object.entries(t.languageNames).map(([value,label]) => ({value,label}));
      else if (key === "in") rows = [{value:"bible",label:t.catalog},{value:"literature",label:t.literature},...(privateAvailable?[{value:"notes",label:t.personalNotes}]:[]),...(booksAvailable?[{value:"books",label:t.privateBooks}]:[])];
      else if (key === "author") rows = (await read("literatureAuthors")).map(item => ({value:item.author_id,label:item["name_" + locale]}));
      else {
        const authors = (await read("literatureAuthors")).filter(item => !context.author || item.author_id === context.author);
        const works = (await Promise.all(authors.map(async person => (await read("literatureWorks", [person.author_id]))
          .filter(item => key === "work" || !context.work || item.work_id === context.work)
          .map(item => ({author:person.author_id,work:item.work_id,label:person["name_" + locale] + " · " + item["title_" + locale]}))))).flat();
        if (key === "work") rows = works.map(item => ({value:item.work,label:item.label,author:item.author}));
        else rows = (await Promise.all(works.map(async item => (await read("literatureEditions", [item.author,item.work]))
          .map(edition => ({value:edition.edition_id,label:item.label + " · " + edition.name,author:item.author,work:item.work}))))).flat();
      }
      const fold = value => String(value).toLowerCase().normalize("NFD").replace(/\p{Mn}/gu,"").replaceAll("ł","l");
      rows = rows.filter(item => fold(item.value).includes(fold(prefix)) || fold(item.label).includes(fold(prefix)));
      if (request !== version || !suggestions.isConnected) return;
      if (!rows.length) {
        status.textContent = t.noHits;
        return;
      }
      status.replaceWith(...rows.map(item => {
        return button(item.label, () => {
          const parents = {};
          if (item.author) parents.author = item.author;
          if (item.work) parents.work = item.work;
          choose(key, item.value, false, parents);
        }, item.value);
      }));
    } catch {
      if (request === version) status.textContent = t.searchUnavailable;
    }
  }

  input.addEventListener("focus", show);
  input.addEventListener("click", () => { if (suggestions.hidden) show(); });
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      if (form.hasAttribute("data-search-pending")) { event.preventDefault(); return; }
      const typed = searchParts(input.value);
      if (Object.keys(typed.filters).length && !typed.text) {
        event.preventDefault();
        acceptTyped(false);
        show();
        return;
      }
    }
    if (event.key !== "ArrowDown") return;
    if (suggestions.hidden) show();
    event.preventDefault();
    suggestions.querySelector("button")?.focus();
  });
  form.addEventListener("keydown", event => {
    if (event.key !== "Escape" || suggestions.hidden || form.closest("dialog")) return;
    event.preventDefault();
    input.focus();
    close();
  });
  form.addEventListener("focusout", () => queueMicrotask(() => {
    if (!form.contains(document.activeElement)) close();
  }));
  form.addEventListener("submit", close);
  // A focus/input event that occurred before these listeners were registered
  // will not be replayed by the browser. Process that interaction now.
  if (wasFocused) {
    acceptTyped(true);
    if (document.activeElement !== input) input.focus();
    else show();
  }
  return ()=>{close();filterObserver.disconnect();};
}

