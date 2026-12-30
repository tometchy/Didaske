import {getPreference,privateBooks,updatePrivateBooks} from "./outbox.js";
import {importEpub} from "./private-epub.js";
const strings={
  en:{title:"Private books",add:"Import EPUB",local:"Books are stored only on this device. Imported text is searchable; formatting and images are not imported.",empty:"No private books.",remove:"Remove book",confirm:"Remove this local copy?",failed:"Could not import or open this EPUB.",loading:"Importing…",section:"Section"},
  pl:{title:"Prywatne książki",add:"Importuj EPUB",local:"Książki są zapisywane tylko na tym urządzeniu. Tekst można wyszukiwać; formatowanie i ilustracje nie są importowane.",empty:"Nie ma prywatnych książek.",remove:"Usuń książkę",confirm:"Usunąć tę lokalną kopię?",failed:"Nie udało się zaimportować lub otworzyć EPUB.",loading:"Importowanie…",section:"Część"}
};
export async function bookScope(){
  const invoke=globalThis.window?.__TAURI__?.core?.invoke;
  if(invoke){
    const status=await invoke("github_status");
    const id=Number(status.user?.id ?? await getPreference("notes","offlineAccount"));
    if(Number.isSafeInteger(id)&&id>0)return "account:"+id;
  }
  return "local";
}
const requested=new WeakMap();
export function requestPrivateBook(hit,pane){if(pane)requested.set(pane,{scope:hit.scope,id:hit.id,section:hit.section});}
export function takePrivateBook(pane,scope){
  if(!pane)return null;
  const request=requested.get(pane);requested.delete(pane);
  return request?.scope===scope?request:null;
}
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
export async function mountPrivateLibrary(parent,locale){
  const body=parent?.querySelector("[data-body]");if(!body||body.querySelector(".private-library"))return;
  const t=strings[locale],scope=await bookScope();
  if(!body.isConnected)return;
  const panel=el("details");panel.className="private-library";
  const list=el("div"),reader=el("section"),status=el("p");status.setAttribute("role","status");
  const input=el("input");input.type="file";input.accept=".epub,application/epub+zip";
  const label=el("label",t.add);label.append(input);
  panel.append(el("summary",t.title),el("p",t.local),label,status,list,reader);body.prepend(panel);
  const active=async()=>await bookScope()===scope&&panel.isConnected;
  function show(book,index){
    const part=book.sections[index];if(!part)return;
    panel.open=true;reader.replaceChildren(el("h3",book.title),el("h4",part.title||t.section+" "+(index+1)));
    const select=el("select");select.setAttribute("aria-label",t.section);
    book.sections.forEach((section,i)=>{const option=el("option",section.title||t.section+" "+(i+1));option.value=String(i);select.append(option);});
    select.value=String(index);select.onchange=async()=>{if(await active())show(book,Number(select.value));};reader.append(select,el("pre",part.text));
  }
  async function render(){
    const books=await privateBooks(scope);if(!await active())return;
    list.replaceChildren();if(!books.length)list.append(el("p",t.empty));
    for(const book of books){
      const row=el("div"),open=el("button",book.title),remove=el("button",t.remove);
      open.type=remove.type="button";open.onclick=async()=>{if(await active())show(book,0);};
      remove.onclick=async()=>{if(window.confirm(t.confirm)&&await active()){await updatePrivateBooks(scope,book,true);reader.replaceChildren();await render();}};
      row.append(open,remove);list.append(row);
    }
    const request=takePrivateBook(parent.closest(".reading-pane-body"),scope);
    if(request){
      const book=books.find(item=>item.id===request.id);
      if(book)show(book,request.section);
    }
  }
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;input.disabled=true;status.textContent=t.loading;
    try{const book=await importEpub(file);if(await active()){await updatePrivateBooks(scope,book);await render();if(await active()){show(book,0);status.textContent="";}}}
    catch{if(body.isConnected)status.textContent=t.failed;}
    finally{input.value="";input.disabled=false;}
  };
  const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("didaske-github-session"):null;
  const observer=new MutationObserver(()=>{if(!panel.isConnected)dispose();});
  function dispose(){
    window.removeEventListener("didaske-github-session",changed);channel?.close();observer.disconnect();
  }
  function changed(){
    if(!panel.isConnected){dispose();return;}
    dispose();panel.remove();
    if(body.isConnected)void mountPrivateLibrary(parent,locale).catch(()=>{});
  }
  window.addEventListener("didaske-github-session",changed);
  channel?.addEventListener("message",changed);
  observer.observe(document.body,{childList:true,subtree:true});
  await render();
}
