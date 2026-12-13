import { pathFor, publicOrigin } from "./routes.js";
import { catalog } from "./i18n/index.js";
import { esc } from "./views/html.js";

const key = "didaske-selected-verses";

export function markdown(verses) {
  const chapters = new Map();
  for (const verse of verses) {
    const path = pathFor(verse);
    if (!chapters.has(path)) chapters.set(path, []);
    chapters.get(path).push(verse);
  }
  const blocks = [];
  for (const [path, rows] of chapters) {
    rows.sort((a,b) => a.verse - b.verse);
    for (let i = 0; i < rows.length;) {
      const first = rows[i], lines = [];
      do {
        const row = rows[i++];
        lines.push(`> ${row.verse}. ${row.text}`);
      } while (rows[i]?.verse === rows[i-1].verse + 1);
      const last = rows[i-1].verse;
      const range = first.verse === last ? first.verse : first.verse + "–" + last;
      const url = new URL(path + "#v" + first.verse, publicOrigin);
      blocks.push(`# [${first.name} ${first.chapter}:${range}](${url})\n\n${lines.join("\n")}`);
    }
  }
  return blocks.join("\n\n");
}

export function createVerseSelection() {
  let selected = new Map();
  try { selected = new Map(JSON.parse(sessionStorage.getItem(key))); }
  catch { /* Selections can live in memory. */ }
  const tools = document.createElement("div");
  tools.className = "selection-tools";
  let timer;

  function refresh() {
    clearTimeout(timer);
    tools.hidden = !selected.size;
    const t = catalog[document.documentElement.lang];
    tools.innerHTML = `<button data-copy-verses aria-live="polite">${t.copyVerses} (${selected.size})</button>
      <button data-clear-verses title="${t.clearVerses}" aria-label="${t.clearVerses}">×</button>`;
    for (const number of document.querySelectorAll("[data-selection]")) {
      number.setAttribute("aria-pressed", selected.has(number.dataset.selection));
    }
    try { sessionStorage.setItem(key, JSON.stringify([...selected])); }
    catch { /* Storage may be full or disabled. */ }
  }

  tools.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-clear-verses")) {
      selected.clear();
      refresh();
      return;
    }
    const t = catalog[document.documentElement.lang];
    const value = markdown(selected.values());
    try {
      await navigator.clipboard.writeText(value);
      const label = t.copyVerses + " (" + selected.size + ")";
      button.textContent = t.copied;
      clearTimeout(timer);
      timer = setTimeout(() => { button.textContent = label; }, 1800);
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

  function mount(region, route) {
    if (route.kind !== "chapter") return;
    const name = region.querySelector(".crumbs a:last-child")?.textContent.replace(/^List do /, "");
    for (const item of region.querySelectorAll(".verse-tools")) {
      const chapter = Number(item.closest(".passage").dataset.chapter);
      const verse = Number(item.firstElementChild.textContent);
      const id = JSON.stringify([route.source,route.book,chapter,verse]);
      const number = document.createElement("button");
      number.className = "verse-number";
      number.textContent = verse;
      number.dataset.selection = id;
      number.setAttribute("aria-pressed", selected.has(id));
      number.setAttribute("aria-label", `${catalog[route.locale].selectVerse} ${chapter}:${verse}`);
      number.onclick = () => {
        if (!selected.delete(id)) {
          const content = item.nextElementSibling.cloneNode(true);
          content.querySelectorAll("sup,.gloss").forEach(marker => marker.remove());
          selected.set(id, {...route, name:name || route.book, chapter, verse, text:content.textContent.trim()});
        }
        refresh();
      };
      item.firstElementChild.replaceWith(number);
    }
  }
  return {mount, tools, refresh};
}
