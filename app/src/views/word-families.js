import { esc, link } from "./html.js";
import { inflectionParts } from "../greek-inflection.js";

// A lexeme can be a component of other words as well as have its own parts.
export function wordParts(parts, locale, t, word) {
  const items = role => parts.filter(row => row.role === role).map(row => {
    const target = {kind:"family", locale, family:row.family};
    const gloss = row[locale] ? " · " + esc(row[locale]) : "";
    return link(target,row.label,{detail:true,lang:"grc"}) + gloss;
  });
  const lines = [];
  for (const role of ["component","base","root","head"]) {
    const values = items(role);
    if (!values.length) continue;
    const label = role === "root" && values.length > 1 ? t.roots : t[role];
    lines.push("<span>"+esc(label)+"</span> "+values.join(role === "component" ? " + " : " · "));
  }
  // The packed table cell and the live panel each provide their own container.
  const analysis=inflectionParts(word);
  if (analysis) {
    // All values are plain text. The same compact markup is used in the
    // native reader, packed public row and its restored magnifier.
    const labels=t.inflection;
    const values=["prefix","augment","root","extension","stem","ending","termination","surfaceEnding","declension"]
      .filter(key=>analysis[key]!=null || (key==="ending" && analysis.changed))
      .map(key=>"<span>"+esc(labels[key])+"</span> "+(analysis[key]==null?esc(labels.fused):
        key==="declension"?esc(analysis[key]):"<b lang=grc>"+esc(analysis[key])+"</b>"));
    if (analysis.changed) values.push("<small>"+esc(labels.changed)+"</small>");
    // A block disclosure already starts on its own line.
    return lines.join("<br>")+'<details class="word-inflection" open><summary>'+esc(labels.title)+'</summary>'+values.join(" · ")+'</details>';
  }
  return lines.length ? lines.join("<br>") : '<small class="no-parts">'+esc(t.noParts)+'</small>';
}

function example(row, locale, label) {
  return link({kind:"word",locale,book:row.book,chapter:row.chapter,verse:row.verse,ordinal:row.ordinal},
    label,{detail:true,lang:"grc"});
}

export function familyView(rows, locale, t) {
  const first = rows[0];
  const heading = first.kind === "root" ? t.root : first.kind === "prefix" ? t.prefix : t.family;
  const title = heading + " · " + first.label;
  const meaning = first[locale] ? '<b>'+esc(first[locale])+'</b> · ' : "";
  const summary = '<p class="family-summary">'+meaning+esc(t.examples)+' ('+rows.length+')</p>';
  const list = rows.map(row => {
    const ref = row.book+" "+row.chapter+","+row.verse;
    return '<li>'+example(row,locale,row.lemma)+' <small>G'+row.strong+' · '+esc(ref)+'</small>'+
      '<span lang="en">'+esc(row.definition)+'</span></li>';
  }).join("");
  const source = first.kind === "root" ? t.rootCredit : t.familyCredit;
  return {title,body:summary+'<ul class="family-list">'+list+'</ul><aside class="credit">'+esc(source)+'</aside>'};
}

// A dictionary form may represent several TR lemmas. Keep the alternatives
// separate from the attribution and analysis of the reader's passage.
export function dictionaryFamilies(rows, locale, t) {
  if (!rows.length) return "";
  return '<p class="family-forms">'+esc(t.familyForms)+' · '+rows.map(row =>
    example(row,locale,row.lemma)+" G"+row.strong).join(" · ")+'</p>';
}
