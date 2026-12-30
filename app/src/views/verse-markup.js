import {esc,link} from "./html.js";

export function verseText(text, runs, route, t) {
  if (!runs?.length) return esc(text);
  return runs.map(run => {
    if (run.kind === "footnoteRef") {
      const ordinal = run.note_ordinal;
      return ordinal ? `<sup>${link({...route, kind:"note", ordinal},run.text,{detail:true,label:`${t.note} ${ordinal} · ${route.book} ${route.chapter},${route.verse}`})}</sup>` : `<sup>${esc(run.text)}</sup>`;
    }
    if (run.kind !== "text") return "";
    const styles = JSON.parse(run.styles);
    let value = esc(run.text);
    if (styles.includes("added_text")) value = `<i>${value}</i>`;
    if (styles.includes("jesus_quote") || styles.includes("bold")) value = `<strong>${value}</strong>`;
    if (styles.includes("italic")) value = `<i>${value}</i>`;
    if (styles.includes("superscript")) value = `<sup>${value}</sup>`;
    if (styles.includes("small_caps")) value = `<span style="font-variant:small-caps">${value}</span>`;
    return value;
  }).join("");
}
export function trText(text, words, route) {
  if (!words?.length) return esc(text);
  let pos = 0;
  const fragments = [];
  for (const word of words) {
    const start = text.indexOf(word.greek,pos);
    if (start < pos) continue;
    fragments.push(esc(text.slice(pos,start)),link({...route,kind:"word",ordinal:word.position},word.greek,{detail:true,className:"token"}));
    pos = start + word.greek.length;
  }
  return fragments.join("") + esc(text.slice(pos));
}
const annotationKeys = {polish:"glossPl",morphology:"greekStrongGloss",english:"glossEn",code:"grammar",pronunciation:"pronunciation"};
export function layerSelector(t,layers) {
  return `<details class="layer-selector"><summary>${t.layers}</summary><fieldset><legend>${t.alignedTitle}</legend>${Object.entries(annotationKeys).map(([key,label])=>`<label><input type="checkbox" data-layer="${key}" ${layers[key] ? "checked" : ""}> ${t[label]}</label>`).join("")}</fieldset></details>`;
}
export function alignment(source,book,chapter,verse) {
  return ["TR","F35-GRC"].includes(source) ? ` class="aligned" data-book="${esc(book)}" data-chapter="${chapter}" data-verse="${verse}"${source==="F35-GRC" ? ' data-greek-source="F35-GRC"' : ""}` : "";
}
