import { getPreference, getPending, privateBooks } from "./outbox.js";
import { noteTitle } from "./notes-onboarding.js";
import { searchExpression } from "./search-query.js";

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
  const expression=searchExpression(query);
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

export function searchPrivateIndex(index,query,locale,limit=8){
  const match=compilePrivateQuery(query);
  const hits=index.documents.filter(match);
  return {total:hits.length,partial:index.partial,notes:hits.slice(0,limit).map(row=>({
    path:row.path,binding:row.binding,scope:row.scope,id:row.id,section:row.section,title:row.bookTitle??noteTitle(row.markdown,locale==="pl"?"Notatka":"Note"),
    preview:row.markdown.slice(0,180)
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
