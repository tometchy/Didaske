import config from "./app-config.json" with {type:"json"};
import {catalog} from "./i18n/index.js";
import {pathFor} from "./routes.js";
import {getPreference,setPreference} from "./outbox.js";
import {addTagFragments,exportTagDrafts,listTagDrafts,resolveTag,stageTag,syncTag,validTagName} from "./tag-sync.js";

const invoke=(command,args={})=>window.__TAURI__.core.invoke(command,args);
const api={
  access:args=>invoke("github_tag_access",args),
  get:args=>invoke("github_get_tag",args),
  put:args=>invoke("github_put_tag",args),
  find:args=>invoke("github_find_tag_submission",args)
};
const sessionEvent="didaske-github-session";
const grants=new Map(), receipts=new Map();
function keyFor(row) { return JSON.stringify([row.accountId,row.repositoryId,row.branch,row.path]); }
function remember(binding,receipt) {
  const item={...binding,path:receipt.path,state:receipt.state,operationId:receipt.operationId,
    blobSha:receipt.blobSha,commitSha:receipt.commitSha,pullRequestUrl:receipt.pullRequestUrl};
  if (receipts.size>=100) receipts.delete(receipts.keys().next().value);
  receipts.set(keyFor(item),item);
}
function receiptList(binding) {
  return [...receipts.values()].filter(x=>x.accountId===binding.accountId && x.repositoryId===binding.repositoryId && x.branch===binding.branch);
}

const channel=typeof BroadcastChannel==="function" ? new BroadcastChannel(sessionEvent) : null;
channel?.addEventListener("message",()=>window.dispatchEvent(new Event(sessionEvent)));
window.addEventListener(sessionEvent,()=>{grants.clear();receipts.clear();});
const active = new WeakMap();
const fileName=slug=>"tags/"+slug+".md";
const slugOf=path=>path.slice(5,-3);
const codeOf=error=>String(error?.message ?? error);

