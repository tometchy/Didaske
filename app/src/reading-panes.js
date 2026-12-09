import { catalog } from "./i18n/index.js";
import { localized, parseRoute, pathFor } from "./routes.js";
import { esc } from "./views/html.js";

const storageKey = "didaske-reading-panes";
const primary = "main";
const directions = ["left", "right", "top", "bottom"];
const initialRows = () => [[{id: primary}]];

function readRows() {
  try {
    const rows = JSON.parse(sessionStorage.getItem(storageKey));
    if (rows?.flat().some(pane => pane.id === primary)) return rows;
  } catch { /* The reader can run without session storage. */ }
  return initialRows();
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

export function createReadingPanes(app, { load, mountPage, detailHtml, beforeLayout, afterLayout, takeDock, openPrimary }) {
  let rows = readRows();
  let locale, selected;
  let nextId = Date.now();
  const nodes = new Map([[primary, app]]);
  const content = new Map();
  const layout = document.createElement("div");
  layout.className = "reading-layout";
  const dialog = document.createElement("dialog");
  dialog.id = "panel-menu";
  dialog.className = "detail-panel panel-menu";
  dialog.setAttribute("aria-labelledby", "panel-menu-title");

  const panes = () => rows.flat();
  const pane = id => panes().find(item => item.id === id);
  const study = () => panes().find(item => item.detail);
  const active = () => layout.isConnected;
  const text = () => catalog[locale];
  const urlOf = item => item.id === primary ? location.href : item.url;
  const localUrl = url => {
    const route = parseRoute(url);
    const target = localized(route, locale);
    return target.includes("#") ? target : target + new URL(url, location.href).hash;
  };
  function save() {
    try { sessionStorage.setItem(storageKey, JSON.stringify(rows)); }
    catch { /* Keep the current layout in memory. */ }
  }
  function scrollOf(item) {
    return content.get(item.id)?.scrollTop ?? item.scroll ?? 0;
  }
  window.addEventListener("pagehide", () => {
    for (const item of panes()) if (item.id !== primary) item.scroll = scrollOf(item);
    save();
  });

  function menuButton() {
    return `<button type="button" class="panel-menu-button" data-panel-menu aria-haspopup="dialog">${esc(text().panels)} <span aria-hidden="true">▾</span></button>`;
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

  function placeStudy(item, edge, where = primary) {
    const origin = pane(where) ?? pane(primary);
    const row = rows.find(row => row.includes(origin));
    const anchor = {left: row[0], right: row.at(-1), top: rows[0][0], bottom: rows.at(-1)[0]}[edge];
    place(item, anchor, edge);
  }

  function label(item) {
    if (item.detail) return text().studyPanel;
    if (item.id === primary) return text().mainPanel;
    const route = parseRoute(item.url);
    return item.title ?? [route.source, text()[route.kind] ?? text().panels].filter(Boolean).join(" · ");
  }

  function makePane(item) {
    const node = document.createElement("section");
    node.className = "reading-pane";
    node.dataset.pane = item.id;
    node.setAttribute("aria-label", label(item));
    const toolbar = document.createElement("div");
    toolbar.className = "reading-pane-tools";
    toolbar.innerHTML = menuButton() + `<button type="button" data-pane-back hidden>${esc(text().panelBack)}</button>`;
    const region = document.createElement("div");
    region.className = item.detail ? "detail-panel reading-pane-body" : "reading-pane-body";
    if (item.detail) region.dataset.workspaceDetail = "";
    region.tabIndex = 0;
    node.append(toolbar, region);
    nodes.set(item.id, node);
    content.set(item.id, region);
    return node;
  }

  function draw(focus) {
    const anchor = beforeLayout();
    if (!active() && panes().length > 1) {
      const dock = takeDock();
      if (dock && study()) Object.assign(study(), {url: pathFor(dock.route), scroll: dock.scroll});
      else if (dock) placeStudy({id: String(nextId++), detail: true, url: pathFor(dock.route), scroll: dock.scroll}, dock.edge);
    }
    const positions = new Map(panes().map(item => [item.id, content.get(item.id)?.scrollTop ?? item.scroll]));
    if (panes().length === 1) {
      if (active()) {
        layout.before(app);
        layout.remove();
        layout.replaceChildren();
      }
      delete app.dataset.pane;
    } else {
      if (!active()) app.before(layout);
      app.dataset.pane = primary;
      layout.replaceChildren(...rows.map(row => {
        const node = document.createElement("div");
        node.className = "reading-row";
        node.append(...row.map(item => nodes.get(item.id) ?? makePane(item)));
        return node;
      }));
      for (const item of panes()) {
        const region = content.get(item.id);
        if (!region) continue;
        if (!region.hasChildNodes()) void render(item, positions.get(item.id), true);
        else region.scrollTop = positions.get(item.id);
      }
    }
    save();
    afterLayout(anchor);
    if (focus) {
      const button = nodes.get(focus.id)?.querySelector("[data-panel-menu]");
      button?.focus({preventScroll: true});
      if (active()) button?.scrollIntoView({block: "nearest", inline: "nearest"});
    }
  }

  async function render(item, offset, keepFocus = false) {
    const region = content.get(item.id);
    const url = item.url;
    const route = url && parseRoute(url);
    if (!route) {
      region.innerHTML = `<h2>${esc(text().studyPanel)}</h2><p>${esc(text().studyEmpty)}</p>`;
      return;
    }
    const ticket = Symbol();
    region.request = ticket;
    region.setAttribute("aria-busy", "true");
    try {
      const data = await load(route);
      if (ticket !== region.request || !pane(item.id)) return;
      const back = nodes.get(item.id).querySelector("[data-pane-back]");
      if (!keepFocus && region.contains(document.activeElement)) region.focus({preventScroll: true});
      back.hidden = !item.back?.length;
      item.title = data.title;
      nodes.get(item.id).setAttribute("aria-label", label(item));
      region.innerHTML = item.detail ? detailHtml(route, data) :
        `<div class="page"><div class="crumbs">${(data.crumbs ?? []).join('<span aria-hidden="true">/</span>')}</div>
        <h1>${esc(data.title)}</h1><div data-body>${data.body}</div></div>`;
      scopeIds(region, "pane-" + item.id);
      mountPage(region, route, item.detail);
      region.scrollTop = offset ?? 0;
      const target = document.getElementById("pane-" + item.id + "-" + fragment(url));
      if (target) {
        target.classList.add("pane-fragment");
        if (offset == null) region.scrollTop += target.getBoundingClientRect().top - region.getBoundingClientRect().top;
      }
    } catch (error) {
      if (ticket !== region.request || !pane(item.id)) return;
      const alert = document.createElement("div");
      alert.setAttribute("role", "alert");
      alert.innerHTML = `<p>${esc(text().dataError)}</p><button type="button">${esc(text().retry)}</button>`;
      alert.querySelector("button").onclick = () => {
        alert.remove();
        void render(item, offset, keepFocus);
      };
      region.prepend(alert);
      console.error("Didaske reading pane", error?.message);
    } finally {
      if (ticket === region.request) region.removeAttribute("aria-busy");
    }
  }

  function go(id, url) {
    const item = pane(id);
    if (!item || item.detail || id === primary) return false;
    const route = parseRoute(url);
    if (!route || route.kind === "application" || /^#(?:add=|tag-editor$)/.test(new URL(url, location.href).hash)) return false;
    (item.back ??= []).push({url: item.url, scroll: scrollOf(item)});
    item.url = localUrl(url);
    item.scroll = 0;
    save();
    void render(item);
    return true;
  }

  function addStudy(route, edge, where = primary) {
    let item = study();
    if (item) remove(item);
    else item = {id: String(nextId++), detail: true};
    item.url = pathFor(route);
    item.scroll = 0;
    placeStudy(item, edge, where);
    const alreadyRendered = content.get(item.id)?.hasChildNodes();
    draw(item);
    if (alreadyRendered) void render(item);
  }

  function close(item) {
    remove(item);
    nodes.delete(item.id);
    content.delete(item.id);
    draw(pane(primary));
  }

  function choose(anchor) {
    selected = pane(anchor.closest("[data-pane]")?.dataset.pane ?? primary);
    const t = text(), item = selected;
    const choices = [
      ["current", t.currentPage], ["catalog", t.catalog], ["literature", t.literature], ["search", t.search],
      ...(!study() && !item.detail ? [["study", t.studyPanel]] : [])
    ].filter(([value]) => value !== "current" || (!item.detail && parseRoute(urlOf(item)).kind !== "application"));
    const options = choices.map(([value, name]) => `<option value="${value}">${esc(name)}</option>`).join("");
    const edges = directions.map(edge => `<option value="${edge}"${edge === "right" ? " selected" : ""}>${esc(t[edge])}</option>`).join("");
    const destinations = rows.flatMap((row, r) => row.map((other, c) => other === item ? "" :
      `<option value="${other.id}">${r + 1}.${c + 1} · ${esc(label(other))}</option>`)).join("");
    dialog.innerHTML = `<h2 id="panel-menu-title">${esc(t.panels)}</h2>
      <form data-panel-action="add">
        <label>${esc(t.panelContent)}<select name="content">${options}</select></label>
        <label>${esc(t.panelPlacement)}<select name="placement">${edges}</select></label>
        <button data-add-panel>${esc(t.addPanel)}</button>
        ${item.detail ? "" : `<button type="button" data-panel-open${choices[0][0] === "current" ? " disabled" : ""}>${esc(t.openHere)}</button>`}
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
      if (kind === "study" && study()) return;
      const added = {id: String(nextId++), url: kind === "study" ? null : contentUrl(kind, item)};
      if (kind === "study") added.detail = true;
      place(added, item, values.get("placement"));
      draw(added);
    }
  });
  dialog.addEventListener("click", event => {
    if (event.target.hasAttribute("data-panel-dismiss")) dialog.close();
    if (event.target.hasAttribute("data-panel-remove")) {
      dialog.close();
      close(selected);
    }
    if (event.target.hasAttribute("data-panel-open")) {
      const kind = dialog.querySelector("[name=content]").value;
      if (kind === "study" || kind === "current") return;
      const url = contentUrl(kind, selected);
      dialog.close();
      if (!go(selected.id, url)) openPrimary(url);
    }
  });
  dialog.addEventListener("change", event => {
    const open = dialog.querySelector("[data-panel-open]");
    if (open && event.target.name === "content") open.disabled = ["current", "study"].includes(event.target.value);
  });

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-panel-menu], [data-pane-back]");
    if (!button) return;
    if (button.hasAttribute("data-panel-menu")) choose(button);
    else {
      const item = pane(button.closest("[data-pane]").dataset.pane);
      const entry = item.back.pop();
      if (!entry) return;
      Object.assign(item, entry);
      void render(item, entry.scroll);
      save();
    }
  });
  document.body.append(dialog);

  return {
    active, go, addStudy, study,
    updateStudy(route) {
      const item = study();
      item.url = pathFor(route);
      item.scroll = 0;
      save();
      return render(item);
    },
    closeStudy: () => close(study()),
    mount(route) {
      const oldLocale = locale;
      locale = route.locale;
      const tools = app.querySelector("header .tools");
      if (tools && !tools.querySelector("[data-panel-menu]")) tools.insertAdjacentHTML("afterbegin", menuButton());
      if (!oldLocale && panes().length > 1) draw();
      if (oldLocale && oldLocale !== locale) {
        for (const item of panes().filter(item => item.id !== primary)) {
          if (item.url) item.url = localUrl(item.url);
          nodes.get(item.id).querySelector("[data-panel-menu]").outerHTML = menuButton();
          nodes.get(item.id).querySelector("[data-pane-back]").textContent = text().panelBack;
          void render(item, scrollOf(item), true);
        }
        save();
      }
    }
  };
}
