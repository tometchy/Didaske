// Static word tables share labels and verse-level navigation. The normal live
// reader reconstructs the original definition list from the selected row.
import { esc } from "./views/html.js";
import { catalog } from "./i18n/index.js";
import { pathFor, studyId } from "./routes.js";

export function wordLabels(locale) {
  const t=catalog[locale];
  return [t.grammar,t.lemma,t.strong,t.glossPl,t.greekStrongGloss,
    t.glossEn,t.greekDictionaryMeaning,t.pronunciation,t.definition];
}

export function wordBody({reference,context,parts,lines,dictionary,back}) {
  return '<p class="word-context">'+reference+' <span lang="grc">'+context+'</span></p>'+
    '<div class="word-parts">'+parts+'</div><dl>'+lines
    .filter(([,value])=>value).map(([label,value,lang])=>'<dt>'+esc(label)+'<dd'+(lang?' lang='+lang:'')+'>'+esc(value))
    .join("")+'</dl>'+dictionary+back;
}

export function packWordStudy(words,locale) {
  if (!words.length) return "";
  const first=words[0].model.wordStudy, labels=wordLabels(locale);
  if (!first || words.some(({model})=>!model.wordStudy ||
    model.wordStudy.reference!==first.reference || model.wordStudy.back!==first.back)) return "";
  const other=locale==="pl"?"en":"pl";
  const rows=words.map(({route,model})=>{
    const data=model.wordStudy;
    // The English gloss and dictionary meaning are distinct optional columns.
    // Preserve missing values, ordering and language information.
    const fields=[...data.lines.slice(0,5),
      data.englishDictionary?null:data.lines[5],data.englishDictionary?data.lines[5]:null,
      ...data.lines.slice(6)];
    for (let i=0;i<fields.length;i++) {
      if (fields[i] && fields[i][0]!==labels[i]) throw new Error("Unrecognized word field");
    }
    const cells=fields.map(field=>'<td'+(field?.[1] && field[2]?' lang='+field[2]:'')+'>'+esc(field?.[1] || "")).join("");
    return '<tr id='+esc(studyId(route))+' data-study><td><a hreflang='+other+' lang='+other+' href="'+esc(pathFor({...route,locale:other}))+'">'+(other==="pl"?"Polski":"English")+'</a><td><h1>'+esc(model.title)+'</h1><td lang=grc>'+data.context+cells+'<td>'+data.parts+'<td>'+data.dictionary+'</tr>';
  }).join("");
  return '<div id=word-study><nav><a href="'+esc(pathFor({kind:"home",locale}))+'">Didaske</a></nav>'+
    '<table id=word-table><caption>'+first.reference+'</caption><thead><tr><th><th><th>'+
    labels.map(label=>'<th scope=col>'+esc(label)).join("")+'<th><th></tr></thead><tbody>'+rows+
    '</tbody></table><div data-word-back>'+first.back+'</div></div>';
}

// Adapter supports both browser DOM and the independent build-time HTML parser.
// Raw HTML is used only for the already escaped context and generated links.
export function restoreWordStudy(headers,cells,reference,back) {
  if (headers.length!==14 || cells.length!==14) throw new Error("Invalid packed word columns");
  const lines=headers.slice(3,12).map((header,i)=>[header.text,cells[i+3].text,cells[i+3].lang]);
  return {title:cells[1].text,body:wordBody({reference,context:cells[2].html,lines,parts:cells[12].html,dictionary:cells[13].html,back})};
}

export function readWordStudy(doc,row) {
  const table=doc.getElementById("word-table");
  const cell=node=>({text:node.textContent,html:node.innerHTML,lang:node.getAttribute("lang")});
  return restoreWordStudy([...table.tHead.rows[0].cells].map(cell),[...row.cells].map(cell),
    table.caption.innerHTML,doc.querySelector("#word-study [data-word-back]").innerHTML);
}
