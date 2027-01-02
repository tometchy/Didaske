import { pathFor, publicOrigin } from "./routes.js";
import { catalog } from "./i18n/index.js";
import { esc } from "./views/html.js";

export const verseId = ({source,book,chapter,verse}) => JSON.stringify([source,book,chapter,verse]);
export function readSelection(url) {
  try {
    const rows = JSON.parse(new URL(url,publicOrigin).searchParams.get("sel") ?? "[]");
    if (!Array.isArray(rows)) return new Set();
    return new Set(rows.filter(row => Array.isArray(row) && row.length === 4 &&
      row.slice(0,2).every(value => typeof value === "string" && value.length > 0 && value.length <= 60) &&
      row.slice(2).every(value => Number.isSafeInteger(value) && value > 0)).map(row=>JSON.stringify(row)));
  } catch { return new Set(); }
}
export function selectionUrl(url, ids) {
  const target = new URL(url,publicOrigin);
  if (ids.size) target.searchParams.set("sel",JSON.stringify([...ids].map(id=>JSON.parse(id))));
  else target.searchParams.delete("sel");
  return target.pathname + target.search + target.hash;
}

function* verseRanges(verses) {
  const chapters = new Map();
  for (const verse of verses) {
    const path = pathFor({...verse,kind:"chapter"});
    if (!chapters.has(path)) chapters.set(path, []);
    chapters.get(path).push(verse);
  }
  for (const [path, rows] of chapters) {
    rows.sort((a,b) => (a.sourceOrder ?? a.verse) - (b.sourceOrder ?? b.verse));
    for (let i = 0; i < rows.length;) {
      const start = i, first = rows[i];
      do {
        i++;
      } while (rows[i]?.verse === rows[i-1].verse + 1 &&
        (rows[i].label ?? String(rows[i].verse)) === String(rows[i].verse) &&
        (rows[i-1].label ?? String(rows[i-1].verse)) === String(rows[i-1].verse));
      const last = rows[i-1].label ?? rows[i-1].verse;
      const startLabel = first.label ?? first.verse;
      const range = i === start + 1 ? startLabel : startLabel + "–" + last;
      const url = new URL(path + "#v" + first.verse, publicOrigin);
      yield {first, range, url, rows: rows.slice(start, i)};
    }
  }
}

export function markdown(verses) {
  const blocks = [];
  for (const {first, range, url, rows} of verseRanges(verses)) {
    const lines = rows.map(row => `> ${row.label ?? row.verse}. ${row.text}`);
    blocks.push(`### [${first.name} ${first.chapter}:${range}](${url})\n\n${lines.join("\n")}`);
  }
  return blocks.join("\n\n");
}

export function whatsapp(verses) {
  const blocks = [];
  for (const {first, range, url, rows} of verseRanges(verses)) {
    const lines = rows.map(row => `${row.label ?? row.verse}. ${row.text}`);
    blocks.push(`*${first.name} ${first.chapter}:${range} (${first.source})*\n${lines.join("\n")}\n${url.href}`);
  }
  return blocks.join("\n\n");
}

