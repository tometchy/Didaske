import { catalog } from "./i18n/index.js";
import { localized, parseRoute, pathFor } from "./routes.js";
import { esc } from "./views/html.js";
import { createDetails } from "./details.js";
import { createVerseSelection } from "./verse-selection.js";
import { newTab, readWorkspace, writeWorkspace } from "./workspace-state.js";

export function createReadingPanes(app, {load, mountDetail, openPrimary, onError, native=false}) {
  // Native storage survives closing the installed WebView. Browser tabs
  // intentionally keep separate workspaces, including direct/static links.
  let storage, legacyStorage;
  try { legacyStorage = sessionStorage; } catch {}
  try { storage = native ? localStorage : legacyStorage; } catch {}
  const workspace = readWorkspace(storage,legacyStorage);
  const tab = () => workspace.tabs[workspace.index];
  let locale, mountedEntry;
  const selection = createVerseSelection();
  const layout = document.createElement("div");
  layout.className = "reading-layout";
  layout.innerHTML = '<div class="reading-row"><section class="reading-pane" data-pane="main"><div class="reading-pane-tools"></div><div class="pane-view"><div id="reading-main" class="reading-pane-body" role="tabpanel" tabindex="0"></div></div></section></div>';
  const pane = layout.querySelector(".reading-pane");
  const region = pane.querySelector(".reading-pane-body");
  const bar = pane.querySelector(".reading-pane-tools");
  const text = () => catalog[locale];
  const localUrl = url => {
    const route = parseRoute(url);
    const target = localized(route, locale);
    return target.includes("#") ? target : target + new URL(url, location.href).hash;
  };
  const save = () => writeWorkspace(storage,workspace);
  const position = () => region.scrollTop;
  const viewport = () => region.getBoundingClientRect();

  function remember(trigger) {
    const rect = viewport();
    const visible = el => el && el.getBoundingClientRect().bottom > rect.top && el.getBoundingClientRect().top < rect.bottom;
    let verse = trigger?.closest(".verse[id]");
    if (!region.contains(verse) || !visible(verse)) verse = [...region.querySelectorAll(".verse[id]")].find(visible);
    return {pixels:position(), id:verse?.id, offset:verse ? verse.getBoundingClientRect().top - rect.top : undefined};
  }
  function restore(anchor) {
    if (!anchor) return;
    const verse = anchor.id && document.getElementById(anchor.id);
    let y = anchor.pixels;
    if (verse && region.contains(verse)) {
      const rect = viewport();
      const offset = Math.max(1 - verse.offsetHeight, Math.min(anchor.offset,
        Math.max(0, rect.height - Math.min(48, verse.offsetHeight))));
      y = position() + verse.getBoundingClientRect().top - rect.top - offset;
    }
    region.scrollTo(0,y);
  }
  const detail = createDetails(pane,{load,save,mount:mountDetail,onError,remember,restore});
  function rememberCurrent() {
    if (!mountedEntry || mountedEntry !== tab() || !region.isConnected) return;
    mountedEntry.anchor = remember();
    mountedEntry.scroll = position();
    save();
  }
  // Save while reading, not only on a possibly missed window-close event.
  let timer;
  region.addEventListener("scroll", () => {
    if (!timer) timer = setTimeout(() => {timer = undefined; rememberCurrent();}, 150);
  }, {passive:true});
  window.addEventListener("pagehide", rememberCurrent);
  document.addEventListener("visibilitychange", () => {if (document.hidden) rememberCurrent();});

  function tools() {
    const t = text();
    const tabs = workspace.tabs.map((entry,i) => {
      const route = parseRoute(entry.url);
      const name = esc([route?.source,entry.title ?? t.mainPanel].filter(Boolean).join(" · "));
      const close = workspace.tabs.length > 1 && i === workspace.index ?
        '<button data-close-tab aria-label="'+esc(t.closeTab)+'" title="'+esc(t.closeTab)+'">×</button>' : "";
      return '<button id="tab-'+esc(entry.id)+'" role="tab" aria-controls="reading-main" data-tab="'+i+'" aria-selected="'+(i===workspace.index)+'" tabindex="'+(i===workspace.index ? 0 : -1)+'" title="'+name+'">'+name+'</button>'+close;
    }).join("");
    pane.setAttribute("aria-label",t.mainPanel);
    region.setAttribute("aria-labelledby","tab-"+tab().id);
    bar.innerHTML = '<div role="tablist" aria-label="'+esc(t.tabs)+'">'+tabs+'</div><button data-new-tab title="'+esc(t.newTab)+'" aria-label="'+esc(t.newTab)+'">＋<span>'+esc(t.newTab)+'</span></button>';
    const current = bar.querySelector('[aria-selected="true"]');
    current.parentElement.scrollLeft = current.offsetLeft + current.offsetWidth + (bar.querySelector("[data-close-tab]")?.offsetWidth ?? 0) - current.parentElement.clientWidth;
  }
  function mountContent(route) {
    const entry = tab();
    selection.mount(region,route);
    if (route.kind === "chapter" && region.querySelector(".passage")) {
      const toggle = document.createElement("label");
      toggle.className = "continuous";
      toggle.innerHTML = '<input type="checkbox" data-continuous '+(entry.continuous ? "checked" : "")+'> '+esc(text().continuous);
      region.querySelector(".edition-switcher,.edition-line").after(toggle);
      toggle.onchange = event => {
        const anchor = remember();
        const verse = anchor.id && document.getElementById(anchor.id);
        const chapter = Number(verse?.closest(".passage")?.dataset.chapter) || route.chapter;
        entry.continuous = event.target.checked;
        const url = pathFor({...route,chapter});
        anchor.id = anchor.id?.replace(/c\d+-v(\d+)$/, "v$1");
        entry.url = url;
        save();
        openPrimary(url,{anchor,replace:true});
      };
    }
    if (entry.detail && !detail.panel) {
      const target = parseRoute(entry.detail);
      if (target) {
        if (entry.edge !== "floating") region.parentElement.dataset.edge = entry.edge ?? "bottom";
        detail.applySize(entry);
        void detail.show(entry,{...target,locale}).catch(error=>{detail.remove();onError(error);});
      }
    }
    tools();
    save();
  }

  function jump(url,offset) {
    const route = parseRoute(url);
    let anchor = "";
    try {anchor = decodeURIComponent(new URL(url,location.href).hash.slice(1));} catch {}
    const target = anchor ? document.getElementById(anchor) :
      tab().continuous && route.kind === "chapter" && route.chapter > 1 ? region.querySelector('.passage[data-chapter="'+route.chapter+'"]') : null;
    if (anchor && target && region.contains(target)) target.classList.add("pane-fragment");
    if (offset == null && target && region.contains(target)) region.scrollBy(0,target.getBoundingClientRect().top - viewport().top);
    else region.scrollTo(0,offset ?? 0);
  }
  function switchTab(index, closing=false) {
    rememberCurrent();
    detail.remove();
    if (closing) workspace.tabs.splice(workspace.index,1);
    workspace.index = Math.min(index,workspace.tabs.length-1);
    const entry = tab();
    entry.url = localUrl(entry.url);
    save();
    openPrimary(entry.url,{switching:true,offset:entry.scroll,anchor:entry.anchor,replace:closing});
  }
  layout.addEventListener("keydown",event => {
    if (!event.target.closest("[data-tab]") || !["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
    event.preventDefault();
    const n = workspace.tabs.length, i = workspace.index;
    const index = {ArrowLeft:(i+n-1)%n, ArrowRight:(i+1)%n, Home:0, End:n-1}[event.key];
    if (index !== i) switchTab(index);
  });
  layout.addEventListener("click", event => {
    const button = event.target.closest(".reading-pane-tools button");
    if (!button || mountedEntry !== tab()) return;
    if (button.hasAttribute("data-new-tab")) {
      const current = tab();
      const entry = newTab(current.url);
      if (!current.continuous) entry.anchor = remember();
      workspace.tabs.push(entry);
      switchTab(workspace.tabs.length-1);
    }
    if (button.hasAttribute("data-close-tab")) switchTab(workspace.index,true);
    if (button.hasAttribute("data-tab") && workspace.index !== Number(button.dataset.tab)) switchTab(Number(button.dataset.tab));
  });

  return {
    position, current:tab, anchor:remember, save:rememberCurrent,
    select(id) {
      const index = workspace.tabs.findIndex(entry=>entry.id===id);
      if (index < 0 || workspace.index === index) return false;
      rememberCurrent();
      detail.remove();
      workspace.index = index;
      save();
      return true;
    },
    show(route,anchor) {
      if (mountedEntry !== tab()) return Promise.resolve();
      return detail.show(tab(),route,anchor);
    },
    closeDetail() {detail.close(tab());},
    escape(event) {
      if (detail.panel && !document.querySelector("dialog[open]")) detail.close(tab());
    },
    restore(offset,anchor) {
      if (anchor) restore(anchor);
      else jump(location.href,offset);
    },
    mount(route,data) {
      const oldLocale = locale;
      locale = route.locale;
      const reader = app.querySelector("#reader");
      const content = [reader.querySelector(":scope > main"),reader.querySelector(":scope > footer")];
      const entry = tab();
      if (entry.url !== localUrl(location.href)) delete entry.anchor;
      Object.assign(entry,{title:data.title,url:localUrl(location.href)});
      reader.append(layout);
      reader.querySelector("header nav").append(selection.tools);
      region.replaceChildren(...content);
      if (oldLocale && locale !== oldLocale) detail.remove();
      mountedEntry = entry;
      mountContent(route);
      selection.refresh();
    }
  };
}
