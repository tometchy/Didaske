import { maxSearchLength } from "./search-query.js";
import config from "./app-config.json" with { type: "json" };

export const locales = ["pl", "en"];
export const basePath = config.basePath;
export const publicOrigin = config.siteOrigin;
const patterns = {
  home: "", catalog: "Biblia", translation: "Biblia/:source", book: "Biblia/:source/:book",
  chapter: "Biblia/:source/:book/:chapter", verse: "Biblia/Werset/:book/:chapter/:verse",
  note: "Study/TNP/:book/:chapter/:verse/notes/:ordinal",
  word: "Study/TR/:book/:chapter/:verse/words/:ordinal",
  dictionary: "Dictionary", family: "Dictionary/family/:family", dictionaryLetter: "Dictionary/letters/:initial", entry: "Dictionary/:key",
  fathers: "Ojcowie", author: "Ojcowie/Ignatius", work: "Ojcowie/Ignatius/:work", passage: "Ojcowie/Ignatius/:work/:chapter",
  literatureFilter: "Teksty/filters/:classification", literaryAuthor: "Teksty/:author",
  literaryWork: "Teksty/:author/:work", literaryEdition: "Teksty/:author/:work/:edition",
  literaryDivision: "Teksty/:author/:work/:edition/:division",
  literaryNote: "Teksty/:author/:work/:edition/:division/notes/:section/:ordinal",
  tags: "Tag", tag: "Tag/:slug", literature: "Teksty", knowledge: "Knowledge", search: "Search", help: "Help", application: "App", personalNotes: "Notes"
};
const segments = Object.entries(patterns).map(([kind, pattern]) => [kind, pattern.split("/").filter(Boolean)]);
// Group contextual details with the passage that owns their source text.
export function studyId(route) {
  if (route.kind === "literaryNote") return "note-" + route.section + "-" + route.ordinal;
  if (route.kind === "note" && ["F35-GRC", "F35-ENG"].includes(route.source)) return "note-" + route.source + "-" + route.ordinal;
  if (route.kind === "word" || route.kind === "note") return route.kind + "-" + route.ordinal;
  return "";
}

export function pathFor(route) {
  const id = studyId(route);
  return documentPath(route) + (id ? "#" + encodeURIComponent(id) : "");
}

export function documentPath(route) {
  const parent = {word:"verse", note:"verse", literaryNote:"literaryDivision"}[route.kind];
  const pattern = segments.find(([kind]) => kind === (parent ?? route.kind));
  if (!pattern || !locales.includes(route.locale)) throw new Error("Unknown route");
  const parts = pattern[1].map(bit => {
    if (!bit.startsWith(":")) return bit;
    const value = String(route[bit.slice(1)] ?? "");
    if (!value || value === "." || value === ".." || /[/\\\u0000]/.test(value)) throw new Error("Invalid segment");
    return encodeURIComponent(value);
  });
  return basePath + [route.locale, ...parts].join("/") + "/";
}
export function parseRoute(url) {
  const { pathname, searchParams, hash } = new URL(url, publicOrigin);
  if (!pathname.startsWith(basePath)) return null;
  let parts;
  try { parts = pathname.slice(basePath.length).replace(/\/$/, "").split("/").map(decodeURIComponent); }
  catch { return null; }
  const locale = parts.shift();
  if (!locales.includes(locale) || parts.some(x => !x || /[/\\\u0000]/.test(x))) return null;
  for (const [kind, pattern] of segments) {
    if (parts.length !== pattern.length) continue;
    const route = { kind, locale };
    const matches = pattern.every((bit, index) => {
      if (!bit.startsWith(":")) return bit === parts[index];
      const key = bit.slice(1), value = parts[index];
      if (["chapter", "verse", "ordinal"].includes(key)) {
        if (!/^(0|[1-9]\d{0,4})$/.test(value) || (value === "0" && !(kind === "passage" && key === "chapter"))) return false;
        route[key] = Number(value);
      } else route[key] = value;
      return true;
    });
    if (matches) {
      if (kind === "verse") {
        const editionNote = /^#note-(F35-GRC|F35-ENG)-([1-9]\d{0,4})$/.exec(hash);
        if (editionNote) return {...route, kind:"note", source:editionNote[1], ordinal:Number(editionNote[2])};
        const detail = /^#(word|note)-([1-9]\d{0,4})$/.exec(hash);
        if (detail) return {...route, kind:detail[1], ordinal:Number(detail[2])};
      }
      if (kind === "literaryDivision" && hash.startsWith("#note-")) {
        let detail;
        try { detail = /^note-(.+)-([1-9]\d{0,4})$/u.exec(decodeURIComponent(hash.slice(1))); }
        catch { return null; }
        if (detail) return {...route, kind:"literaryNote", section:detail[1], ordinal:Number(detail[2])};
      }
      if (kind === "search") {
        route.q = searchParams.get("q")?.slice(0, maxSearchLength) ?? "";
        const page = searchParams.get("page");
        if (/^[1-9]\d*$/.test(page ?? "") && Number.isSafeInteger(Number(page)) && Number(page) > 1) route.page = Number(page);
        route.scope = ["bible","literature"].includes(searchParams.get("scope")) ? searchParams.get("scope") : "all";
        if (route.scope === "bible" && searchParams.get("source")) route.source = searchParams.get("source");
        if (route.scope === "literature") {
          for (const key of ["author","work","edition"]) {
            const value = searchParams.get(key);
            if (!value) break;
            route[key] = value;
          }
        }
      }
      return route;
    }
  }
  return null;
}
export function localized(route, locale) {
  const path = pathFor({ ...route, locale });
  if (route.kind !== "search") return path;
  const params = new URLSearchParams();
  if (route.q) params.set("q", route.q);
  if (Number.isSafeInteger(route.page) && route.page > 1) params.set("page", String(route.page));
  if (route.scope && route.scope !== "all") params.set("scope", route.scope);
  if (route.scope === "bible" && route.source) params.set("source", route.source);
  if (route.scope === "literature") {
    for (const key of ["author","work","edition"]) if (route[key]) params.set(key, route[key]);
  }
  return params.size ? path + "?" + params : path;
}

export function editionPreferenceKey(route) {
  if (route.kind === "home" || route.kind === "catalog") return "bible";
  if (route.kind === "work" || route.kind === "literaryWork") return localized(route, "en");
}
