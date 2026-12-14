import { catalog } from "./i18n/index.js";
import { localized, parseRoute, pathFor } from "./routes.js";
import { esc } from "./views/html.js";
import { createDetails, outside } from "./details.js";
import { createVerseSelection } from "./verse-selection.js";
import { beginSearchActivity } from "./search-activity.js";
import { beginContinuousActivity } from "./reader-loading.js";

const storageKey = "didaske-reading-panes";
const primary = "main";
const directions = ["left", "right", "top", "bottom"];
const tab = item => item.tabs[item.index];
const newTab = url => ({id:crypto.randomUUID(), url});
const newPane = (id,url) => ({id,index:0,tabs:[newTab(url)]});

function readRows() {
  try {
    const rows = JSON.parse(sessionStorage.getItem(storageKey));
    if (rows?.flat().some(item => item.id === primary)) {
      // Retain reading locations from the former layout with a shared study pane.
      const study = rows.flat().find(item => item.detail);
      return rows.map(row => row.filter(item => !item.detail).map(item => {
        if (item.tabs) return item;
        const pane = newPane(item.id,item.url);
        Object.assign(tab(pane), {back:item.back,scroll:item.scroll});
        if (item.id === primary && study) tab(pane).detail = study.url;
        return pane;
      })).filter(row => row.length);
    }
  } catch { /* The reader can run without session storage. */ }
  return [[newPane(primary)]];
}

function scopeIds(root, prefix) {
  const ids = new Map();
  for (const element of root.querySelectorAll("[id]")) {
    ids.set(element.id, prefix + "-" + element.id);
    element.id = ids.get(element.id);
  }
  for (const element of root.querySelectorAll("[for], [aria-labelledby], [aria-describedby], [href^='#']")) {
    for (const attr of ["for", "aria-labelledby", "aria-describedby"]) {
      const value = element.getAttribute(attr);
      if (value) element.setAttribute(attr, value.split(/\s+/).map(id => ids.get(id) ?? id).join(" "));
    }
    const href = element.getAttribute("href");
    if (href?.startsWith("#") && ids.has(href.slice(1))) element.setAttribute("href", "#" + ids.get(href.slice(1)));
  }
}

function fragment(url) {
  try { return decodeURIComponent(new URL(url, location.href).hash.slice(1)); }
  catch { return ""; }
}

