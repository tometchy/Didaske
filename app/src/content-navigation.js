import { catalog } from "./i18n/index.js";
import { parseRoute, pathFor } from "./routes.js";
import { esc } from "./views/html.js";

const roots = {
  home:"translation", catalog:"translation", translation:"translation", chapter:"translation", book:"translation", verse:"catalog",
  passage:"literature", literaryDivision:"literature", literaryEdition:"literature",
  entry:"dictionary", family:"dictionary", dictionaryLetter:"dictionary", tag:"tags"
};
const intermediate = new Set(["catalog","translation","book","literature","literatureFilter","literaryAuthor","author","work","literaryWork","literaryEdition","dictionary","dictionaryLetter"]);
const icon = name => '<i class="ui-icon '+name+'" aria-hidden="true"></i>';
export function popup(label, trigger) {
  const dialog = document.createElement("dialog");
  dialog.className = "compact-dialog";
  dialog.setAttribute("aria-label",label);
  dialog.innerHTML = '<div class="dialog-heading"><strong>'+esc(label)+'</strong><button type="button" class="dialog-close" aria-label="'+esc(catalog[document.documentElement.lang].close)+'">×</button></div><div class="dialog-content"></div>';
  dialog.querySelector(".dialog-close").onclick=()=>dialog.close();
  dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();});
  // Search inputs may consume the browser's native Escape (clear value)
  // instead of dismissing the modal. Always provide a single Escape exit.
  dialog.addEventListener("keydown",event=>{
    if(event.key==="Escape" && !event.isComposing){
      event.preventDefault();event.stopPropagation();dialog.close();
    }
  });
  dialog.addEventListener("close",()=>{dialog.remove();if(trigger?.isConnected)trigger.focus({preventScroll:true});});
  (document.getElementById("app") ?? document.body).append(dialog);
  dialog.showModal();
  return dialog;
}

const contextDialogs=new WeakMap();

// During a background chapter load the context controls can be inside an
// open dialog. Refresh after they have returned to their owning reading pane.
export function deferContextNavigation(toolbar,refresh) {
  const state=contextDialogs.get(toolbar);
  if(!state)return false;
  if(state.dialog.open){state.refresh=refresh;return true;}
  state.release();
  return false;
}

