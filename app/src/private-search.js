import { getPreference, getPending, privateBooks } from "./outbox.js";
import { noteTitle } from "./notes-onboarding.js";
import { searchExpression, strongIdentifier } from "./search-query.js";
import { catalog } from "./i18n/index.js";

import {bookScope,requestPrivateBook} from "./private-library.js";

const fold=text=>String(text).toLowerCase().normalize("NFD").replace(/\p{Mn}/gu,"").replaceAll("ł","l").replaceAll("ς","σ");
const tokens=text=>fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];
const validPath=path=>typeof path==="string" && /^kdzj\/notes\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.md$/i.test(path);
const invoke=(command,args)=>window.__TAURI__.core.invoke(command,args);
const native=()=>typeof globalThis.window?.__TAURI__?.core?.invoke==="function";

async function context() {
  if(native()){
    const status=await invoke("github_status");
    const id=Number(status.user?.id ?? await getPreference("notes","offlineAccount"));
    const binding=id ? await getPreference("notes-account",String(id)) : null;
    if(binding?.accountId===id && Number.isSafeInteger(binding.repositoryId) && binding.branch)
      return {binding,online:Number(status.user?.id)===id};
    if(status.user)return {binding:null,online:false,authorized:true};
  }
  return {binding:null,online:false};
}
export async function hasPrivateNotes(){
  const {binding,authorized}=await context();
  if(binding)return true;
  if(authorized)return false;
  return Boolean((await getPreference("notes-local","v1"))?.length);
}

// Build only a transient normalized word index from the already authorized
// notes. No query or note contents enter the public SQLite/Pages search.
export function compilePrivateQuery(query) {
  const expression=searchExpression(query, false, {literalStrong:true});
  if(!expression)return ()=>false;
  const parts=expression.match(/"[^"]*"\*?|AND|OR|NOT|[()]/g)??[];
  let cursor=0;
  function primary(){
    const part=parts[cursor++];
    if(part==="("){const expr=or();if(parts[cursor++]!==")")throw SyntaxError();return expr;}
    if(!part?.startsWith('"'))throw SyntaxError();
    const prefix=part.endsWith("*"),words=tokens(part.slice(1,prefix?-2:-1));
    return doc=>prefix ? [...doc.words].some(word=>word.startsWith(words[0])) :
      doc.sequence.some((word,i)=>word===words[0] && words.every((value,j)=>doc.sequence[i+j]===value));
  }
  function not(){let fn=primary();while(parts[cursor]==="NOT"){cursor++;const a=fn,b=primary();fn=doc=>a(doc)&&!b(doc);}return fn;}
  function and(){let fn=not();while(parts[cursor]==="AND"){cursor++;const a=fn,b=not();fn=doc=>a(doc)&&b(doc);}return fn;}
  function or(){let fn=and();while(parts[cursor]==="OR"){cursor++;const a=fn,b=and();fn=doc=>a(doc)||b(doc);}return fn;}
  const match=or();if(cursor!==parts.length)throw SyntaxError();return match;
}
export function indexPrivateNote(row) {
  const sequence=tokens(row.markdown);return {...row,sequence,words:new Set(sequence)};
}

export async function hasPrivateBooks(){return Boolean((await privateBooks(await bookScope())).length);}
export async function privateBooksIndex(){
  const scope=await bookScope(),books=await privateBooks(scope);
  if(await bookScope()!==scope)return null;
  return {scope,partial:false,documents:books.flatMap(book=>book.sections.map((part,section)=>indexPrivateNote({
    scope,id:book.id,section,bookTitle:book.title+(part.title?" · "+part.title:""),markdown:part.text
  })))};
}
export {requestPrivateBook};
export async function privateNotesIndex(isCurrent=()=>true) {
  const {binding,online,authorized}=await context();
  const result={documents:[],partial:false,binding,authorized:Boolean(authorized),remote:false};
  if(!binding){
    if(!authorized)result.documents=(await getPreference("notes-local","v1")??[])
      .filter(row=>validPath(row.path)).map(row=>indexPrivateNote({path:row.path,markdown:row.markdown,binding:null}));
    return isCurrent() && await privateIndexCurrent(result,"notes") ? result:null;
  }
  const pending=(await getPending(binding.accountId)).filter(row=>row.kind==="note-upsert" && row.repositoryId===binding.repositoryId && row.branch===binding.branch && validPath(row.path));
  result.documents=pending.map(row=>indexPrivateNote({path:row.path,markdown:row.markdown,binding}));
  if(!online){result.partial=true;return isCurrent() && await privateIndexCurrent(result,"notes") ? result:null;}
  const seen=new Set(pending.map(row=>row.path));
  try{
    let page=1,snapshot=null;
    do{
      if(!isCurrent())return null;
      const batch=await invoke("github_note_search_page",{...binding,page,snapshot});
      if(!isCurrent())return null;
      snapshot=batch.snapshot;
      result.partial ||= batch.partial===true;
      for(const row of batch.notes)if(validPath(row.path) && !seen.has(row.path)){
        result.documents.push(indexPrivateNote({...row,binding}));seen.add(row.path);
      }
      if(!batch.hasMore)break;
      page++;
    }while(true);
    const fresh=await context();
    if(!fresh.online || JSON.stringify(fresh.binding)!==JSON.stringify(binding))return null;
    result.remote=true;
  }catch{
    // Do not display previously read remote documents after revocation or
    // an incomplete snapshot. Only the same account's local draft remains.
    result.documents=pending.map(row=>indexPrivateNote({path:row.path,markdown:row.markdown,binding}));
    result.partial=true;
    try{const fresh=await context();if(JSON.stringify(fresh.binding)!==JSON.stringify(binding))return null;}catch{return null;}
  }
  return isCurrent() && await privateIndexCurrent(result,"notes") ? result:null;
}
export async function privateIndexCurrent(index,kind){
  try{
    if(kind==="books")return await bookScope()===index.scope;
    const fresh=await context();
    return JSON.stringify(fresh.binding)===JSON.stringify(index.binding) &&
      Boolean(fresh.authorized)===Boolean(index.authorized) && (!index.remote||fresh.online);
  }catch{return false;}
}