export function createReadingPanes(app, {load, mountPage, mountDetail, openPrimary, onError}) {
  let rows = readRows();
  let locale, selected;
  const nodes = new Map(), details = new Map();
  const selection = createVerseSelection();
  const layout = document.createElement("div");
  layout.className = "reading-layout";
  const dialog = document.createElement("dialog");
  dialog.id = "panel-menu";
  dialog.className = "detail-panel panel-menu";
  dialog.setAttribute("aria-labelledby", "panel-menu-title");

  const panes = () => rows.flat();
  const pane = id => panes().find(item => item.id === id);
  const main = () => pane(primary);
  const text = () => catalog[locale];
  const urlOf = item => tab(item).url;
  const region = item => nodes.get(item.id)?.querySelector(".reading-pane-body");
  const localUrl = url => {
    const route = parseRoute(url);
    const target = localized(route, locale);
    return target.includes("#") ? target : target + new URL(url, location.href).hash;
  };
  function save() {
    try { sessionStorage.setItem(storageKey, JSON.stringify(rows)); }
    catch { /* Keep the current layout in memory. */ }
  }

  function scroller(item) {
    return item.id === primary && !layout.classList.contains("split") &&
      !nodes.get(primary)?.querySelector("[data-edge]") ? window : region(item);
  }
  function position(item = main()) {
    const target = scroller(item);
    return target === window ? scrollY : target?.scrollTop ?? 0;
  }
  function viewport(item) {
    return scroller(item) === window ? {top:nodes.get(primary).querySelector(".reading-pane-tools").getBoundingClientRect().bottom,bottom:innerHeight}
      : region(item).getBoundingClientRect();
  }
  function remember(item, trigger) {
    const rect = viewport(item);
    const visible = el => el && el.getBoundingClientRect().bottom > rect.top && el.getBoundingClientRect().top < rect.bottom;
    let verse = trigger?.closest(".verse[id]");
    if (!visible(verse)) verse = [...region(item).querySelectorAll(".verse[id]")].find(visible);
    return {pixels:position(item), id:verse?.id, offset:verse?.getBoundingClientRect().top - rect.top};
  }
  function restore(item, anchor) {
    if (!anchor) return;
    const verse = anchor.id && document.getElementById(anchor.id);
    let y = anchor.pixels;
    if (verse) {
      const rect = viewport(item);
      const offset = Math.max(-verse.offsetHeight/2, Math.min(anchor.offset, rect.bottom - rect.top - 48));
      y = position(item) + verse.getBoundingClientRect().top - rect.top - offset;
    }
    scroller(item)?.scrollTo(0,y);
  }
  function rememberAll() {
    for (const item of panes()) {
      if (!region(item)?.isConnected) continue;
      tab(item).anchor = remember(item);
      tab(item).scroll = position(item);
    }
    save();
  }
  window.addEventListener("pagehide", rememberAll);

  function title(entry) {
    const route = parseRoute(entry.url);
    return [route?.source,entry.title ?? text().mainPanel].filter(Boolean).join(" · ");
  }
  function label(item) { return title(tab(item)); }
  function tools(item) {
    const t = text(), node = nodes.get(item.id);
    const bar = node.querySelector(".reading-pane-tools");
    const tabs = item.tabs.map((entry,i) => {
      const name = esc(title(entry));
      const close = item.tabs.length > 1 && i === item.index ?
        `<button data-close-tab aria-label="${t.closeTab}" title="${t.closeTab}">×</button>` : "";
      return `<button id="tab-${entry.id}" role="tab" aria-controls="reading-${item.id}" data-tab="${i}" aria-selected="${i === item.index}" tabindex="${i === item.index ? 0 : -1}" title="${name}">${name}</button>${close}`;
    }).join("");
    node.setAttribute("aria-label",label(item));
    region(item).setAttribute("aria-labelledby","tab-" + tab(item).id);
    bar.innerHTML = `${tab(item).back?.length ? `<button data-pane-back aria-label="${t.panelBack}">←</button>` : ""}
      <div role="tablist" aria-label="${t.panels}">${tabs}</div>
      <button data-new-tab title="${t.newTab}" aria-label="${t.newTab}">＋<span>${t.newTab}</span></button>
      <button data-panel-menu aria-haspopup="dialog" title="${t.panels}" aria-label="${t.panels}">${t.panels} ▾</button>`;
    const current = bar.querySelector('[aria-selected="true"]');
    current.parentElement.scrollLeft = current.offsetLeft + current.offsetWidth + (bar.querySelector("[data-close-tab]")?.offsetWidth ?? 0) - current.parentElement.clientWidth;
  }

  function makePane(item) {
    const node = document.createElement("section");
    node.className = "reading-pane";
    node.dataset.pane = item.id;
    node.innerHTML = `<div class="reading-pane-tools"></div><div class="pane-view">
      <div id="reading-${item.id}" class="reading-pane-body" role="tabpanel" tabindex="0"></div></div>`;
    nodes.set(item.id,node);
    details.set(item.id, createDetails(node, {
      load, save, mount:mountDetail, onError,
      remember:trigger => remember(item,trigger),
      restore:anchor => restore(item,anchor)
    }));
    return node;
  }

  function draw(focus) {
    const anchors = new Map(panes().filter(item => region(item)?.isConnected).map(item => [item,remember(item)]));
    layout.classList.toggle("split", panes().length > 1);
    layout.replaceChildren(...rows.map(row => {
      const node = document.createElement("div");
      node.className = "reading-row";
      node.append(...row.map(item => nodes.get(item.id) ?? makePane(item)));
      return node;
    }));
    for (const item of panes()) {
      tools(item);
      if (item.id !== primary && !region(item).hasChildNodes()) void render(item,tab(item).scroll,tab(item).anchor);
      else restore(item, anchors.get(item));
    }
    save();
    if (focus) {
      const button = nodes.get(focus.id).querySelector("[data-panel-menu]");
      button.focus({preventScroll:true});
      button.scrollIntoView({block:"nearest",inline:"nearest"});
    }
  }

  function mountContent(item, route) {
    const body = region(item), entry = tab(item);
    selection.mount(body,route);
    if (route.kind === "chapter" && body.querySelector(".passage")) {
      const toggle = document.createElement("label");
      toggle.className = "continuous";
      toggle.innerHTML = `<input type="checkbox" data-continuous ${entry.continuous ? "checked" : ""}> ${text().continuous}`;
      body.querySelector(".edition-switcher,.edition-line").after(toggle);
      toggle.onchange = event => {
        const anchor = remember(item);
        const verse = anchor.id && document.getElementById(anchor.id);
        const chapter = Number(verse?.closest(".passage")?.dataset.chapter) || route.chapter;
        entry.continuous = event.target.checked;
        const url = pathFor({...route,chapter});
        anchor.id = anchor.id?.replace(/c\d+-v(\d+)$/, "v$1");
        entry.url = url;
        save();
        if (item.id === primary) openPrimary(url,{anchor,replace:true});
        else void render(item,anchor.pixels,anchor);
      };
    }
    const detail = details.get(item.id);
    if (entry.detail && !detail.panel) {
      const target = parseRoute(entry.detail);
      // Restore the dock geometry before restoring a verse in a narrower column.
      if (entry.edge !== "floating") body.parentElement.dataset.edge = entry.edge ?? "bottom";
      void detail.show(entry,{...target,locale}).catch(error => {
        detail.remove();
        onError(error);
      });
    }
    tools(item);
    save();
  }

  function jump(item,url,offset) {
    const prefix = item.id === primary ? "" : "pane-" + item.id + "-";
    const route = parseRoute(url);
    const anchor = fragment(url);
    const target = anchor ? document.getElementById(prefix + anchor) :
      tab(item).continuous && route.kind === "chapter" && route.chapter > 1 ?
        region(item).querySelector(`.passage[data-chapter="${route.chapter}"]`) : null;
    if (anchor && target) target.classList.add("pane-fragment");
    if (offset == null && target) {
      scroller(item).scrollBy(0,target.getBoundingClientRect().top - viewport(item).top);
    } else scroller(item).scrollTo(0,offset ?? 0);
  }

  async function render(item, offset, anchor) {
    const body = region(item);
    const entry = tab(item), url = entry.url;
    const route = parseRoute(url);
    const ticket = Symbol();
    body.request = ticket;
    body.setAttribute("aria-busy","true");
    const finishSearch = beginSearchActivity(body, route?.kind === "search" && route.q ? catalog[route.locale].searchSearching : "");
    const activity = beginContinuousActivity(body,body.mountedRoute,route,entry.continuous,catalog[route.locale]);
    try {
      const data = await load(route,entry.continuous,activity.bounds);
      if (ticket !== body.request || !pane(item.id) || !body.isConnected) return;
      if (body.contains(document.activeElement)) body.focus({preventScroll:true});
      entry.title = data.title;
      body.innerHTML = `<div class="page"><div class="crumbs">${(data.crumbs ?? []).join('<span aria-hidden="true">/</span>')}</div>
        <h1>${esc(data.title)}</h1><div data-body>${data.body}</div></div>`;
      scopeIds(body, "pane-" + item.id);
      body.mountedRoute = route;
      mountContent(item,route);
      mountPage(body,route);
      if (anchor) restore(item,anchor);
      else jump(item,url,offset);
    } catch (error) {
      if (ticket !== body.request || !pane(item.id) || !body.isConnected) return;
      const alert = document.createElement("div");
      alert.setAttribute("role","alert");
      alert.innerHTML = `<p>${esc(text().dataError)}</p><button type="button">${esc(text().retry)}</button>`;
      alert.querySelector("button").onclick = () => {
        alert.remove();
        void render(item,offset,anchor);
      };
      body.prepend(alert);
      console.error("Didaske reading pane",error?.message);
    } finally {
      activity.finish();
      finishSearch();
      if (ticket === body.request) body.removeAttribute("aria-busy");
    }
  }
  function go(id,url) {
    const item = pane(id);
    if (!item || id === primary) return false;
    const route = parseRoute(url);
    if (!route || route.kind === "application" || /^#(?:add=|tag-editor$)/.test(new URL(url, location.href).hash)) return false;
    const entry = tab(item);
    (entry.back ??= []).push({url:entry.url,scroll:position(item)});
    entry.url = localUrl(url);
    entry.scroll = 0;
    save();
    void render(item);
    return true;
  }

  function switchTab(item, index, closing = false) {
    const old = tab(item);
    old.anchor = remember(item);
    old.scroll = position(item);
    details.get(item.id).remove();
    if (closing) item.tabs.splice(item.index,1);
    item.index = Math.min(index,item.tabs.length-1);
    const entry = tab(item);
    entry.url = localUrl(entry.url);
    save();
    if (item.id === primary) openPrimary(entry.url,{switching:true,offset:entry.scroll,anchor:entry.anchor,replace:closing});
    else void render(item,entry.scroll,entry.anchor).then(() => {
      nodes.get(item.id)?.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});
    });
  }

  function close(item) {
    remove(item);
    nodes.delete(item.id);
    details.get(item.id).remove();
    details.delete(item.id);
    draw(main());
  }
  function place(item, beside, edge) {
    const rowIndex = rows.findIndex(row => row.includes(beside));
    if (edge === "top" || edge === "bottom") {
      rows.splice(rowIndex + Number(edge === "bottom"), 0, [item]);
    } else {
      const row = rows[rowIndex];
      row.splice(row.indexOf(beside) + Number(edge === "right"), 0, item);
    }
  }

  function remove(item) {
    rows = rows.map(row => row.filter(other => other !== item)).filter(row => row.length);
  }

  function choose(anchor) {
    selected = pane(anchor.closest("[data-pane]")?.dataset.pane ?? primary);
    const t = text(), item = selected;
    const choices = [
      ["current", t.currentPage], ["catalog", t.catalog], ["literature", t.literature], ["search", t.search]
    ].filter(([value]) => value !== "current" || (parseRoute(urlOf(item)).kind !== "application"));
    const options = choices.map(([value, name]) => `<option value="${value}">${esc(name)}</option>`).join("");
    const edges = directions.map(edge => `<option value="${edge}"${edge === "right" ? " selected" : ""}>${esc(t[edge])}</option>`).join("");
    const destinations = rows.flatMap((row, r) => row.map((other, c) => other === item ? "" :
      `<option value="${other.id}">${r + 1}.${c + 1} · ${esc(label(other))}</option>`)).join("");
    dialog.innerHTML = `<h2 id="panel-menu-title">${esc(t.panels)}</h2>
      <form data-panel-action="add">
        <label>${esc(t.panelContent)}<select name="content">${options}</select></label>
        <label>${esc(t.panelPlacement)}<select name="placement">${edges}</select></label>
        <button data-add-panel>${esc(t.addPanel)}</button>
        <button type="button" data-panel-open${choices[0][0] === "current" ? " disabled" : ""}>${esc(t.openHere)}</button>
      </form>
      ${destinations ? `<form data-panel-action="move">
        <label>${esc(t.relativeTo)}<select name="destination">${destinations}</select></label>
        <label>${esc(t.panelPlacement)}<select name="direction">${edges}</select></label>
        <button data-move-panel>${esc(t.movePanel)}</button>
      </form>` : ""}
      <div class="actions">
        ${item.id === primary ? "" : `<button type="button" data-panel-remove>${esc(t.closePanel)}</button>`}
        <button type="button" data-panel-dismiss>${esc(t.panelDone)}</button>
      </div>`;
    dialog.showModal();
  }
  function contentUrl(kind, item) {
    return kind === "current" ? localUrl(urlOf(item)) : pathFor({kind, locale});
  }

  dialog.addEventListener("submit", event => {
    event.preventDefault();
    const values = new FormData(event.target);
    const item = selected;
    dialog.close();
    if (event.target.dataset.panelAction === "move") {
      const destination = pane(values.get("destination"));
      remove(item);
      place(item, destination, values.get("direction"));
      draw(item);
    } else {
      const kind = values.get("content");
      const added = newPane(crypto.randomUUID(),contentUrl(kind,item));
      place(added, item, values.get("placement"));
      draw(added);
    }
  });
  dialog.addEventListener("click", event => {
    if (outside(event) || event.target.hasAttribute("data-panel-dismiss")) dialog.close();
    if (event.target.hasAttribute("data-panel-remove")) {
      dialog.close();
      close(selected);
    }
    if (event.target.hasAttribute("data-panel-open")) {
      const kind = dialog.querySelector("[name=content]").value;
      if (kind === "current") return;
      const url = contentUrl(kind, selected);
      dialog.close();
      if (!go(selected.id, url)) openPrimary(url);
    }
  });
  dialog.addEventListener("change", event => {
    const open = dialog.querySelector("[data-panel-open]");
    if (open && event.target.name === "content") open.disabled = event.target.value === "current";
  });

  layout.addEventListener("keydown",event => {
    const button = event.target.closest("[data-tab]");
    if (!button || !["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
    event.preventDefault();
    const item = pane(button.closest("[data-pane]").dataset.pane);
    const n = item.tabs.length;
    const index = {ArrowLeft:(item.index+n-1)%n, ArrowRight:(item.index+1)%n, Home:0, End:n-1}[event.key];
    if (index !== item.index) switchTab(item,index);
  });
  layout.addEventListener("click", event => {
    const button = event.target.closest(".reading-pane-tools button");
    if (!button) return;
    const item = pane(button.closest("[data-pane]").dataset.pane);
    if (button.hasAttribute("data-panel-menu")) choose(button);
    if (button.hasAttribute("data-new-tab")) {
      const current = tab(item);
      const entry = newTab(current.url);
      if (!current.continuous) entry.anchor = remember(item);
      item.tabs.push(entry);
      switchTab(item,item.tabs.length-1);
    }
    if (button.hasAttribute("data-close-tab")) switchTab(item,item.index,true);
    if (button.hasAttribute("data-tab") && item.index !== Number(button.dataset.tab)) switchTab(item,Number(button.dataset.tab));
    if (button.hasAttribute("data-pane-back")) {
      const entry = tab(item).back.pop();
      Object.assign(tab(item),entry);
      void render(item,entry.scroll);
      save();
    }
  });
  document.body.append(dialog);

  return {
    go, position,
    current:() => tab(main()),
    anchor:() => remember(main()),
    select(id) {
      const item = main(), index = item.tabs.findIndex(entry => entry.id === id);
      if (index < 0 || item.index === index) return false;
      tab(item).anchor = remember(item);
      tab(item).scroll = position();
      details.get(primary).remove();
      item.index = index;
      return true;
    },
    show(route,anchor) {
      const item = pane(anchor.closest("[data-pane]")?.dataset.pane ?? primary);
      return details.get(item.id).show(tab(item),route,anchor);
    },
    closeDetail(anchor) {
      const item = pane(anchor.closest("[data-pane]").dataset.pane);
      details.get(item.id).close(tab(item));
    },
    escape(event) {
      const id = event.target.closest("[data-pane]")?.dataset.pane ?? primary;
      if (details.get(id)?.panel && !document.querySelector("dialog[open]")) details.get(id).close(tab(pane(id)));
    },
    restore(offset,anchor) {
      if (anchor) restore(main(),anchor);
      else jump(main(),location.href,offset);
    },
    mount(route,data) {
      const oldLocale = locale;
      locale = route.locale;
      const reader = app.querySelector("#reader");
      const content = [reader.querySelector(":scope > main"),reader.querySelector(":scope > footer")];
      const entry = tab(main());
      if (entry.url !== localUrl(location.href)) delete entry.anchor;
      Object.assign(entry, {title:data.title,url:localUrl(location.href)});
      reader.append(layout);
      if (!oldLocale) draw();
      reader.querySelector("header nav").append(selection.tools);
      region(main()).replaceChildren(...content);
      if (oldLocale && locale !== oldLocale) {
        for (const item of panes()) {
          const entry = tab(item);
          details.get(item.id).remove();
          if (item.id !== primary) {
            entry.url = localUrl(entry.url);
            void render(item,position(item));
          }
        }
      }
      mountContent(main(),route);
      selection.refresh();
    }
  };
}
