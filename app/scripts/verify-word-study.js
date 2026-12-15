import { parseFragment, serialize } from "parse5";
import { restoreWordStudy } from "../src/word-study.js";
import { studyId } from "../src/routes.js";
const children=node=>node.childNodes??[];
const descendants=function*(node){yield node;for(const child of children(node))yield* descendants(child)};
const attr=(node,name)=>node.attrs?.find(a=>a.name===name)?.value??null;
const text=node=>node.nodeName==="#text"?node.value:children(node).map(text).join("");
const elements=(node,name)=>children(node).filter(c=>c.tagName===name);
const cell=node=>({text:text(node),html:serialize(node),lang:attr(node,"lang")});
const normalize=html=>serialize(parseFragment(html));

// Validate every packed row, not a sample: recover its exact original title
// and definition-list DOM, including every field, context span and link.
export function verifyWordStudy(html,words) {
  const nodes=[...descendants(parseFragment(html))];
  const table=nodes.find(n=>attr(n,"id")==="word-table");
  if (!table) throw new Error("Missing packed word table");
  const headers=elements(elements(elements(table,"thead")[0],"tr")[0],"th").map(cell);
  const rows=elements(elements(table,"tbody")[0],"tr");
  const ref=serialize(elements(table,"caption")[0]);
  const back=serialize(nodes.find(n=>attr(n,"data-word-back")!==null));
  if(rows.length!==words.length) throw new Error("Packed word count mismatch");
  for(let i=0;i<rows.length;i++){
    const row=rows[i], {route,model}=words[i];
    const restored=restoreWordStudy(headers,elements(row,"td").map(cell),ref,back);
    if(attr(row,"id")!==studyId(route) || attr(row,"data-study")===null ||
       restored.title!==model.title || normalize(restored.body)!==normalize(model.body))
      throw new Error("Packed word data mismatch: "+studyId(route));
  }
}
