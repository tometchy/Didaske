import "unpoly/unpoly.es6.min.js";
import "./styles/reader.css";
import { isNative, readPublic as nativeRead } from "./tauri-db.js";
import { readPublic as webRead } from "./browser-db.js";
import { getPreference, setPreference } from "./outbox.js";
import { mountNotes } from "./notes-ui.js";
import { basePath, documentPath, studyId, editionPreferenceKey, localized, parseRoute, pathFor, publicOrigin } from "./routes.js";
import { greekChapter, patristicReadings } from "./greek.js";
import { catalog } from "./i18n/index.js";
import { chrome, esc } from "./views/html.js";
import { view } from "./views/reader.js";
import { mountSearch } from "./search-ui.js";
import { mountDesktopUpdater } from "./desktop-updater.js";
import { mountDownloads } from "./downloads.js";
import { createReadingPanes } from "./reading-panes.js";

const app = document.getElementById("app");
const native = isNative();
const edges = ["left","right","top","bottom"];
let state = history.state?.didaske ?? { dock:null, modal:null, scroll:0 };
let page = null, generation = 0, panelGeneration = 0;
let trigger;
const cache = new Map();
const layers = {};

const read = native ? nativeRead : webRead;
const workspace = createReadingPanes(app, {
  load,
  mountPage(root, route, detail) {
    mountSearch(root, route, read);
    tagTools(root, route, false);
    applyLayers();
  },
  detailHtml: (route, data) => panelHtml(route, data, true),
  beforeLayout: rememberVerse,
  afterLayout(anchor) {
    restoreVerse(anchor);
    saveScroll();
  },
  takeDock() {
    const dock = state.dock && {...state.dock, scroll:document.getElementById("dock")?.scrollTop};
    state = {...state, dock: null};
    document.getElementById("dock")?.remove();
    delete document.body.dataset.edge;
    return dock;
  },
  openPrimary: url => navigate(url).catch(errorBox)
});
function record(method="replaceState", url=location.href) {
  history[method]({ ...history.state, didaske:state },"",url);
}
function scrollsInApp() { return workspace.active() || Boolean(state.dock); }
function position() { return scrollsInApp() ? app.scrollTop : window.scrollY; }
function restore(y) { (scrollsInApp() ? app : window).scrollTo(0,y ?? 0); }
function readerViewport() {
  return scrollsInApp() ? app.getBoundingClientRect() : {top:0,bottom:innerHeight};
}
function rememberVerse() {
  const viewport=readerViewport();
  const visible=element=>element && element.getBoundingClientRect().bottom>viewport.top && element.getBoundingClientRect().top<viewport.bottom;
  let verse=trigger?.closest(".verse[id]");
  if (!visible(verse) || !app.contains(verse)) verse=Array.from(app.querySelectorAll(".verse[id]")).find(visible);
  if (!verse) return {pixels:position()};
  return {id:verse.id,offset:verse.getBoundingClientRect().top-viewport.top,pixels:position()};
}
function restoreVerse(anchor) {
  const verse=anchor.id && document.getElementById(anchor.id);
  if (!verse) { restore(anchor.pixels); return; }
  const viewport=readerViewport();
  const offset=Math.max(-verse.offsetHeight/2,Math.min(anchor.offset,viewport.bottom-viewport.top-40));
  restore(position()+verse.getBoundingClientRect().top-viewport.top-offset);
}
function focusPassage() {
  const anchor = trigger && document.contains(trigger) ? trigger : document.querySelector("main");
  anchor?.focus({preventScroll:true});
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
  if (!page || state.modal) return;
  state = {...state,scroll:position()}; record();
}
function staticModel(doc,route) {
  const id = studyId(route);
  const reader = id ? null : doc.querySelector("#reader");
  const main = id ? doc.getElementById(id) : reader?.querySelector("main") ?? doc.querySelector("#app > main");
  const body = main?.querySelector("[data-body]");
  if (!body) return null;
  const group = {entry:"dictionary", literaryNote:"literature"}[route.kind] ?? "catalog";
  const model={title:main.querySelector("h1").textContent, body:body.innerHTML,description:doc.querySelector('meta[name="description"]')?.content,group};
  model.crumbs=[...main.querySelectorAll(".crumbs a")].map(anchor=>anchor.outerHTML);
  return {...model,html:reader?.outerHTML ?? chrome(route,model)};
}
async function load(route) {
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
const annotationLayers = [
  ["code","grammar","und"], ["english","glossEn","en"], ["polish","glossPl","pl"],
  ["morphology","greekStrongGloss","pl"], ["pronunciation","pronunciation","und"]
];

function annotation(word, [key,label,lang], t) {
  const values = key === "morphology" ? word.morphology.values : word[key];
  const caption = key === "english" && word.translationKind === "dictionary" ? t.greekDictionaryMeaning : t[label];
  const full = values.join(" / ") || "—";
  const visible = key === "morphology" && values.length > 1 ? values[0] + "…" : full;
  const gloss = document.createElement("small");
  gloss.lang = lang;
  gloss.title = caption + " · " + full;
  gloss.className = "gloss " + key;
  // Generated content leaves the original passage as the only selectable text.
  gloss.dataset.value = visible;
  return gloss;
}

function annotate(row, readings, columns, t) {
  const elements = [...row.children];
  if (elements.length !== readings.length) return;
  elements.forEach((element, index) => {
    let unit = element;
    if (!element.classList.contains("unit")) {
      unit = document.createElement("span");
      unit.className = "unit";
      element.before(unit);
      unit.append(document.createElement("span"), element);
    }
    const glosses = columns.map(column => annotation(readings[index], column, t));
    unit.firstElementChild.replaceChildren(...glosses);
  });
}

async function applyLayers() {
  const version=++layerVersion;
  for (const input of document.querySelectorAll("[data-layer]")) input.checked=Boolean(layers[input.dataset.layer]);
  const rows=[...document.querySelectorAll(".aligned")];
  const columns = annotationLayers.filter(([key]) => layers[key]);
  const t = catalog[page?.locale ?? "pl"];
  if (!columns.length) {
    for (const row of rows) {
      for (const unit of row.querySelectorAll(".unit")) unit.replaceWith(unit.lastElementChild);
    }
    return;
  }
  try {
    for (const row of rows) {
      if (version!==layerVersion || !row.isConnected) return;
      if (!layerData.has(row)) {
        const {book,chapter,verse}=row.dataset;
        const pending=row.hasAttribute("data-father") ? patristicReadings(read,row.textContent)
          : greekChapter(read,book,Number(chapter)).then(data=>data.get(Number(verse)) ?? []);
        layerData.set(row,pending.catch(error=>{layerData.delete(row);throw error;}));
      }
      const readings=await layerData.get(row);
      if (version!==layerVersion || !row.isConnected) return;
      annotate(row,readings,columns,t);
    }
  } catch(error) { if (version===layerVersion) errorBox(error); }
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
function metadata(route, data) {
  mountSearch(app, route, read);
  workspace.mount(route);
  if (native) {
    tagTools(app.querySelector("#main-content"),route,true);
  }
  if (!native && route.kind === "application") void mountDownloads(app, route.locale);
  if (native) {
    const application = route.kind === "application" ? app.querySelector("#main-content") : null;
    if (application) mountNotes(application, route.locale);
    mountDesktopUpdater(route.locale, application);
  }
  document.documentElement.lang = route.locale;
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
async function navigate(url, mode="push", options={}) {
  let target=parseRoute(url); if (!target) return;
  const version=++generation;
  let next = await load(target);
  const choice = options.editionChoice;
  if (generation!==version) return;
  if (!choice && (mode==="push" || options.preferEdition) && !new URL(url, location.href).hash) {
    const preferred = await preferredEdition(target, next);
    if (generation!==version) return;
    if (preferred) {
      const alternate = await load(preferred);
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
  if (mode==="push") saveScroll();
  const oldScroll=state.scroll;
  if (mode!=="restore") {
    state={...state,modal:null,scroll:options.keepScroll ? oldScroll : 0};
    if (state.dock && page?.locale!==target.locale) state.dock={...state.dock,route:{...state.dock.route,locale:target.locale}};
    record(mode==="push" ? "pushState" : "replaceState",url);
  }
  page=target;
  if (document.querySelector("#reader") && window.up) {
    await window.up.render("#reader",{fragment:next.html,history:false,focus:false,scroll:false,animation:false});
  } else app.innerHTML=next.html;
  if (version!==generation) return;
  metadata(target,next);
  await panels();
  if (version!==generation) return;
  const hash=new URL(url,location.href).hash;
  if (hash && mode!=="restore" && !options.keepScroll) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  else restore(state.scroll);
  if (!options.keepScroll && !state.modal) app.querySelector("main")?.focus({preventScroll:true});
}
function panelHtml(route, data, dock) {
  const t=catalog[route.locale],edge=state.dock?.edge ?? "right";
  const studyAction = !dock && workspace.study() ? `<button type="button" data-study>${esc(t.showInStudy)}</button>` : "";
  return `<h2 id="${dock ? "dock" : "modal"}-title">${esc(data.title)}</h2><a class="full" data-full href="${esc(pathFor(route))}">${t.open}</a>
    <div class="actions"><label>${t.dock}<select data-edge-select>${edges.map(e=>`<option value="${e}"${e===edge ? " selected" : ""}>${t[e]}</option>`).join("")}</select></label><button type="button" data-place>${t.dock}</button>${studyAction}${dock ? `<button data-undock>${t.undock}</button>` : ""}<button type="button" data-close>${t.close}</button></div><div class="panel-content">${data.body}</div>`;
}
async function panels() {
  const version=++panelGeneration;
  const [dockData,modalData]=await Promise.all([state.dock && !workspace.active() ? load(state.dock.route) : null,state.modal ? load(state.modal) : null]);
  if (version!==panelGeneration) return;
  let dock=document.querySelector("#dock");
  if (dockData) {
    if (!dock) { dock=document.createElement("aside"); dock.id="dock"; dock.className="detail-panel"; dock.setAttribute("aria-labelledby","dock-title"); document.body.append(dock); }
    const previousOffset=dock.dataset.route===pathFor(state.dock.route) ? dock.scrollTop : 0;
    dock.dataset.route=pathFor(state.dock.route);
    dock.innerHTML=panelHtml(state.dock.route,dockData,true);
    tagTools(dock.querySelector(".panel-content"),state.dock.route,false);
    dock.scrollTop=previousOffset;
    document.body.dataset.edge=state.dock.edge;
  } else { dock?.remove(); delete document.body.dataset.edge; }
  let dlg=document.querySelector("#detail-modal");
  if (modalData) {
    if (!dlg) {
      dlg=document.createElement("dialog"); dlg.className="detail-panel"; dlg.id="detail-modal";
      // Handle verse links before Unpoly turns same-chapter fragment clicks into scrolls.
      dlg.addEventListener("click", handleReaderClick);
      dlg.setAttribute("aria-labelledby","modal-title"); dlg.addEventListener("cancel",e=>{e.preventDefault();closeModal();}); document.body.append(dlg);
    }
    dlg.innerHTML=panelHtml(state.modal,modalData,false);
    tagTools(dlg.querySelector(".panel-content"),state.modal,false);
    if (!dlg.open) dlg.showModal();
    dlg.querySelector("[data-full]").focus();
  } else if (dlg) { dlg.close();dlg.remove(); }
  applyLayers();
}
async function openDetail(route,anchor) {
  saveScroll(); trigger=anchor; state={...state,modal:route,fromDock:false,modalPane:anchor.closest(".reading-pane")?.dataset.pane};
  record("pushState"); await panels();
}
function closeModal() {
  if (!state.modal) return;
  if (!state.fromDock) { history.back(); return; }
  state={...state,modal:null,fromDock:false};record();
  panels().then(focusPassage).catch(errorBox);
}
async function movePanel(action,node) {
  const study = node.closest("[data-workspace-detail]");
  if (workspace.active() && (study || action === "place" || action === "study")) {
    const route = study ? parseRoute(workspace.study().url) : state.modal;
    const where = state.modalPane;
    const edge = node.closest(".detail-panel").querySelector("[data-edge-select]")?.value;
    state = {...state, dock:null, modal:action === "undock" ? route : null, fromDock:action === "undock"};
    record();
    // Release modal focus before moving or focusing a pane.
    await panels();
    if (action === "place") workspace.addStudy(route, edge, where);
    if (action === "study") await workspace.updateStudy(route);
    if (action === "close" || action === "undock") workspace.closeStudy();
    return;
  }
  const dock=node.closest("#dock"), route=dock ? state.dock.route : state.modal;
  const place=rememberVerse();
  if (action==="close" && !dock) { closeModal();return; }
  if (action==="close") state={...state,dock:null};
  if (action==="undock") state={...state,modal:route,dock:null,fromDock:true};
  if (action==="place") {
    if (state.dock && !dock && !window.confirm(catalog[route.locale].replace)) return;
    const edge=node.closest(".detail-panel").querySelector("[data-edge-select]").value;
    state={...state,dock:{edge,route},modal:null};
  }
  record();
  await panels(); restoreVerse(place);
  state={...state,scroll:position()};record();
  if (!state.modal) focusPassage();
}
function handleReaderClick(event) {
  if (event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const button=event.target.closest("button");
  if (button?.hasAttribute("data-retry")) { location.reload();return; }
  if (button?.closest(".detail-panel")) {
    for (const action of ["close","undock","place","study"]) if (button.hasAttribute("data-"+action)) {
      event.preventDefault();movePanel(action,button).catch(errorBox);return;
    }
  }
  const anchor=event.target.closest("a[href]");
  if (!anchor || anchor.target || anchor.origin!==location.origin || anchor.hasAttribute("download") || anchor.getAttribute("href").startsWith("#")) return;
  const route=parseRoute(anchor.href); if (!route) return;
  event.preventDefault();
  if (anchor.hasAttribute("data-detail")) { openDetail(route,anchor).catch(errorBox); return; }
  const pane = anchor.closest(".reading-pane")?.dataset.pane ?? (anchor.closest("#detail-modal") ? state.modalPane : null);
  if (!anchor.hasAttribute("data-full") && workspace.go(pane,anchor.href)) {
    if (state.modal) {
      state = {...state, modal:null};
      record();
      panels().catch(errorBox);
    }
    return;
  }
  const lang=anchor.hasAttribute("data-language");
  if (lang) setPreference("reader","locale",route.locale).catch(()=>{});
  navigate(anchor.href+(lang && !anchor.hash ? location.hash : ""), "push",
    {keepScroll:lang,editionChoice:editionChoice(anchor,route)}).catch(errorBox);
}
document.addEventListener("click", handleReaderClick);
document.addEventListener("submit",event=>{
  if (!event.target.matches("form.search")) return;
  event.preventDefault();
  const url=new URL(event.target.action);
  url.search=new URLSearchParams(new FormData(event.target));
  if (workspace.go(event.target.closest(".reading-pane")?.dataset.pane,url)) return;
  navigate(url).catch(errorBox);
});
// The reader restores its own snapshot-backed history, including while offline.
document.addEventListener("up:location:restore",event=>event.preventDefault());
window.addEventListener("popstate",event=>{
  const previous=state;
  state=event.state?.didaske ?? {modal:null,dock:null,scroll:0};
  if (workspace.active() && state.dock) state={...state,dock:null};
  const next=parseRoute(location.href);
  if (page && next && localized(page,page.locale)===localized(next,next.locale)) {
    panels().then(()=>{restore(state.scroll); if (previous.modal&&!state.modal) focusPassage();}).catch(errorBox);
  } else navigate(location.href,"restore").catch(errorBox);
});
window.addEventListener("pagehide",saveScroll);
async function start() {
  const savedLayers=await getPreference("reader","layers").catch(()=>null);
  if (savedLayers && typeof savedLayers === "object") Object.assign(layers,savedLayers);
  let route=parseRoute(location.href);
  if (!route) {
    const saved=await getPreference("reader","locale").catch(()=>null),system=navigator.language?.split("-")[0];
    const locale=["pl","en"].includes(saved) ? saved : ["pl","en"].includes(system) ? system : "pl";
    route={kind:"home",locale}; record("replaceState",pathFor(route));
  }
  const initial=route.kind === "search" && (route.q || route.scope !== "all") ? null : staticModel(document,route);
  if (initial) {
    cache.set(localized(route,route.locale),initial);
    const preferred = location.hash ? null : await preferredEdition(route, initial);
    if (generation) return;
    if (preferred) return navigate(pathFor(preferred),"replace");
  }
  document.getElementById("study-sections")?.remove();
  if (initial && (studyId(route) || app.querySelector(":scope > main"))) app.innerHTML=initial.html;
  if (initial) {
    const startingScroll=state.scroll;
    page=route;metadata(route,initial);record();await panels();
    if (workspace.active()) restore(startingScroll);
  }
  else await navigate(location.href,"restore",{preferEdition:true});
}
start().catch(errorBox);