function el(tag,text) {
  const node=document.createElement(tag);
  if (text!=null) node.textContent=text;
  return node;
}
function link(text,url) {
  const node=el("a",text); node.href=url; return node;
}
function action(text,fn) {
  const button=el("button",text);
  button.type="button"; button.addEventListener("click",fn); return button;
}
function field(text,input) {
  const label=el("label",text); label.append(input); return label;
}
function exportFile(filename,text,type) {
  const url=URL.createObjectURL(new Blob([text],{type}));
  const anchor=link(filename,url); anchor.download=filename;anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function message(error,t) {
  const code=codeOf(error);
  const known={INVALID_TAG_FORMAT:t.invalidFormat,INVALID_TAG_FRAGMENT:t.invalidRange,INVALID_TAG_NAME:t.invalidName,
    TAG_TOO_LARGE:t.tooLarge,STALE_EDITOR:t.stale,REVIEW_REQUIRED:t.protected,PROPOSAL_CLOSED:t.closed,
    BLOCKED_PERMISSION:t.denied,AUTH_REQUIRED:t.reauth,ACCOUNT_CHANGED:t.reauth,INVALID_TAG_TARGET:t.denied,
    TAG_EXISTS:t.exists,UNSAVED_CHANGES:t.saveFirst};
  if (["BLOCKED_PERMISSION","ACCESS_DENIED","INSTALLATION_ACCESS_REQUIRED","HTTP_403"].includes(code)) return t.denied;
  if (["ACCOUNT_CHANGED","REPOSITORY_CHANGED","BRANCH_CHANGED","SESSION_CHANGED","SESSION_UNAVAILABLE","EXPIRED_TOKEN","HTTP_401"].includes(code)) return t.reauth;
  if (code==="NETWORK_ERROR") return t.offline;
  return known[code] ?? t.error;
}
function accountKey(accountId) { return accountId+"/"+config.repositoryId; }
async function access(force=false) {
  const info=await invoke("github_status");
  if (!info.configured || !info.user) return {accountId:null};
  const accountId=Number(info.user.id), key=accountKey(accountId);
  const prev=grants.get(key);
  if (!force && prev?.until>Date.now()) return prev.value;
  let rights;
  try { rights=await api.access({accountId}); }
  catch(error) {
    const cached=await getPreference("tag-access",key).catch(()=>null);
    const denied=codeOf(error)!=="NETWORK_ERROR";
    if (denied && cached) await setPreference("tag-access",key,{...cached,mayDraft:false}).catch(()=>{});
    const stored=cached?.binding;
    return {accountId,login:info.user.login,binding:stored,offline:!denied,denied:true,mayDraft:!!stored&&cached.mayDraft&&!denied};
  }
  if (rights.repositoryId!==config.repositoryId || !rights.branch) return {accountId,denied:true};
  const binding={accountId,repositoryId:rights.repositoryId,branch:rights.branch};
  await setPreference("tag-access",key,{binding,mayDraft:rights.canWrite}).catch(()=>{});
  const value={accountId,login:info.user.login,binding,rights,denied:!rights.canWrite,mayDraft:rights.canWrite};
  grants.set(key,{value,until:Date.now()+60000});
  return value;
}

const range=/^(Ignatius\/)?([1-3]?[\p{L}]+)([0-9]{1,3}),([0-9]{1,3})(?:-([0-9]{1,3}))?$/u;
async function checkRange(ref,read) {
  const match=range.exec(ref);
  if (!match) throw new Error("INVALID_TAG_FRAGMENT");
  const chapter=Number(match[3]), first=Number(match[4]), last=Number(match[5]??first);
  if ((!match[1]&&!chapter) || !first || last<first) throw new Error("INVALID_TAG_FRAGMENT");
  const [row]=await read(match[1] ? "tagFatherRange" : "tagBibleRange",[match[2],chapter,first,last]);
  if (row?.n!==last-first+1) throw new Error("INVALID_TAG_FRAGMENT");
}
async function checkMarkdown(text,read) {
  if (new TextEncoder().encode(text).length>512*1024) throw new Error("TAG_TOO_LARGE");
  const match=/^---\r?\nfragments:\r?\n((?:  - [^\r\n]+\r?\n)+)---\r?\n(?:\r?\n)*# ([^\r\n]+)/u.exec(text);
  if (!match || !match[2].trim()) throw new Error("INVALID_TAG_FORMAT");
  const entries=match[1].trimEnd().split(/\r?\n/);
  if (entries.length>4096) throw new Error("TAG_TOO_LARGE");
  for (const expr of new Set(entries.map(line=>line.slice(4).trim()))) await checkRange(expr,read);
}
function tagPage(route,fragment) {
  return pathFor({kind:"tags",locale:route.locale})+"#add="+encodeURIComponent(fragment);
}
function selectionFromUrl() {
  try { return location.hash.startsWith("#add=") ? decodeURIComponent(location.hash.slice(5)) : ""; }
  catch { return ""; }
}
// Textareas normalize line endings. An untouched file keeps its exact original bytes.
function markdownValue(input,original) {
  if ((original??"").replace(/\r\n/g,"\n")===input.value) return original??"";
  return original?.includes("\r\n") ? input.value.replace(/\n/g,"\r\n") : input.value;
}
function versions(row,t) {
  const data=[[t.base,row.baseMarkdown],[t.local,row.markdown],...[...(row.alternatives??[])].map(a=>[t.another,a.markdown])];
  if (Object.hasOwn(row,"remote")) data.push([t.remote,row.remote?.markdown]);
  return data.map(([label,value])=>{
    const details=el("details");details.append(el("summary",label),el("pre",value??"—"));return details;
  });
}
function prLink(url,t) {
  try {
    const parsed=new URL(url), prefix="/"+config.repository+"/pull/";
    if (parsed.origin!=="https://github.com" || !parsed.pathname.startsWith(prefix) || !/^\d+$/.test(parsed.pathname.slice(prefix.length))) return null;
    const a=link(t.pr+" #"+parsed.pathname.slice(prefix.length),parsed.href);
    a.target="_blank";a.rel="noopener noreferrer";return a;
  } catch { return null; }
}
function contextLinks(parent,route,t) {
  if (route.kind==="verse") parent.append(link(t.addToTag,tagPage(route,route.book+route.chapter+","+route.verse)));
  if (route.kind==="passage") {
    for (const p of parent.querySelectorAll("p.verse[id]")) {
      const ref="Ignatius/"+route.work+route.chapter+","+p.id.slice(1);
      const a=link(t.addToTag,tagPage(route,ref));a.className="tag-reference-action";p.append(a);
    }
  }
  if (route.kind==="tag" && parent.closest(".detail-panel")) parent.append(link(t.edit,pathFor(route)+"#tag-editor"));
}
export async function mountTagLinks(parent,route) {
  if (!parent || !["verse","passage","tag"].includes(route.kind)) return;
  const info=await access().catch(()=>null);
  if (parent.isConnected && info?.mayDraft) contextLinks(parent,route,catalog[route.locale].tagEditor);
}
export function mountTags(parent,route,read) {
  if (!parent || !["tags","tag"].includes(route.kind)) return;
  active.get(parent)?.abort();
  const controller=new AbortController();active.set(parent,controller);
  const signal=controller.signal;
  const t=catalog[route.locale].tagEditor;
  const section=el("section");section.id="tag-editor";section.className="tag-editor";section.hidden=true;
  parent.querySelector("h1")?.after(section);
  const queryFragment=selectionFromUrl();
  let info, selected=route.slug??"", creating=false, initial="", row=null, remote=null, snapshot=null;
  let dirty=false, version=0, accessVersion=0, busy=false, mustReview=false, newName="", drafts=[], options=[];
  let opened=!!(queryFragment || location.hash==="#tag-editor"), controls=null, viewStatus=null;
  const live=()=>{if(!section.isConnected) controller.abort();return !signal.aborted && section.isConnected;};
  function clear() { section.replaceChildren(); controls=null;viewStatus=null; }
  function status(text) { if (live() && viewStatus) viewStatus.textContent=text; }
  function addControl(text,fn) {
    const button=action(text,async()=>{
      if (busy || !live()) return;
      busy=true;button.disabled=true;
      try { await fn(); }
      catch(error) {
        if (codeOf(error)==="REVIEW_REQUIRED") { mustReview=true; renderForm(); }
        if (message(error,t)===t.denied || message(error,t)===t.reauth) await recheck();
        status(message(error,t));
      } finally { busy=false;button.disabled=false; }
    });
    return button;
  }
  function selectedPath() {
    const slug=creating ? newName.trim().normalize("NFC") : selected;
    if (!validTagName(slug)) throw new Error("INVALID_TAG_NAME");
    if (creating) {
      const known=[...options.map(o=>o.slug),...drafts.map(d=>slugOf(d.path)),...receiptList(info.binding).map(r=>slugOf(r.path))];
      if (known.some(name=>name.toLowerCase()===slug.toLowerCase())) throw new Error("TAG_EXISTS");
    }
    return fileName(slug);
  }
  async function ensureSession() {
    const {user}=await invoke("github_status");
    if (!info?.binding || Number(user?.id)!==info.binding.accountId) throw new Error("ACCOUNT_CHANGED");
  }
  function changed() { return !dirty || confirm(t.unsaved); }
  async function loadFile() {
    const token=++version;
    const path=creating || !selected ? null : fileName(selected);
    const binding=info.binding;
    const latestDrafts=await listTagDrafts(binding);
    const pending=latestDrafts.find(d=>d.path===path);
    const local=path ? (await read("tagMarkdown",[selected]))[0]?.markdown ?? null : null;
    let current=null;
    if (path && info.rights?.canWrite) {
      try { current=await api.get({...binding,path}); }
      catch(error) { if (/PERMISSION|ACCOUNT|AUTH|TARGET/.test(codeOf(error))) throw error; }
    }
    if (!live() || token!==version) return;
    drafts=latestDrafts;row=pending??null;snapshot=local;remote=current;
    initial=row?.markdown ?? current?.markdown ?? local ?? "";dirty=false;
    mustReview=row?.blockedReason==="REVIEW_REQUIRED";renderForm();
    if (!row && path) await showPublishedState(token,path);
  }
  async function showPublishedState(token,path) {
    const receipt=receipts.get(keyFor({...info.binding,path}));
    if (!live() || token!==version || !viewStatus) return;
    let state=receipt?.state, url=receipt?.pullRequestUrl, blobSha=receipt?.blobSha, proposed;
    if (receipt?.pullRequestUrl && info.rights?.canWrite) {
      try {
        const found=await api.find({...info.binding,path,operationId:receipt.operationId});
        if (found) { state=found.state;url=found.pullRequestUrl;blobSha=found.blobSha;proposed=found.markdown; }
      } catch(error) {
        if (codeOf(error)==="PROPOSAL_CLOSED") state="closed";
        else {if(live() && token===version)status(t.retry);return;}
      }
    }
    if (!live() || token!==version) return;
    if (state==="awaiting-review") {
      status(t.review);
      if (typeof proposed==="string") {
        const preview=el("details");preview.append(el("summary",t.proposed),el("pre",proposed));viewStatus.after(preview);
        if (remote===null && snapshot===null && !dirty) {initial=proposed;controls.querySelector("textarea").value=proposed;}
      }
    }
    else if (state==="closed") status(t.closed);
    else if (remote && remote.markdown===snapshot && (!blobSha || blobSha===remote.blobSha)) status(t.published);
    else if (state==="awaiting-publication" || (remote && remote.markdown!==snapshot)) status(t.publication);
    else status(snapshot!==null ? t.published : t.newState);
    const a=prLink(url,t);if(a)viewStatus.append(" ",a);
  }
  async function save(input) {
    await ensureSession();
    const path=selectedPath();
    const op={...info.binding,path,operationId:row?.operationId,baseMarkdown:row?.baseMarkdown??remote?.markdown??snapshot,baseSha:row?.baseSha??remote?.blobSha??null};
    if (Object.hasOwn(input,"markdown")) await checkMarkdown(input.markdown,read);
    else if (!input.fragment) throw new Error("INVALID_TAG_FRAGMENT");
    await ensureSession();
    const saved=row?.state==="conflict" ? await resolveTag(row,input.markdown) : await stageTag({...op,...input},row?.revision??0);
    if (!live()) return;
    selected=slugOf(path); creating=false;dirty=false;row=saved;
    await loadFile();
  }
  async function send(mode) {
    if (dirty) throw new Error("UNSAVED_CHANGES");
    if (mode==="proposal" && !confirm(t.submitProposal)) return;
    await ensureSession(); const pending=row;
    let result;
    try { result=await syncTag(pending,api,mode); }
    catch(error) {
      if (live() && info.accountId===pending.accountId) await loadFile();
      throw error;
    }
    if (result.state==="awaiting-publication" || result.state==="awaiting-review") {
      remember({accountId:pending.accountId,repositoryId:pending.repositoryId,branch:pending.branch},{...result,path:pending.path,operationId:pending.operationId});
    }
    if (!live() || info.accountId!==pending.accountId) return;
    await loadFile();
    if (result.state==="busy") status(t.busy);
    if (result.state==="pending") status(t.saved);
  }
  function renderForm() {
    if (!controls || !live()) return;
    controls.replaceChildren();
    const select=el("select");
    const choices=new Map(options.map(x=>[x.slug,x.title]));
    for (const draft of drafts) if (!choices.has(slugOf(draft.path))) choices.set(slugOf(draft.path),slugOf(draft.path));
    for(const r of receiptList(info.binding)) if(!choices.has(slugOf(r.path))) choices.set(slugOf(r.path),slugOf(r.path));
    if (info.mayDraft) choices.set("",t.newTag);
    if (!choices.size) return;
    for (const [slug,title] of choices) { const option=el("option",title); option.value=slug;select.append(option); }
    select.value=creating ? "" : selected;
    select.onchange=async()=>{
      if (busy || !changed()) { select.value=creating ? "" : selected;return; }
      selected=select.value;creating=!selected;newName="";dirty=false;
      try { await loadFile(); } catch(error) { status(message(error,t)); }
    };
    controls.append(field(t.select,select));
    let nameInput;
    if (creating) {
      nameInput=el("input");nameInput.value=newName;nameInput.maxLength=160;
      nameInput.oninput=()=>{newName=nameInput.value;};
      controls.append(field(t.fileName,nameInput));
    } else controls.append(el("code",fileName(selected)));
    viewStatus=el("p");viewStatus.setAttribute("role","status");
    controls.append(viewStatus);
    status(row?.state==="conflict" ? t.conflict : row?.blockedReason ? message(row.blockedReason,t) :
      row ? (info.rights?.protected ? t.saved+" "+(info.rights.canPropose ? t.protected : t.denied) : t.saved) : creating ? t.newState : t.published);
    const markdown=el("textarea");markdown.rows=10;markdown.spellcheck=false;markdown.value=initial;
    if (creating) markdown.placeholder="---\nfragments:\n  - J3,16\n---\n\n# …";
    markdown.readOnly=!info.mayDraft;
    markdown.oninput=()=>{dirty=markdownValue(markdown,initial)!==initial;};
    if (row?.state==="conflict") controls.append(...versions(row,t));
    controls.append(field(t.markdown,markdown));
    if (info.mayDraft) controls.append(addControl(row?.state==="conflict" ? t.resolve : t.save,
      ()=>save({markdown:markdownValue(markdown,initial)})));
    if (info.mayDraft && row?.state!=="conflict") {
      const ref=el("input");ref.value=queryFragment;ref.autocapitalize="off";ref.spellcheck=false;
      const example=el("small",t.format);
      controls.append(field(t.range,ref),example,addControl(t.stageAdd,async()=>{
        if (dirty) throw new Error("UNSAVED_CHANGES");
        // A single reference can be replayed against a newer remote revision. A range is an exact edit.
        const fragment=ref.value.trim().normalize("NFC");
        await checkRange(fragment,read);
        if (fragment.includes("-")) {
          const path=selectedPath(), original=initial||null;
          const match=range.exec(fragment), single=fragment.slice(0,fragment.lastIndexOf("-"));
          const draft=addTagFragments(original,path,[single]);
          const boundary=draft.indexOf("\n---",3);
          if (!match || boundary<0) throw new Error("INVALID_TAG_FORMAT");
          const nl=draft.includes("\r\n") ? "\r\n" : "\n";
          const source=original??draft;
          const insert=source.indexOf("\n---",3)+1;
          const text=original ? source.slice(0,insert)+"  - "+fragment+nl+source.slice(insert) : draft.replace("  - "+single+nl,"  - "+fragment+nl);
          await save({markdown:text});
        } else await save({fragment});
      }));
    }
    if (row?.state==="pending" && info.rights?.canWrite) {
      if (!mustReview && !info.rights.protected) controls.append(addControl(t.send,()=>send("direct")));
      if (info.rights.canPropose && (mustReview || info.rights.protected)) controls.append(addControl(t.propose,()=>send("proposal")));
    }
    controls.append(addControl(t.download,()=>exportFile((creating ? newName || "tag" : selected)+".md",markdownValue(markdown,initial),"text/markdown;charset=utf-8")));
    if (drafts.length) controls.append(addControl(t.export,async()=>{
      await ensureSession();exportFile("didaske-tag-drafts.json",await exportTagDrafts(info.binding),"application/json");
    }));
  }
  async function recheck(preserve=false) {
    const accessToken=++accessVersion;
    const next=await access(true);
    if (!live() || accessToken!==accessVersion) return;
    if (controls?.isConnected && preserve && next.accountId===info?.accountId && next.binding?.branch===info?.binding?.branch &&
      next.mayDraft===info?.mayDraft && next.rights?.protected===info?.rights?.protected &&
      next.rights?.canPropose===info?.rights?.canPropose) { info=next;return; }
    const token=++version;
    const recovery=preserve && dirty && next.accountId===info?.accountId && controls?.querySelector("textarea") ?
      {path:creating ? newName : selected,text:markdownValue(controls.querySelector("textarea"),initial)} : null;
    dirty=false;
    info=next;clear();
    // A normal reader must see only tags, not the owner's editing UI.
    const recoveryAvailable=info.binding && ((await listTagDrafts(info.binding)).length || receiptList(info.binding).length);
    if (!live() || accessToken!==accessVersion) return;
    section.hidden = !info.mayDraft && !recoveryAvailable;
    if (section.hidden) return;
    const details=el("details"), summary=el("summary",t.title);
    details.open=opened;details.append(summary,el("p",t.account+" · "+(info.login??info.accountId)));
    section.append(details);
    if (!info.rights?.canWrite) details.append(el("p",info.offline ? t.offline : t.readOnly));
    details.append(addControl(t.refresh,async()=>{if(changed()) await recheck();}));
    if(recovery) details.append(addControl(t.exportText,()=>exportFile((recovery.path||"tag")+".md",recovery.text,"text/markdown;charset=utf-8")));
    if (!info.binding) return;
    controls=el("div");controls.className="tag-form";details.append(controls);
    async function open() {
      if (!live() || token!==version) return;
      controls.replaceChildren(el("p",t.loading));
      const initialBinding=info.binding;
      const availableOptions=await read("tags");
      if (info.rights?.canPropose) {
        const remoteReceipts=await invoke("github_list_tag_submissions",initialBinding).catch(()=>[]);
        if (!live() || token!==version) return;
        for (const r of remoteReceipts) remember(initialBinding,r);
      }
      const available=await listTagDrafts(info.binding);
      if (!live() || token!==version) return;
      if (!info.mayDraft && !available.length && !receiptList(info.binding).length) {controls.replaceChildren();return;}
      options=info.mayDraft ? availableOptions : [];
      if (!info.mayDraft && !available.some(d=>slugOf(d.path)===selected)) selected="";
      if (!selected && !creating) selected=options[0]?.slug??(available[0] ? slugOf(available[0].path) : receiptList(info.binding)[0] ? slugOf(receiptList(info.binding)[0].path) : "");
      creating=!selected;
      await loadFile();
    }
    details.ontoggle=()=>{opened=details.open;if (opened && !controls.children.length) open().catch(e=>{if(live())controls.replaceChildren(el("p",message(e,t)));});};
    if (opened) await open();
  }
  const refresh=()=>recheck(true).catch(()=>{if(live())status(t.unknown);});
  window.addEventListener("focus",refresh,{signal});
  window.addEventListener(sessionEvent,()=>{clear();dirty=false;recheck().catch(()=>{});},{signal});
  window.addEventListener("beforeunload",event=>{if(dirty){event.preventDefault();event.returnValue="";}},{signal});
  window.addEventListener("didaske:prepare-update",event=>{if(dirty || busy) event.preventDefault();},{signal});
  document.addEventListener("click",event=>{
    const a=event.target.closest("a[href]"); if (!dirty || !a || a.target || event.metaKey || event.ctrlKey || a.hasAttribute("download")) return;
    if (!changed()) {event.preventDefault();event.stopImmediatePropagation();}
  },{capture:true,signal});
  recheck().catch(()=>{if(live()) {clear();section.hidden=true;}});
}