export function mountContentNavigation(toolbar, region, route, entry, {read,load,openPrimary}) {
  const t = catalog[route.locale], kind=route.kind;
  const previous=contextDialogs.get(toolbar);
  if(previous){previous.refresh=null;previous.release();previous.dialog.close();}
  toolbar.replaceChildren();
  toolbar.hidden = true;
  const body=region.querySelector("[data-body]");
  if (!body) return;
  const edition=body.querySelector(":scope > .edition-switcher");
  const continuous=body.querySelector(":scope > .continuous");
  const layers=body.querySelector(":scope > .layer-selector");
  const rootKind=roots[kind];
  const bibleIndex=["home","catalog","translation"].includes(kind);
  const selectedSource=route.source ?? edition?.dataset.searchContext?.match(/(?:^| )translation:([^ ]+)/)?.[1];
  if (!rootKind && !continuous && !layers && kind!=="personalNotes") return;
  toolbar.hidden=false;
  const control=(name,label,content)=>{
    const b=document.createElement("button"); b.type="button";b.dataset[name]="";b.title=label;b.setAttribute("aria-label",label);b.innerHTML=content;return b;
  };
  const prev=control("contentPrevious",t.previous,icon("chevron-left"));
  const next=control("contentNext",t.next,icon("chevron-right"));
  const place=control("choosePlace",t.choosePlace,'<span>'+esc(bibleIndex ? t.chooseBook : region.querySelector("h1")?.textContent ?? entry.title)+'</span>'+icon("chevron-down"));
  place.className="content-place";
  place.setAttribute("aria-label",place.querySelector("span").textContent+" · "+t.choosePlace);
  const tools=control("contextTools",t.contextTools,icon("sliders"));
  const setNeighbor=(button,href)=>{
    button.disabled=!href;
    button.onclick=href?()=>openPrimary(href):null;
  };
  prev.disabled=next.disabled=true;
  const neighbors=body.querySelector(".pager:not(.search-pager)");
  if(neighbors) {
    for(const a of neighbors.querySelectorAll("a")) {
      const isPrevious=a.textContent.startsWith("←") || a.textContent.trim()===t.previous;
      setNeighbor(isPrevious?prev:next,a.href);
    }
    if(kind==="chapter" && neighbors===body.querySelector(":scope > .pager") && neighbors.nextElementSibling?.classList.contains("passage")) neighbors.classList.add("top-chapter-pager");
  }
  async function sameGroup() {
    if(kind==="entry") {
      const rows=await read("dictionaryPage",[Array.from(route.key)[0]]);
      const i=rows.findIndex(r=>r.form_key===route.key);
      if(i>=0){
        const initial=Array.from(route.key)[0];
        let before=rows[i-1],after=rows[i+1];
        if(!before||!after){
          const initials=await read("dictionaryInitials"),index=initials.findIndex(row=>row.initial===initial);
          if(!before&&index>0)before=(await read("dictionaryPage",[initials[index-1].initial])).at(-1);
          if(!after&&index>=0&&initials[index+1])after=(await read("dictionaryPage",[initials[index+1].initial]))[0];
        }
        for(const [button,row] of [[prev,before],[next,after]])setNeighbor(button,row&&pathFor({...route,key:row.form_key}));
      }
    } else if(kind==="tag") {
      const rows=await read("tags"),i=rows.findIndex(r=>r.slug===route.slug);
      if(i>=0)for(const [button,row] of [[prev,rows[i-1]],[next,rows[i+1]]])setNeighbor(button,row&&pathFor({...route,slug:row.slug}));
    } else if(kind==="chapter" && !neighbors && entry.continuous) {
      const chapters=[...body.querySelectorAll(".passage[data-chapter]")].map(node=>Number(node.dataset.chapter));
      const i=chapters.indexOf(route.chapter);
      if(i>=0)for(const [button,chapter] of [[prev,chapters[i-1]],[next,chapters[i+1]]])setNeighbor(button,chapter&&pathFor({...route,chapter}));
    }
  }
  void sameGroup().catch(()=>{});
  place.disabled=!rootKind;
  place.onclick=()=>{
    if(!rootKind)return;
    const dialog=popup(t.choosePlace,place), content=dialog.querySelector(".dialog-content");
    const start={...route,kind:rootKind,...(rootKind==="translation" && selectedSource ? {source:selectedSource} : {})};
    let version=0;
    async function show(target,back) {
      const request=++version;
      content.textContent=t.searchLoading;
      try {
        const data=await load(target);
        if(!dialog.open || request!==version)return;
        const doc=new DOMParser().parseFromString(data.html,"text/html");
        content.replaceChildren();
        if(back){
          const button=control("pickerBack",t.previous,icon("arrow-left"));button.onclick=()=>show(back.target,back.back);content.append(button);
        }
        const list=document.createElement("div");list.className="location-options";
        for(const link of doc.querySelectorAll("[data-body] .grid a")){
          const destination=parseRoute(link.getAttribute("href"));
          if(!destination)continue;
          link.removeAttribute("data-detail");
          // Preserve the reader's edition when picking a division from the same work.
          if ((kind==="literaryDivision" || kind==="literaryEdition") && ["literaryWork","work"].includes(destination.kind) &&
              (destination.author===route.author || destination.kind==="work" && route.author==="ignatius") && destination.work===route.work) {
            destination.kind="literaryEdition";destination.author=route.author;destination.edition=route.edition;link.href=pathFor(destination);
          }
          if(intermediate.has(destination.kind))link.setAttribute("data-picker-step","");
          link.addEventListener("click",event=>{
            if(intermediate.has(destination.kind)){
              event.preventDefault();event.stopPropagation();void show(destination,{target,back});
            } else dialog.close();
          },true);
          list.append(link);
        }
        content.append(list);
      } catch { if(request===version)content.textContent=t.dataError; }
    }
    void show(start,null);
  };
  toolbar.append(prev,place);
  if(edition){
    // Leave lightweight search metadata in the body; move the actual picker, not a clone.
    const marker=document.createElement("span");
    marker.hidden=true;
    for(const name of ["searchContext","searchLabels"])if(edition.dataset[name])marker.dataset[name]=edition.dataset[name];
    edition.before(marker);
    const summary=edition.querySelector("summary");
    if(summary){
      const label=summary.textContent;
      const context=edition.dataset.searchContext ?? "";
      const language=context.match(/lang:([^ ]+)/)?.[1];
      const shortLabel=selectedSource ?? (context.includes("translation:") ? label.split(" · ")[1] : (language==="grc" ? "GR" : language?.toUpperCase())) ?? label.split(" · ")[1] ?? label;
      summary.textContent=shortLabel;
      summary.setAttribute("aria-label",shortLabel+" · "+label);
    }
    toolbar.append(edition);
  }
  toolbar.append(next,tools);
  if(kind==="personalNotes") { tools.disabled=true; toolbar.hidden=true; return; }
  tools.disabled=!continuous&&!layers;
  tools.onclick=()=>{
    const dialog=popup(t.contextTools,tools),content=dialog.querySelector(".dialog-content");
    for(const element of [continuous,layers].filter(Boolean)){
      if(element.tagName==="DETAILS")element.open=true;
      content.append(element);
    }
    const state={dialog,refresh:null,release(){
      if(contextDialogs.get(toolbar)!==state)return;
      contextDialogs.delete(toolbar);
      if(body.isConnected)for(const element of [continuous,layers].filter(Boolean))body.prepend(element);
    }};
    contextDialogs.set(toolbar,state);
    dialog.addEventListener("close",()=>{
      if(contextDialogs.get(toolbar)!==state)return;
      state.release();
      state.refresh?.();
    });
  };
  // Context controls remain in the DOM for state updates but occupy no reading space.
  for(const element of [continuous,layers].filter(Boolean))element.classList.add("context-option");
}
