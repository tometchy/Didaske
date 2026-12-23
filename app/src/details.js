import { catalog } from "./i18n/index.js";
import { parseRoute, pathFor } from "./routes.js";
import { esc } from "./views/html.js";

const paths = {
  full:"M14 4h6v6m0-6L10 14m0-9H5v14h14v-5",
  close:"M6 6l12 12M6 18L18 6",
  undock:"M6 17H3V3h14v3M9 9h12v12H9z",
  left:"M3 4h18v16H3zM9 4v16", right:"M3 4h18v16H3zM15 4v16",
  top:"M3 4h18v16H3zM3 10h18", bottom:"M3 4h18v16H3zM3 14h18",
  back:"M10 5l-7 7 7 7M3 12h12a5 5 0 0 1 5 5v2",
  previous:"M15 5l-7 7 7 7", next:"M9 5l7 7-7 7",
  smaller:"M5 12h14", larger:"M5 12h14M12 5v14"
};
const icon = name => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const label = text => `title="${esc(text)}" aria-label="${esc(text)}"`;

function fill(panel, route, data, edge) {
  const t = catalog[route.locale];
  const floating = edge === "floating";
  const direction = floating ? "bottom" : edge;
  panel.innerHTML = `<div class="detail-scroll" tabindex="0"><h2 aria-live="polite">${esc(data.title)}</h2>
      <div class="panel-content">${data.body}</div></div>
    <div class="detail-tools">
      <a data-full href="${esc(pathFor(route))}" ${label(t.open)}>${icon("full")}</a>
      <label class="edge-picker" title="${esc(t.dock)}">${icon(direction)}
        <select data-edge-select aria-label="${esc(t.dock)}">
          ${floating ? `<option value="">${esc(t.dock)}</option>` : ""}
          ${["left","right","top","bottom"].map(e=>`<option value="${e}"${e===edge ? " selected" : ""}>${esc(t[e])}</option>`).join("")}
        </select></label>
      ${floating ? "" : `<button data-undock ${label(t.undock)}>${icon("undock")}</button>`}
      <button type="button" data-detail-size="-1" ${label(t.smallerDetail)}>${icon("smaller")}</button>
      <button type="button" data-detail-size="1" ${label(t.largerDetail)}>${icon("larger")}</button>
      <button data-close ${label(t.close)}>${icon("close")}</button>
    </div>`;
  panel.setAttribute("aria-label",data.title);
  const links = document.createDocumentFragment();
  function move(a, key) {
    if (!a) return;
    a.setAttribute("aria-label", t[key]);
    a.title = t[key];
    a.innerHTML = icon(key);
    links.append(a);
  }
  const body = panel.querySelector(".panel-content");
  move(body.querySelector(':scope > a[href*="#"]:not([data-detail])'), "back");
  const pager = body.querySelector(":scope > .pager");
  for (const a of pager?.querySelectorAll("a") ?? []) {
    a.dataset.detail = "";
    move(a, a.textContent === t.next ? "next" : "previous");
  }
  pager?.remove();
  panel.querySelector(".detail-tools").prepend(links);
  body.parentElement.scrollTop = 0;
  return body;
}

export function outside(event) {
  if (!(event.target instanceof HTMLDialogElement)) return false;
  const r = event.target.getBoundingClientRect();
  return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
}

