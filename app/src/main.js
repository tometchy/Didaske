import "unpoly/unpoly.es6.min.js";
import "./styles/reader.css";
import { isNative, readPublic as nativeRead } from "./tauri-db.js";
import { readPublic as webRead, scheduleSearchWarmup } from "./browser-db.js";
import { getPreference, setPreference } from "./outbox.js";
import { documentPath, studyId, editionPreferenceKey, localized, parseRoute, pathFor, publicOrigin } from "./routes.js";
import { annotationDisplay, greekChapter, patristicReadings } from "./greek.js";
import { catalog } from "./i18n/index.js";
import { chrome, esc } from "./views/html.js";
import { readWordStudy } from "./word-study.js";
import { mountSearch, mountResultsSearch } from "./search-ui.js";
import { searchParts } from "./search-query.js";
import { beginSearchActivity } from "./search-activity.js";
import { beginContinuousActivity, observeChapterBounds, setAnnotationPlaceholders, clearAnnotations, renderAnnotations } from "./reader-loading.js";
import { mountDownloads } from "./downloads.js";
import { createReadingPanes } from "./reading-panes.js";

const app = document.getElementById("app");
const native = isNative();
const nativeUpdates = native ? import("./desktop-updater.js") : null;
let state = history.state?.didaske ?? {};
history.scrollRestoration = "manual";
let page = null, generation = 0, pendingDetail = null;
let pendingNavigation = 0, pendingChromeAction = null;
const cache = new Map();
const layers = {};

