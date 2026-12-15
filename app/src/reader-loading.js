import { parseRoute, pathFor } from "./routes.js";
import { words } from "./greek.js";

// Activity belongs to one reading region; an old request cannot remove a new
// request's indicators. Nothing is persisted in the page model or static HTML.
const active = new WeakMap();

export function beginContinuousActivity(root, previous, target, enabled, t) {
  active.get(root)?.finish();
  if (!enabled || target?.kind !== "chapter") return {bounds() {}, finish() {}};
  const body = root.querySelector("[data-body]") ?? root;
  const matching = previous?.kind === "chapter" && previous.source === target.source &&
    previous.book === target.book;
  const passages = body.querySelectorAll(".passage");
  const passage = matching && passages.length === 1 &&
    Number(passages[0].dataset.chapter) === target.chapter ? passages[0] : null;
  let markers = [];
  function clear() {
    for (const marker of markers) marker.remove();
    markers = [];
  }
  function marker(direction, label) {
    const node = document.createElement("div");
    node.className = "reader-skeleton continuous-placeholder";
    node.dataset.continuousLoading = direction;
    node.setAttribute("role", "status");
    node.setAttribute("aria-label", label);
    markers.push(node);
    return node;
  }
  function bounds(before, after) {
    if (active.get(root) !== activity || !passage?.isConnected) return;
    clear();
    if (before) passage.before(marker("before", t.loadingPreviousChapters));
    if (after) passage.after(marker("after", t.loadingNextChapters));
  }
  const activity = {
    bounds,
    finish() {
      clear();
      if (active.get(root) === activity) active.delete(root);
    }
  };
  active.set(root, activity);
  if (passage) {
    // The chapter pager already knows the exact available neighbors, including
    // editions with gaps. Confirm these boundaries with the live chapter list.
    const neighbors = [...body.querySelectorAll(".pager a[href]")]
      .map(a => parseRoute(a.getAttribute("href"))).filter(r =>
        r?.kind === "chapter" && r.source === target.source && r.book === target.book);
    bounds(neighbors.some(r => r.chapter < target.chapter), neighbors.some(r => r.chapter > target.chapter));
  } else {
    body.prepend(marker("book", t.loadingChapters));
  }
  return activity;
}

// Observe the existing query instead of adding another query or changing the
// order of chapter rendering, fragment IDs, or the scroll restoration contract.
export function observeChapterBounds(read, route, onBounds) {
  return async (name, params) => {
    const rows = await read(name, params);
    if (name === "chapters" && params[0] === route.source) {
      onBounds(rows.some(r => r.chapter < route.chapter), rows.some(r => r.chapter > route.chapter));
    }
    return rows;
  };
}

// Keep the exact scripture DOM (including punctuation, editorial styles and
// note links). Build word units only in the live reader, not in every static
// page, so the existing publication size budget is preserved.
function annotationElements(row) {
  if (row.dataset.greekSource!=="F35-GRC") return [...row.children];
  if (!row.dataset.wordsPrepared) {
    const walker=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
    const nodes=[];
    while (walker.nextNode()) {
      const node=walker.currentNode;
      if (!node.parentElement.closest("sup a[data-detail]")) nodes.push(node);
    }
    for (const node of nodes) {
      const text=node.data, selected=words(text);
      if (!selected.length) continue;
      const fragment=document.createDocumentFragment();
      let end=0;
      for (const word of selected) {
        const i=text.indexOf(word,end);
        fragment.append(text.slice(end,i));
        const span=document.createElement("span");
        span.dataset.f35Word="";
        span.textContent=word;
        fragment.append(span);
        end=i+word.length;
      }
      fragment.append(text.slice(end));
      node.replaceWith(fragment);
    }
    row.dataset.wordsPrepared="true";
  }
  return [...row.querySelectorAll("[data-f35-word]")].map(word=>
    word.parentElement.classList.contains("unit") ? word.parentElement : word);
}

function familyDictionaryLink(element,reading,locale) {
  const original=element.classList.contains("unit") ? element.lastElementChild : element;
  if (reading.source?.strong) original.title="G"+reading.source.strong;
  if (!reading.dictionaryKey || original.tagName==="A") return;
  const link=document.createElement("a");
  link.href=pathFor({kind:"entry",locale,key:reading.dictionaryKey});
  link.dataset.detail="";
  link.dataset.f35Word="";
  link.className="token";
  link.title=original.title;
  link.textContent=original.textContent;
  original.replaceWith(link);
}

function wordUnit(element) {
  if (element.classList.contains("unit")) return element;
  const unit = document.createElement("span");
  unit.className = "unit";
  element.before(unit);
  unit.append(document.createElement("span"), element);
  return unit;
}

export function setAnnotationPlaceholders(row, count) {
  const elements=annotationElements(row);
  if (!elements.length) return;
  row.setAttribute("aria-busy", "true");
  for (const element of elements) {
    const unit = wordUnit(element);
    unit.firstElementChild.replaceChildren(...Array.from({length:count}, () => {
      const skeleton = document.createElement("span");
      skeleton.className = "reader-skeleton annotation-placeholder";
      skeleton.setAttribute("aria-hidden", "true");
      return skeleton;
    }));
  }
}

export function clearAnnotations(row, pendingOnly = false) {
  row.removeAttribute("aria-busy");
  for (const unit of row.dataset.greekSource==="F35-GRC" ? row.querySelectorAll(".unit") : [...row.children]) {
    if (unit.classList.contains("unit") &&
        (!pendingOnly || unit.querySelector(".annotation-placeholder"))) {
      unit.replaceWith(unit.lastElementChild);
    }
  }
}

export function renderAnnotations(row, readings, columns, annotation, locale="pl") {
  const elements = annotationElements(row);
  const family=row.dataset.greekSource==="F35-GRC";
  if (elements.length !== readings.length || (family && elements.some((element,i)=>element.textContent!==readings[i].greek))) {
    clearAnnotations(row, true);
    return;
  }
  elements.forEach((element, index) => {
    const unit = wordUnit(element);
    if (family) familyDictionaryLink(unit,readings[index],locale);
    unit.firstElementChild.replaceChildren(...columns.map(column => annotation(readings[index], column)));
  });
  row.removeAttribute("aria-busy");
}