function privatePreview(text,query){
  if (!strongIdentifier(query)) return text.slice(0,180);
  // Keep the actual literal occurrence in the snippet even in a long note.
  const match=new RegExp("(^|[^\\p{L}\\p{N}])"+query.trim()+"(?![\\p{L}\\p{N}])","iu").exec(text);
  if (!match) return text.slice(0,180);
  const start=Math.max(0,match.index-65),end=Math.min(text.length,start+180);
  return (start?"…":"")+text.slice(start,end)+(end<text.length?"…":"");
}
export function searchPrivateIndex(index,query,locale,limit=8){
  const match=compilePrivateQuery(query);
  const hits=index.documents.filter(match);
  return {total:hits.length,partial:index.partial,notes:hits.slice(0,limit).map(row=>({
    path:row.path,binding:row.binding,scope:row.scope,id:row.id,section:row.section,title:row.bookTitle??noteTitle(row.markdown,locale==="pl"?"Notatka":"Note"),
    preview:privatePreview(row.markdown,query)
  }))};
}

// One-shot local handoff; neither file identity nor text goes into URLs/history.
const requested=new WeakMap();
export function requestPrivateNote(hit,pane){if(pane)requested.set(pane,{path:hit.path,binding:hit.binding});}
export function takePrivateNote(binding,pane){
  if(!pane)return null;
  const next=requested.get(pane);
  if(!next)return null;
  requested.delete(pane);
  return JSON.stringify(next.binding)===JSON.stringify(binding)?next.path:null;
}

// Global, exact Strong-code searches can include private literal occurrences.
// Keep indexes and hit identity in this mounted region, separate from the
// public corpus, URLs and persisted tab data. Revoke displayed data on account
// changes, including changes in another window.
export function mountStrongPrivateResults(container, query, locale, openHit, {preview=false,isCurrent=()=>true}={}) {
  const t=catalog[locale];
  let generation=0,stopped=false;
  const current=request=>!stopped && container.isConnected && isCurrent() && request===generation;
  async function render(kind,request) {
    const notes=kind==="notes";
    let index;
    try {
      if (!await (notes ? hasPrivateNotes() : hasPrivateBooks()) || !current(request)) return;
      index=notes ? await privateNotesIndex(()=>current(request)) : await privateBooksIndex();
      if (!index || !current(request) || !await privateIndexCurrent(index,kind) || !current(request)) return;
      const result=searchPrivateIndex(index,query,locale,preview?3:Number.MAX_SAFE_INTEGER);
      if (!result.total && !result.partial) return;
      const group=document.createElement("section");
      group.className="strong-private-group";
      const heading=document.createElement(preview?"h3":"h2");
      heading.textContent=(notes?t.personalNotes:t.privateBooks)+" · "+result.total.toLocaleString(locale);
      group.append(heading);
      if (result.partial) {
        const status=document.createElement("p");status.setAttribute("role","status");
        status.textContent=t.privateSearchPartial;group.append(status);
      }
      for (const hit of result.notes) {
        const button=document.createElement("button");button.type="button";button.className="private-search-hit";
        const title=document.createElement("strong"),snippet=document.createElement("span");
        title.textContent=hit.title;snippet.textContent=hit.preview;button.append(title,snippet);
        button.onclick=async()=>{
          if (!current(request) || !await privateIndexCurrent(index,kind) || !current(request)) {
            refresh();return;
          }
          openHit(kind,hit);
        };
        group.append(button);
      }
      // Preserve source order regardless of index completion order.
      if (notes) container.prepend(group);else container.append(group);
    } catch {
      if (!current(request)) return;
      const status=document.createElement("p");status.setAttribute("role","status");
      status.textContent=(notes?t.personalNotes:t.privateBooks)+" — "+t.searchUnavailable;
      container.append(status);
    }
  }
  function refresh() {
    const request=++generation;
    container.replaceChildren();
    if (current(request)) for (const kind of ["notes","books"]) void render(kind,request);
  }
  const sessionChannel=typeof BroadcastChannel==="function"?new BroadcastChannel("didaske-github-session"):null;
  sessionChannel?.addEventListener("message",refresh);
  window.addEventListener("didaske-github-session",refresh);
  const observer=new MutationObserver(()=>{if(!container.isConnected)stop();});
  function stop(){
    if(stopped)return;
    stopped=true;generation++;observer.disconnect();sessionChannel?.close();
    window.removeEventListener("didaske-github-session",refresh);container.replaceChildren();
  }
  observer.observe(document.body,{childList:true,subtree:true});
  refresh();
  return stop;
}