const read = native ? nativeRead : webRead;
const workspace = createReadingPanes(app, {
  load, read, onError:errorBox,
  native,
  onChaptersLoaded:()=>applyLayers(),
  mountPage(root,route,active) {
    const main=root.querySelector("main");
    if (native) tagTools(main,route,true);
    if (route.kind==="personalNotes" || (native && route.kind==="application")) {
      void import("./notes-ui.js").then(notes=>{
        if (main?.isConnected) notes.mountNotes(main,route.locale,{native,application:route.kind==="application"});
      }).catch(errorBox);
    }
    const privateStrong=main?.querySelector("[data-strong-private-results]");
    if(privateStrong) void import("./private-search.js").then(module=>{
      if(!privateStrong.isConnected)return;
      module.mountStrongPrivateResults(privateStrong,searchParts(route.q).text,route.locale,(kind,hit)=>{
        if(kind==="books")module.requestPrivateBook(hit,root);else module.requestPrivateNote(hit,root);
        void openSearchResult(pathFor({kind:kind==="books"?"literature":"personalNotes",locale:route.locale}));
      });
    }).catch(errorBox);
    if (route.kind==="literature")void import("./private-library.js").then(module=>module.mountPrivateLibrary(main,route.locale)).catch(()=>{});
    if (!native && route.kind==="application") void mountDownloads(root,route.locale);
    if (native) void nativeUpdates.then(updater=>updater.mountDesktopUpdater(route.locale,route.kind==="application" && main?.isConnected ? main : null)).catch(errorBox);
    const cleanupSearch=route.kind==="search" ? mountResultsSearch(root,route,read,openSearchResult) : undefined;
    // Active pages are annotated after navigation/initial scroll restoration.
    if (!active) applyLayers();
    return cleanupSearch;
  },
  onActivate(entry,{replace=false}={}) {
    if (!entry.url) return;
    if (!replace) generation++;
    page=parseRoute(entry.url);
    if (replace) workspace.visit(entry.url,"replace");
    state={tab:entry.id,historyIndex:workspace.historyIndex(),scroll:workspace.position(),anchor:workspace.anchor()};
    record(replace ? "replaceState" : "pushState",entry.url);
    if (!replace) {
      document.title=(entry.title ?? "Didaske")+" · Didaske";
      const reader=app.querySelector("#reader");
      const activeGroup=({home:"catalog",translation:"catalog",book:"catalog",chapter:"catalog",verse:"catalog",note:"catalog",word:"catalog",tag:"tags",entry:"dictionary",family:"dictionary",dictionaryLetter:"dictionary",fathers:"literature",author:"literature",work:"literature",passage:"literature",literatureFilter:"literature",literaryNote:"literature",literaryAuthor:"literature",literaryWork:"literature",literaryDivision:"literature",literaryEdition:"literature"})[page.kind] ?? page.kind;
      const doc=new DOMParser().parseFromString(chrome(page,{title:entry.title ?? "Didaske",group:activeGroup,body:""}),"text/html");
      const header=doc.querySelector("#reader > header");
      reader?.querySelector(":scope > header")?.replaceWith(header);
      document.documentElement.lang=page.locale;
      const canonical=document.querySelector('link[rel="canonical"]');
      if(canonical) canonical.href=new URL(documentPath(page),publicOrigin).href;
      for(const lang of ["pl","en","x-default"]) {
        const alternate=document.querySelector('link[hreflang="'+lang+'"]');
        if(alternate)alternate.href=new URL(documentPath({...page,locale:lang==="x-default"?"pl":lang}),publicOrigin).href;
      }
      mountSearch(app,page,read,openSearchResult);
    }
  },
  mountDetail(root, route) {
    tagTools(root,route,false);
    applyLayers();
  },
  openPrimary: (url,options) => navigate(url,options?.replace ? "replace" : "push",options).catch(errorBox)
});
function record(method="replaceState", url=location.href) {
  history[method]({ ...history.state, didaske:state },"",url);
}
function errorBox(error) {
  const t = catalog[page?.locale ?? "pl"];
  document.querySelector("#reading-error")?.remove();
  const node = document.createElement("div");
  node.id="reading-error"; node.setAttribute("role","alert");
  node.innerHTML = `${esc(t.dataError)} <button type="button" data-retry>${esc(t.retry)}</button>`;
  app.prepend(node);
  console.error("Didaske reader",error?.message);
}
function saveScroll() {
  if (!page) return;
  state = {tab:workspace.current().id,historyIndex:workspace.historyIndex(),scroll:workspace.position(),anchor:workspace.anchor()};
  workspace.save();
  record();
}
function staticModel(doc,route) {
  const id = studyId(route);
  const reader = id ? null : doc.querySelector("#reader");
  const main = id ? doc.getElementById(id) : reader?.querySelector("main") ?? doc.querySelector("#app > main");
  if (route.kind==="word" && main?.tagName==="TR") {
    const model={...readWordStudy(doc,main),group:"catalog",crumbs:[],description:doc.querySelector('meta[name="description"]')?.content};
    return {...model,html:chrome(route,model)};
  }
  const body = main?.querySelector("[data-body]");
  if (!body) return null;
  const group = {entry:"dictionary", family:"dictionary", literaryNote:"literature"}[route.kind] ?? "catalog";
  const model={title:main.querySelector("h1").textContent, body:body.innerHTML,description:doc.querySelector('meta[name="description"]')?.content,group};
  model.crumbs=[...main.querySelectorAll(".crumbs a")].map(anchor=>anchor.outerHTML);
  return {...model,html:reader?.outerHTML ?? chrome(route,model)};
}
async function load(route,continuous=false,onBounds=()=>{}) {
  if (continuous && route.kind === "chapter") {
    // Render the explicitly requested chapter first. Surroundings are read
    // only after that chapter is mounted in its own reading pane.
    const first = await load(route,false);
    return {...first, surroundings: first.missing ? undefined : async bounds=>{
      const {view} = await import("./views/reader.js");
      return view(route,observeChapterBounds(read,route,bounds),layers,true);
    }};
  }
  const url = localized(route,route.locale);
  if (cache.has(url) && route.kind!=="search" && !(route.kind==="chapter" && route.source==="TR")) return cache.get(url);
  let data;
  if (!native && !route.q && !(route.kind === "search" && route.scope !== "all")) {
    try {
      const response = await fetch(url);
      if (response.ok && response.headers.get("content-type")?.includes("text/html")) {
        const doc = new DOMParser().parseFromString(await response.text(),"text/html");
        if (doc.querySelector('link[rel="canonical"]')?.href===new URL(documentPath(route),publicOrigin).href) data=staticModel(doc,route);
      }
    } catch { /* Use the local SQLite snapshot when a page cannot be fetched. */ }
  }
  if (!data) {
    const {view} = await import("./views/reader.js");
    const vm = await view(route,read,layers);
    data = {html:chrome(route,vm),...vm};
  }
  if (cache.size >= 18) cache.delete(cache.keys().next().value);
  cache.set(url,data);
  return data;
}

function editionChoice(anchor, route) {
  const picker = anchor.closest(".edition-switcher");
  if (!picker) return;
  const index = {book:"translation", chapter:"translation", passage:"work", literaryDivision:"literaryEdition"};
  return {
    key: picker.dataset.editionWork ?? "bible",
    value: localized({...route, kind:index[route.kind] ?? route.kind}, "en")
  };
}