// Each visible pane owns a single surface. The tab keeps its placement even after closing.
export function createDetails(pane, {load, mount, save, remember, restore, onError}) {
  let version = 0, trigger, panel;
  // Follow lexical links inside one magnifier without changing passage history.
  const trail = [];
  const view = pane.querySelector(".pane-view");

  function remove() {
    version++;
    if (panel?.open) panel.close();
    panel?.remove();
    panel = null;
    delete view.dataset.edge;
    view.style.removeProperty("--detail-width");
    view.style.removeProperty("--detail-size-height");
  }
  // Keep independent horizontal, vertical and detached sizes on each tab.
  function sizeKey(tab) {
    return tab.edge === "floating" ? "floating" : ["left","right"].includes(tab.edge) ? "horizontal" : "vertical";
  }
  function applySize(tab) {
    const percent = key=>Number.isFinite(tab.sizes?.[key]) ? Math.min(80,Math.max(20,tab.sizes[key])) + "%" : "";
    view.style.setProperty("--detail-width",percent("horizontal"));
    view.style.setProperty("--detail-size-height",percent("vertical"));
    if (panel?.tagName === "DIALOG") {
      const floating = tab.sizes?.floating;
      const dimension = key=>Number.isFinite(floating?.[key]) ? Math.min(95,Math.max(20,floating[key])) + "%" : "";
      panel.style.setProperty("--floating-size",dimension("width"));
      panel.style.setProperty("--floating-height",dimension("height"));
    }
  }
  function resize(tab, step) {
    const bounds = view.getBoundingClientRect(), box = panel.getBoundingClientRect();
    const preferred = sizeKey(tab);
    const key = preferred === "horizontal" && bounds.width <= 239 ? "vertical" : preferred;
    const actual = key === "horizontal" ? box.width/bounds.width*100 :
      key === "vertical" ? box.height/bounds.height*100 : box.width/innerWidth*100;
    const previous = tab.sizes?.[key] ?? actual;
    const clamp = (value,max=80) => Math.min(max,Math.max(20,Math.round(value)));
    const size = key === "floating" ? {
      width:clamp(box.width/innerWidth*100 + step*8,95),
      height:clamp(box.height/innerHeight*100 + step*8,80)
    } : clamp(previous + step*8);
    const readingAnchor = key === "horizontal" || tab.edge === "top" ? remember(trigger) : null;
    tab.sizes = {...tab.sizes,[key]:size};
    applySize(tab);
    restore(readingAnchor);
    save();
  }
  function focusReader() {
    (trigger?.isConnected ? trigger : pane.querySelector(".reading-pane-body")).focus({preventScroll:true});
  }
  function close(tab) {
    const readingAnchor = view.dataset.edge && view.dataset.edge !== "bottom" ? remember(trigger) : null;
    trail.length = 0;
    delete tab.detail;
    remove();
    restore(readingAnchor);
    save();
    focusReader();
  }
  async function show(tab, route, anchor) {
    if (anchor && !panel?.contains(anchor)) trigger = anchor;
    const ticket = ++version;
    const data = await load(route);
    if (ticket !== version || !pane.isConnected) return;
    const edge = tab.edge ?? "bottom", floating = edge === "floating";
    const refocus = panel?.contains(document.activeElement);
    const oldEdge = view.dataset.edge ?? "floating";
    const changesTrack = oldEdge !== edge && [oldEdge,edge].some(e=>["left","right","top"].includes(e));
    const readingAnchor = changesTrack ? remember(trigger) : null;
    let previous;
    if (anchor?.hasAttribute("data-family-back")) {
      previous = trail.pop();
    } else if (panel?.contains(anchor) && anchor.closest(".word-parts,.family-list,.family-forms")) {
      trail.push({url:tab.detail, scroll:panel.querySelector(".detail-scroll").scrollTop});
    } else if (anchor || !panel) {
      trail.length = 0;
    }
    if (!panel || floating !== (panel.tagName === "DIALOG")) {
      remove();
      panel = document.createElement(floating ? "dialog" : "aside");
      panel.className = "detail-panel magnifier";
      if (floating) panel.id = "detail-modal";
      else panel.id = pane.dataset.pane === "main" ? "dock" : "dock-" + pane.dataset.pane;
      panel.oncancel = event => { event.preventDefault(); close(tab); };
      panel.onclick = event => {
        if (outside(event)) {
          // A modal makes the passage inert. Resolve a new detail under the pointer
          // only after releasing the native focus trap. Other clicks just dismiss.
          panel.close();
          const link = document.elementFromPoint(event.clientX,event.clientY)?.closest("a[data-detail]");
          if (link && pane.contains(link)) void show(tab,parseRoute(link.href),link).catch(onError);
          else close(tab);
        } else if (event.target.closest("[data-close]")) close(tab);
        else if (event.target.closest("[data-undock]")) move("floating");
        else if (event.target.closest("[data-detail-size]")) resize(tab,Number(event.target.closest("[data-detail-size]").dataset.detailSize));
      };
      panel.onchange = event => {
        if (event.target.matches("[data-edge-select]") && event.target.value) move(event.target.value);
      };
      view.append(panel);
    }
    function move(edge) {
      tab.edge = edge;
      void show(tab,parseRoute(tab.detail)).catch(onError);
    }
    tab.detail = pathFor(route);
    if (!floating) view.dataset.edge = edge;
    applySize(tab);
    const body = fill(panel,route,data,edge);
    if (trail.length) {
      const back = document.createElement("a");
      back.href = trail.at(-1).url;
      back.dataset.detail = "";
      back.dataset.familyBack = "";
      back.title = catalog[route.locale].families.previous;
      back.setAttribute("aria-label",back.title);
      back.innerHTML = icon("previous");
      panel.querySelector(".detail-tools").prepend(back);
    }
    save();
    mount(body,route);
    if (floating && !panel.open) panel.showModal();
    if (previous) body.parentElement.scrollTop = previous.scroll;
    if (floating || refocus) panel.querySelector("[data-full]").focus({preventScroll:true});
    // The bottom dock keeps the existing line wrapping and scroll offset.
    // For an explicitly chosen side/top dock, retain the reading anchor.
    restore(readingAnchor);
  }
  return {show, close, remove, applySize, get panel() {return panel;}};
}