export function createVerseSelection(onChange) {
  let selected = new Set(), rows = new Map(), region, route, url;
  const tools = document.createElement("div");
  tools.className = "selection-tools";

  function refresh() {
    tools.hidden = !selected.size;
    const t = catalog[route?.locale ?? document.documentElement.lang];
    const unavailable=[...selected].some(id=>!rows.has(id));
    tools.innerHTML = `<details class="share-verses"><summary>${t.shareVerses} (${selected.size})</summary>
      <div><button data-copy-link>${t.copyLink}</button><button data-copy-verses${unavailable?" disabled":""}>${t.copyVerses}</button><button data-copy-whatsapp${unavailable?" disabled":""}>${t.copyWhatsApp}</button></div></details>
      <button data-clear-verses title="${t.clearVerses}" aria-label="${t.clearVerses}">×</button>`;
    for (const number of region?.querySelectorAll("[data-selection]") ?? [])
      number.setAttribute("aria-pressed", selected.has(number.dataset.selection));
  }
  function change() {
    url = selectionUrl(url,selected);
    onChange(url);
    refresh();
  }
  tools.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-clear-verses")) {
      selected.clear();
      // A search result fragment is only a scroll anchor, not a second selection.
      change();
      return;
    }
    const t = catalog[route.locale];
    let value;
    if (button.hasAttribute("data-copy-link")) {
      value = new URL(selectionUrl(url,selected),publicOrigin).href;
    } else {
      const verses = [...selected].map(id=>rows.get(id)).filter(Boolean);
      if (button.hasAttribute("data-copy-whatsapp")) value = whatsapp(verses);
      else value = markdown(verses);
    }
    const label = button.dataset.copyLabel ?? button.textContent;
    try {
      await navigator.clipboard.writeText(value);
      button.dataset.copyLabel ??= label;
      clearTimeout(button.copyTimer);
      button.textContent = t.copied;
      button.copyTimer = setTimeout(() => { button.textContent = button.dataset.copyLabel; }, 1800);
    } catch {
      const dialog = document.createElement("dialog");
      dialog.className = "detail-panel";
      dialog.innerHTML = `<label>${t.copyFailed}<textarea readonly rows="8">${esc(value)}</textarea></label>
        <form method="dialog"><button>${t.close}</button></form>`;
      dialog.onclose = () => dialog.remove();
      dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
      document.body.append(dialog);
      dialog.showModal();
      dialog.querySelector("textarea").select();
    }
  });

  function mount(nextRegion, nextRoute, nextUrl, preserveMissing=false) {
    region = nextRegion; route = nextRoute; url = nextUrl;
    selected = readSelection(url); rows = new Map();
    // The compact reader no longer renders breadcrumb links. The edition
    // metadata retains the localized book name for both search and sharing.
    let name;
    try { name = JSON.parse(region.querySelector("[data-search-labels]")?.dataset.searchLabels ?? "{}").book; }
    catch { /* Older static documents may have no search metadata. */ }
    name ||= region.querySelector(".crumbs a:last-child")?.textContent.replace(/^List do /, "");
    for (const item of region.querySelectorAll(".verse-tools")) {
      const info = item.dataset.reference ? JSON.parse(item.dataset.reference) :
        {...route, name:name || route.book, chapter:Number(item.closest(".passage")?.dataset.chapter), verse:Number(item.dataset.anchor ?? item.firstElementChild.textContent),
          ...(item.dataset.anchor ? {label:item.firstElementChild.textContent,sourceOrder:Number(item.dataset.order)} : {})};
      if (!info.source || !info.book || !info.chapter || !info.verse) continue;
      const id = verseId(info);
      const content = item.nextElementSibling.cloneNode(true);
      content.querySelectorAll("sup,.gloss").forEach(marker => marker.remove());
      rows.set(id,{...info,locale:route.locale,kind:"chapter",text:content.textContent.trim()});
      const number = document.createElement("button");
      number.type = "button";
      number.className = "verse-number";
      number.textContent = item.firstElementChild.textContent;
      number.dataset.selection = id;
      number.setAttribute("aria-label", `${catalog[route.locale].selectVerse} ${info.book} ${info.chapter}:${info.label ?? info.verse}`);
      number.onclick = () => {
        if (!selected.delete(id)) selected.add(id);
        change();
      };
      item.firstElementChild.replaceWith(number);
      if (selected.has(id)) {
        const edition = item.closest("details[name=tag-edition]");
        if (edition) edition.open = true;
      }
    }
    // Never share stale clipboard text from another route or fabricated IDs.
    if(!preserveMissing)selected = new Set([...selected].filter(id=>rows.has(id)));
    refresh();
  }
  return {mount, tools, refresh};
}