async function preferredEdition(route, data) {
  const key = editionPreferenceKey(route);
  if (!key) return;
  const saved = await getPreference("reader-edition", key).catch(() => null);
  if (!saved) return;
  const doc = new DOMParser().parseFromString(data.body, "text/html");
  for (const link of doc.querySelectorAll(".edition-switcher a[href]")) {
    const alternate = parseRoute(link.getAttribute("href"));
    if (alternate && localized(alternate, "en") === saved) return alternate;
  }
}

let layerVersion=0;
const layerData=new WeakMap();
const renderedLayers=new WeakMap();
const annotationLayers = [
  ["code","grammar","und"], ["english","glossEn","en"], ["polish","glossPl","pl"],
  ["morphology","greekStrongGloss","pl"], ["pronunciation","pronunciation","und"]
];

function annotation(word, [key,label,lang], t) {
  const values = key === "morphology" ? word.morphology.values : word[key];
  const caption = key === "english" && word.translationKind === "dictionary" ? t.greekDictionaryMeaning : t[label];
  const full = values.join(" / ") || "—";
  const visible = annotationDisplay(values,key,word.family35);
  const gloss = document.createElement("small");
  gloss.lang = lang;
  gloss.title = caption + " · " + full + (word.family35 ? " · F35" + (word.source?.strong ? " · G"+word.source.strong : "") + (key==="code" && values.length ? " · "+t.greekInferredCode : "") : "");
  gloss.className = "gloss " + key;
  // Generated content leaves the original passage as the only selectable text.
  gloss.dataset.value = visible;
  return gloss;
}

async function applyLayers() {
  const version=++layerVersion;
  for (const input of document.querySelectorAll("[data-layer]")) input.checked=Boolean(layers[input.dataset.layer]);
  const rows=[...document.querySelectorAll(".aligned")];
  const columns = annotationLayers.filter(([key]) => layers[key]);
  const locale=page?.locale ?? "pl", t=catalog[locale];
  if (!columns.length) {
    for (const row of rows) {
      renderedLayers.delete(row);
      clearAnnotations(row);
    }
    return;
  }
  const key = columns.map(([id])=>id).join(",") + locale;
  // Paint every waiting word before awaiting the first chapter. Placeholders
  // contain no text and never alter the source passage or clipboard contents.
  for (const row of rows) {
    if (renderedLayers.get(row) !== key) {
      renderedLayers.delete(row);
      setAnnotationPlaceholders(row,columns.length);
    }
  }
  try {
    for (const row of rows) {
      if (version!==layerVersion) return;
      if (!row.isConnected || renderedLayers.get(row) === key) continue;
      if (!layerData.has(row)) {
        const {book,chapter,verse,greekSource}=row.dataset;
        const pending=row.hasAttribute("data-father") ? patristicReadings(read,row.textContent)
          : greekChapter(read,book,Number(chapter),greekSource ?? "TR").then(data=>data.get(Number(verse)) ?? []);
        layerData.set(row,pending.catch(error=>{layerData.delete(row);throw error;}));
      }
      const readings=await layerData.get(row);
      if (version!==layerVersion) return;
      if (!row.isConnected) continue;
      renderAnnotations(row,readings,columns,(word,column)=>annotation(word,column,t),locale);
      renderedLayers.set(row,key);
    }
  } catch(error) {
    if (version===layerVersion) {
      for (const row of rows) clearAnnotations(row,true);
      errorBox(error);
    }
  }
}
document.addEventListener("change",event=>{
  const input=event.target.closest("[data-layer]");
  if (!input) return;
  layers[input.dataset.layer]=input.checked;
  setPreference("reader","layers",{...layers}).catch(()=>{});
  applyLayers();
});
function tagTools(root,route,page) {
  if (!native || !root) return;
  void import("./tag-editor.js").then(editor=>{
    if (!root.isConnected) return;
    if (page) editor.mountTags(root,route,read);
    if (route.kind==="verse" || route.kind==="passage" || (!page && route.kind==="tag")) {
      const contents=page ? root.querySelector("[data-body]") : root;
      if (contents) return editor.mountTagLinks(contents,route);
    }
  }).catch(errorBox);
}
function metadata(route, data, mount=true) {
  mountSearch(app, route, read,openSearchResult);
  document.documentElement.lang = route.locale;
  if(mount) workspace.mount(route,data);
  // A static document can receive its first detail activation while startup
  // is still reading preferences. Replay only the latest request for this
  // document after the reading panes and initial scroll restoration exist.
  const early = pendingDetail;
  pendingDetail = null;
  if (early && early.pageUrl === location.href) queueMicrotask(() => {
    if (early.pageUrl !== location.href) return;
    const trigger = early.anchor.isConnected ? early.anchor :
      [...app.querySelectorAll("a[data-detail]")].find(link => link.href === early.href);
    if (!trigger?.isConnected) return;
    trigger.scrollIntoView({block:"nearest",inline:"nearest"});
    workspace.show(early.route,trigger).catch(errorBox);
  });
  document.title = data.title + " · Didaske";
  function set(selector, tag, attrs) {
    const el=document.head.querySelector(selector) ?? document.createElement(tag);
    for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    if (!el.parentNode) document.head.append(el);
  }
  set('link[rel="canonical"]',"link",{rel:"canonical",href:new URL(documentPath(route),publicOrigin).href});
  for (const locale of ["pl","en","x-default"]) set(`link[hreflang="${locale}"]`,"link",{rel:"alternate",hreflang:locale,href:new URL(documentPath({...route,locale:locale==="x-default" ? "pl" : locale}),publicOrigin).href});
  set('meta[name="description"]',"meta",{name:"description",content:data.description ?? data.title});
  set('meta[name="robots"]',"meta",{name:"robots",content:["search","literatureFilter"].includes(route.kind) ? "noindex,follow" : "index,follow"});
}
function rememberNavigationOrigin(mode,options) {
  if ((mode==="push" || options.historyIndex!==undefined) && !options.switching) {
    saveScroll();
    if(options.returnDetail){state.returnDetail=options.returnDetail;record();}
  }
}
function restoreNavigationDetail(mode) {
  if(mode==="restore" && state.returnDetail)workspace.current().detail=state.returnDetail;
}
function openSearchResult(url){return navigate(url).catch(errorBox);}
async function navigate(url, mode="push", options={}) {
  let target=parseRoute(url); if (!target) return;
  for(const dialog of document.querySelectorAll("dialog.compact-dialog[open]")) if(!dialog.classList.contains("search-dialog") || target.kind!=="search")dialog.close();
  const version=++generation;
  pendingNavigation=version;
  pendingChromeAction=null;
  const finishSearch = beginSearchActivity(app, target.kind === "search" && target.q ? catalog[target.locale].searchSearching : "",
    element => !element.closest("[data-pane]") || element.closest("[data-pane]").dataset.pane === "main");
  const root = app.querySelector('[data-pane="main"] .reading-pane-body') ?? app;
  const explicitContinuous=new URL(url,location.href).searchParams.get("continuous")==="1";
  if (explicitContinuous) workspace.current().continuous=true;
  const continuous = workspace.current().continuous;
  if (continuous && !options.switching && !options.editionChoice && !options.keepScroll && workspace.canJump(target)) {
    try {
      const current=new URL(location.href), destination=new URL(url,location.href);
      destination.searchParams.set("continuous","1");
      if(mode==="push" && !destination.searchParams.has("sel") && current.searchParams.has("sel"))
        destination.searchParams.set("sel",current.searchParams.get("sel"));
      url=destination.pathname+destination.search+destination.hash;
      rememberNavigationOrigin(mode,options);
      workspace.visit(url,mode==="restore" ? "replace" : mode,options.historyIndex ?? (mode==="restore" ? state.historyIndex : undefined));
      if(mode!=="restore")state={tab:workspace.current().id,historyIndex:workspace.historyIndex(),scroll:options.offset};
      record(mode==="push"?"pushState":"replaceState",url);
      restoreNavigationDetail(mode);
      page=target;
      workspace.jumpExisting(target,url,options.anchor ?? state.anchor,state.scroll);
      const title=workspace.current().title;
      const doc=new DOMParser().parseFromString(chrome(target,{title,group:"catalog",body:""}),"text/html");
      app.querySelector("#reader > header")?.replaceWith(doc.querySelector("#reader > header"));
      metadata(target,{title,description:title},false);
      workspace.reopenSavedDetail(target);
      saveScroll();
      return;
    }finally{finishSearch();pendingNavigation=0;}
  }
  let activity = beginContinuousActivity(root,page ?? parseRoute(location.href),target,continuous,catalog[target.locale]);
  try {
  let next = await load(target,continuous,activity.bounds);
  const choice = options.editionChoice;
  if (generation!==version) return;
  if (!choice && options.historyIndex===undefined && !options.switching && (mode==="push" || options.preferEdition) && !new URL(url, location.href).hash && !new URL(url,location.href).searchParams.has("sel")) {
    const preferred = await preferredEdition(target, next);
    if (generation!==version) return;
    if (preferred) {
      activity.finish();
      activity = beginContinuousActivity(root,page ?? parseRoute(location.href),preferred,continuous,catalog[preferred.locale]);
      const alternate = await load(preferred,continuous,activity.bounds);
      if (!alternate.missing) {
        target=preferred;
        next=alternate;
        url=pathFor(target);
        if (mode==="restore") mode="replace";
      }
    }
  }
  if (generation!==version) return;
  if (choice && !next.missing) {
    await setPreference("reader-edition", choice.key, choice.value).catch(()=>{});
    if (generation!==version) return;
  }
  rememberNavigationOrigin(mode,options);
  if (mode!== "restore") workspace.visit(url,mode,options.historyIndex);
  else workspace.visit(url,"replace",state.historyIndex);
  if (mode!=="restore") {
    state={tab:workspace.current().id,historyIndex:workspace.historyIndex(),scroll:options.keepScroll ? state.scroll : options.offset};
    record(mode==="push" ? "pushState" : "replaceState",url);
  }
  restoreNavigationDetail(mode);
  page=target;
  for(const dialog of document.querySelectorAll("dialog.search-dialog[open]"))dialog.close();
  if (document.querySelector("#reader") && window.up) {
    await window.up.render("#reader",{fragment:next.html,history:false,focus:false,scroll:false,animation:false});
  } else app.innerHTML=next.html;
  if (version!==generation) return;
  metadata(target,next);
  workspace.restore(state.scroll,options.anchor ?? state.anchor);
  saveScroll();
  applyLayers();
  if (options.switching) app.querySelector('.reading-pane-tools [aria-selected="true"]')?.focus({preventScroll:true});
  else if (!options.keepScroll) app.querySelector('[data-pane="main"] main')?.focus({preventScroll:true});
  } catch (error) {
    if (version === generation) throw error;
  } finally {
    activity.finish(); finishSearch();
    if (pendingNavigation===version) {
      pendingNavigation=0;
      const action=pendingChromeAction;
      pendingChromeAction=null;
      if (version===generation && action?.version===version)
        app.querySelector("#reader > header "+action.selector)?.click();
    }
  }
}
function handleReaderClick(event) {
  if (event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const button=event.target.closest("button");
  if (button?.hasAttribute("data-retry")) { location.reload();return; }
  const anchor=event.target.closest("a[href]");
  if (anchor?.hasAttribute("data-open-search") || anchor?.hasAttribute("data-open-settings")) {
    // A Back/Forward restore may still be rendering. Open the dialog against
    // the restored route rather than the header that is about to be replaced.
    if (pendingNavigation && pendingNavigation===generation) {
      event.preventDefault();event.stopImmediatePropagation();
      pendingChromeAction={version:generation,selector:anchor.hasAttribute("data-open-search")?"[data-open-search]":"[data-open-settings]"};
    }
    return;
  }
  if (anchor?.hasAttribute("data-picker-step")) return;
  if (!anchor || anchor.target || anchor.origin!==location.origin || anchor.hasAttribute("download") || anchor.getAttribute("href").startsWith("#")) return;
  const route=parseRoute(anchor.href); if (!route) return;
  workspace.activateFor(anchor);
  event.preventDefault();
  if (anchor.hasAttribute("data-search-pending")) return;
  if (anchor.hasAttribute("data-detail")) {
    if (!app.querySelector('[data-pane="main"]')) {
      pendingDetail = {route,anchor,href:anchor.href,pageUrl:location.href};
      return;
    }
    workspace.show(route,anchor).catch(errorBox);
    return;
  }
  const pane = anchor.closest("[data-pane]")?.dataset.pane;
  const returnDetail = anchor.closest(".magnifier") && pane === "main" ? workspace.current().detail : null;
  if (anchor.closest(".magnifier")) workspace.closeDetail(anchor);
  const lang=anchor.hasAttribute("data-language");
  if (lang) setPreference("reader","locale",route.locale).catch(()=>{});
  const target=new URL(anchor.href);
  if (lang) {
    const current=new URL(location.href);
    for(const key of ["sel","continuous"]) if(current.searchParams.has(key)) target.searchParams.set(key,current.searchParams.get(key));
    if(!target.hash) target.hash=current.hash;
  }
  navigate(target.href, "push",
    {keepScroll:lang,returnDetail,editionChoice:editionChoice(anchor,route)}).catch(errorBox);
}
// Own same-chapter fragment links before Unpoly tries to follow them.
document.addEventListener("click", handleReaderClick, true);
document.addEventListener("keydown",event=>{
  if (event.key === "Escape" && !event.defaultPrevented) workspace.escape(event);
});
document.addEventListener("submit",event=>{
  if (!event.target.matches("form.search")) return;
  event.preventDefault();
  const data=new FormData(event.target);
  // Never rely only on a modal's asynchronous rendering state to decide
  // whether a private search may become a public navigation URL.
  if (event.target.hasAttribute("data-search-pending") || event.target.dataset.privateSearch==="true" ||
      ["notes","books"].includes(searchParts(String(data.get("q")??"")).filters.in)) return;
  workspace.activateFor(event.target);
  const url=new URL(event.target.action);
  url.search=new URLSearchParams(data);
  navigate(url).catch(errorBox);
}, true);
// The reader restores its own snapshot-backed history, including while offline.
document.addEventListener("up:location:restore",event=>event.preventDefault());
window.addEventListener("popstate",event=>{
  state=event.state?.didaske ?? {};
  workspace.select(state.tab);
  navigate(location.href,"restore").catch(errorBox);
});
window.addEventListener("pagehide",saveScroll);
async function start() {
  const savedLayers=await getPreference("reader","layers").catch(()=>null);
  if (savedLayers && typeof savedLayers === "object") Object.assign(layers,savedLayers);
  let route=parseRoute(location.href);
  // A fresh installed window starts at the application root, not the last
  // history entry. Restore that entry before loading anything. Explicit
  // deep links and browser navigation still take precedence.
  if (native && !route && workspace.current().url) {
    const entry = workspace.current();
    route = parseRoute(entry.url);
    if (route) {
      state = {tab:entry.id,scroll:entry.scroll,anchor:entry.anchor};
      record("replaceState",entry.url);
      await navigate(entry.url,"restore");
      return;
    }
  }
  if (!route) {
    const saved=await getPreference("reader","locale").catch(()=>null),system=navigator.language?.split("-")[0];
    const locale=["pl","en"].includes(saved) ? saved : ["pl","en"].includes(system) ? system : "pl";
    route={kind:"home",locale}; record("replaceState",pathFor(route));
  }
  const entry = workspace.current();
  if (entry.anchor && entry.url === location.pathname + location.search + location.hash &&
      performance.getEntriesByType("navigation")[0]?.type === "reload") state.anchor = entry.anchor;
  if (new URL(location.href).searchParams.get("continuous")==="1") workspace.current().continuous=true;
  const initial=(route.kind === "search" && (route.q || route.scope !== "all")) ||
    (route.kind === "chapter" && workspace.current().continuous) ? null : staticModel(document,route);
  if (initial) {
    cache.set(localized(route,route.locale),initial);
    const preferred = location.hash || new URL(location.href).searchParams.has("sel") ? null : await preferredEdition(route, initial);
    if (generation) return;
    if (preferred) return navigate(pathFor(preferred),"replace");
  }
  document.getElementById("study-sections")?.remove();
  if (initial && (studyId(route) || app.querySelector(":scope > main"))) app.innerHTML=initial.html;
  if (initial) {
    page=route;
    workspace.visit(location.href,"replace",state.historyIndex);
    metadata(route,initial);
    workspace.restore(state.scroll,state.anchor);
    applyLayers();
    saveScroll();
  }
  else {
    // Direct search links must expose the same visible busy control before
    // awaiting the cold database, not after the results have arrived.
    if (route.kind === "search") mountSearch(app, route, read,openSearchResult);
    await navigate(location.href,"restore",{preferEdition:true});
  }
}
// Static chrome is already interactive before asynchronous preference restoration.
const initialRoute=parseRoute(location.href);
if(initialRoute)mountSearch(app,initialRoute,read,openSearchResult);
start().then(() => {
  if (!native) scheduleSearchWarmup({literatureFirst: ["literature","literatureFilter","fathers","author","work","passage"].includes(page?.kind) || page?.kind?.startsWith("literary")});
}).catch(errorBox);

