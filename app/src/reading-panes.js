import { catalog } from "./i18n/index.js";
import { localized, parseRoute, pathFor } from "./routes.js";
import { esc } from "./views/html.js";
import { createDetails } from "./details.js";
import { beginContinuousActivity } from "./reader-loading.js";
import { createVerseSelection } from "./verse-selection.js";
import { mountContentNavigation, deferContextNavigation } from "./content-navigation.js";
import { currentHistory, visitHistory, historyTarget, restoreHistory } from "./tab-history.js";
import { newTab, readWorkspace, writeWorkspace } from "./workspace-state.js";

export function createReadingPanes(app, {load, mountDetail, mountPage, openPrimary, onActivate, onError, read, onChaptersLoaded=()=>{}, native=false}) {
  let storage, legacyStorage;
  try { legacyStorage = sessionStorage; } catch {}
  try { storage = native ? localStorage : legacyStorage; } catch {}
  const workspace = readWorkspace(storage,legacyStorage);
  const tab = () => workspace.tabs[workspace.index];
  const save = () => writeWorkspace(storage,workspace);
  const panes = new Map();
  let locale;
  const layout = document.createElement("div");
  layout.className = "reading-layout";
  layout.innerHTML = '<div class="reading-pane-tools"></div><div class="reading-row"></div>';
  const bar = layout.firstElementChild, row = layout.lastElementChild;
  const active = () => panes.get(tab().id);
  const localUrl = url => {
    const route = parseRoute(url);
    const original = new URL(url,location.href);
    const target = new URL(localized(route,route.locale),location.href);
    if (original.searchParams.has("sel")) target.searchParams.set("sel",original.searchParams.get("sel"));
    if (original.searchParams.has("continuous")) target.searchParams.set("continuous",original.searchParams.get("continuous"));
    if (!target.hash) target.hash = original.hash;
    return target.pathname+target.search+target.hash;
  };

  function createPane(entry) {
    let deferredAnchor=null;
    const pane = document.createElement("section");
    pane.className = "reading-pane";
    pane.innerHTML = '<div class="content-navigation" hidden></div><div class="pane-view"><div class="reading-pane-body" role="tabpanel" tabindex="0"></div></div>';
    const region = pane.querySelector(".reading-pane-body");
    const viewport = () => region.getBoundingClientRect();
    const position = () => region.scrollTop;
    const find = id => [...region.querySelectorAll("[data-pane-id],[id]")].find(el=>(el.dataset.paneId ?? el.id)===id);
    function remember(trigger) {
      const rect = viewport();
      const visible = el => el && el.getBoundingClientRect().bottom > rect.top && el.getBoundingClientRect().top < rect.bottom;
      let verse = trigger?.closest(".verse[id]");
      if (!region.contains(verse) || !visible(verse)) verse = [...region.querySelectorAll(".verse[id]")].find(visible);
      return {pixels:position(), id:verse?.dataset.paneId ?? verse?.id, offset:verse ? verse.getBoundingClientRect().top - rect.top : undefined};
    }
    function restore(anchor) {
      if (!anchor) return;
      const verse = anchor.id && find(anchor.id);
      let y = anchor.pixels;
      if (verse) {
        deferredAnchor=null;
        y = position() + verse.getBoundingClientRect().top - viewport().top - anchor.offset;
      } else if(anchor.id && continuousTask) {
        deferredAnchor=anchor;
      }
      region.scrollTo(0,y);
    }
    const detail = createDetails(pane,{load,save,mount:mountDetail,onError,remember,restore});
    const selection = createVerseSelection(url=>{
      const target=new URL(url,location.href);
      if (entry.continuous && parseRoute(url)?.kind==="chapter") target.searchParams.set("continuous","1");
      // A fragment that used to mark a search hit must not remain highlighted
      // after that selection has been explicitly cleared.
      if (!target.searchParams.has("sel") && /^#v[0-9]+$/.test(target.hash)) target.hash="";
      entry.url=target.pathname+target.search+target.hash;
      save();
      if (entry===tab()) onActivate(entry,{replace:true});
    });
    let mountedUrl, pending, timer, namespaced, continuousTask, chapterEditions, cleanupPage;
    function rememberCurrent() {
      if (!mountedUrl || !region.isConnected) return;
      entry.anchor=deferredAnchor??remember();
      entry.scroll=position();
      const history=currentHistory(entry);
      if(history?.url===entry.url)Object.assign(history,{scroll:entry.scroll,anchor:entry.anchor});
      save();
    }
    // A real user scroll overrides an unresolved saved reading position,
    // unlike scroll events caused by the provisional chapter-only restore.
    const cancelDeferred=()=>{deferredAnchor=null;};
    for(const event of ["wheel","touchstart","pointerdown"])region.addEventListener(event,cancelDeferred,{passive:true});
    region.addEventListener("keydown",event=>{
      if(["ArrowUp","ArrowDown","PageUp","PageDown","Home","End"," "].includes(event.key))cancelDeferred();
    });
    region.addEventListener("scroll",()=>{
      if (!timer) timer=setTimeout(()=>{timer=undefined;rememberCurrent();},150);
    },{passive:true});
    function identifiers(isActive) {
      pane.dataset.pane=isActive ? "main" : entry.id;
      region.id=isActive ? "reading-main" : "reading-"+entry.id;
      if (namespaced || !isActive) {
        if (namespaced !== !isActive) for (const element of region.querySelectorAll("[id]")) {
          const original=element.dataset.paneId ?? element.id;
          element.dataset.paneId=original;
          element.id=isActive ? original : entry.id+"-"+original;
        }
      }
      namespaced=!isActive;
      if (detail.panel && detail.panel.tagName!=="DIALOG")
        detail.panel.id=isActive ? "dock" : "dock-"+entry.id;
    }
    function jump(url,offset) {
      deferredAnchor=null;
      const route=parseRoute(url);
      let anchor="";
      try {anchor=decodeURIComponent(new URL(url,location.href).hash.slice(1));} catch {}
      const target=anchor ? find(anchor) : entry.continuous && route.kind==="chapter" ?
        region.querySelector('.passage[data-chapter="'+route.chapter+'"]') : null;
      if (anchor && target && !new URL(url,location.href).searchParams.has("sel")) target.classList.add("pane-fragment");
      if (offset==null && target) region.scrollBy(0,target.getBoundingClientRect().top-viewport().top);
      else region.scrollTo(0,offset ?? 0);
    }
    function openSavedDetail(route) {
      if (entry.detail && !detail.panel && (entry.edge!=="floating" || entry===tab())) {
        const target=parseRoute(entry.detail);
        if (target) void detail.show(entry,{...target,locale:route.locale}).catch(error=>{detail.remove();onError(error);});
      }
    }
    const toolbar=pane.querySelector(".content-navigation");
    function refreshNavigation(route) {
      if(deferContextNavigation(toolbar,()=>refreshNavigation(route)))return;
      const body=region.querySelector("[data-body]");
      const picker=toolbar.querySelector(".edition-switcher");
      if(picker) {
        // Restore the original long edition label before mounting it again.
        const summary=picker.querySelector("summary");
        const selected=chapterEditions?.find(row=>row.source_id===route.source);
        if(selected)summary.textContent=catalog[route.locale].translation+" · "+route.source;
        body.querySelector(":scope > span[hidden][data-search-context]")?.remove();
        body.prepend(picker);
        if(chapterEditions)for(const link of picker.querySelectorAll("a[href]")){
          const old=parseRoute(link.getAttribute("href"));
          const edition=chapterEditions.find(row=>row.source_id===old?.source);
          if(!edition)continue;
          const kind=edition.chapters.includes(route.chapter)?"chapter":edition.chapters.length?"book":"translation";
          link.href=pathFor({...route,kind,source:edition.source_id});
        }
      }
      mountContentNavigation(toolbar,region,route,entry,{read,load,openPrimary});
    }
    function canJump(route) {
      const existing=mountedUrl && parseRoute(mountedUrl);
      return Boolean(chapterEditions && entry.continuous && route.kind==="chapter" && existing?.kind==="chapter" &&
        ["locale","source","book"].every(key=>existing[key]===route[key]) &&
        region.querySelector('.passage[data-chapter="'+route.chapter+'"]'));
    }
    function jumpExisting(route,url,anchor,offset) {
      mountedUrl=entry.url=url;
      for(const passage of region.querySelectorAll(".passage[data-chapter]")) {
        const chapter=Number(passage.dataset.chapter);
        for(const verse of passage.querySelectorAll(".verse[id]")){
          const suffix=(verse.dataset.paneId ?? verse.id).match(/v(\d+)$/)?.[1];
          if(!suffix)continue;
          verse.classList.remove("pane-fragment");
          const original=(chapter===route.chapter?"":"c"+chapter+"-")+"v"+suffix;
          verse.dataset.paneId=original;verse.id=namespaced?entry.id+"-"+original:original;
        }
      }
      selection.mount(region,route,url);
      refreshNavigation(route);
      if(anchor)restore(anchor);else jump(url,offset);
      rememberCurrent();
    }
    async function addSurroundings(route,data,token) {
      const activity=beginContinuousActivity(region,route,route,true,catalog[route.locale]);
      try {
        const full=await data.surroundings(activity.bounds);
        if(continuousTask!==token || !panes.has(entry.id) || !region.isConnected)return;
        const body=region.querySelector("[data-body]"), requested=body.querySelector('.passage[data-chapter="'+route.chapter+'"]');
        if(!requested || full.missing)return;
        const anchor=deferredAnchor??remember();
        const doc=new DOMParser().parseFromString(full.body,"text/html");
        const before=[],after=[];
        for(const chapter of doc.querySelectorAll(".passage[data-chapter]")){
          const number=Number(chapter.dataset.chapter);
          if(number<route.chapter)before.push(chapter);
          if(number>route.chapter)after.push(chapter);
        }
        activity.finish();
        requested.before(...before);requested.after(...after);
        for(const pager of body.querySelectorAll(":scope > .pager"))pager.remove();
        chapterEditions=full.chapterEditions;
        region.querySelector("h1").textContent=entry.title=full.title;
        // New IDs must be namespaced even when the pane is already inactive.
        namespaced=undefined;identifiers(entry===tab());
        selection.mount(region,route,entry.url);
        refreshNavigation(route);
        continuousTask=null;
        deferredAnchor=null;
        restore(anchor);
        tools();onChaptersLoaded();rememberCurrent();
      }catch(error){if(continuousTask===token && region.isConnected)onError(error);}
      finally{
        if(continuousTask===token){continuousTask=null;deferredAnchor=null;rememberCurrent();}
        activity.finish();
      }
    }
    function mount(route,data,content,url) {
      pending=null;continuousTask=null;deferredAnchor=null;chapterEditions=undefined;
      const oldRoute=mountedUrl && parseRoute(mountedUrl);
      if (oldRoute && oldRoute.locale!==route.locale) detail.remove();
      mountedUrl=url;
      entry.title=data.title;
      entry.url=url;
      cleanupPage?.();
      region.replaceChildren(...content);
      namespaced=false;
      selection.mount(region,route,url,Boolean(data.surroundings));
      if (route.kind==="chapter" && region.querySelector(".passage")) {
        const toggle=document.createElement("label");
        toggle.className="continuous";
        toggle.innerHTML='<input type="checkbox" data-continuous '+(entry.continuous ? "checked" : "")+'> '+esc(catalog[route.locale].continuous);
        region.querySelector(".edition-switcher,.edition-line")?.after(toggle);
        toggle.onchange=event=>{
          activate(entry);
          const anchor=remember(), verse=anchor.id && find(anchor.id);
          const currentRoute=parseRoute(entry.url) ?? route;
          const chapter=Number(verse?.closest(".passage")?.dataset.chapter) || currentRoute.chapter;
          entry.continuous=event.target.checked;
          anchor.id=anchor.id?.replace(/c\d+-v(\d+)$/,"v$1");
          const target=new URL(pathFor({...currentRoute,chapter}),location.href);
          if (entry.continuous) target.searchParams.set("continuous","1");
          // Preserve selections in the chosen chapter; continuous URLs also
          // restore selections from other chapters in the same book.
          const prior=new URL(entry.url,location.href).searchParams.get("sel");
          if (prior) {
            const ids=JSON.parse(prior).filter(id=>entry.continuous || id[2]===chapter);
            if (ids.length) target.searchParams.set("sel",JSON.stringify(ids));
          }
          save();
          openPrimary(target.pathname+target.search,{anchor,replace:true});
        };
      }
      mountContentNavigation(pane.querySelector(".content-navigation"),region,route,entry,{read,load,openPrimary});
      identifiers(entry===tab());
      openSavedDetail(route);
      cleanupPage=mountPage(region,route,entry===tab());
      save();
      if(data.surroundings){
        const token=continuousTask={};
        // Give the requested chapter a paint before background reads.
        requestAnimationFrame(()=>{if(continuousTask===token && region.isConnected)void addSurroundings(route,data,token);});
      }
    }
    async function hydrate() {
      if (mountedUrl || pending || !entry.url) return;
      const url=entry.url, route=parseRoute(url);
      if (!route) return;
      const task=pending={};
      try {
        const data=await load(route,entry.continuous);
        if (pending!==task || !panes.has(entry.id)) return;
        const doc=new DOMParser().parseFromString(data.html,"text/html");
        mount(route,data,[doc.querySelector("#reader > main"),doc.querySelector("#reader > footer")].filter(Boolean),url);
        // Wait until the persistent layout is attached after navigation.
        requestAnimationFrame(()=>{if (region.isConnected) entry.anchor ? restore(entry.anchor) : jump(url,entry.scroll);});
        tools();
      } catch(error) {if (pending===task) {pending=null;onError(error);}}
    }
    function deactivate() {
      // A detached modal is kept in tab state, but cannot block another tab.
      if (detail.panel?.tagName==="DIALOG") detail.remove();
      identifiers(false);
    }
    return {entry,pane,region,selection,detail,position,remember,savedAnchor:()=>deferredAnchor??remember(),restore,jump,rememberCurrent,identifiers,openSavedDetail,mount,hydrate,deactivate,canJump,jumpExisting,disposePage:()=>{cleanupPage?.();cleanupPage=null;}};
  }

  function ensure() {
    for (const entry of workspace.tabs) {
      if (!panes.has(entry.id)) panes.set(entry.id,createPane(entry));
      const p=panes.get(entry.id);
      if (!p.pane.isConnected && p.pane.parentElement!==row) row.append(p.pane);
    }
  }
  function tools() {
    const t=catalog[locale];
    if (!t) return;
    const back=historyTarget(tab(),-1),forward=historyTarget(tab(),1);
    bar.innerHTML='<button data-history="-1" aria-label="'+esc(t.historyBack)+'" title="'+esc(t.historyBack)+'" '+(back?'':'disabled')+'>←</button><button data-history="1" aria-label="'+esc(t.historyForward)+'" title="'+esc(t.historyForward)+'" '+(forward?'':'disabled')+'>→</button><div role="tablist" aria-label="'+esc(t.tabs)+'">'+workspace.tabs.map((entry,i)=>{
      const route=entry.url && parseRoute(entry.url);
      const name=esc([route?.source,entry.title ?? t.mainPanel].filter(Boolean).join(" · "));
      const close=workspace.tabs.length>1 && i===workspace.index ? '<button data-close-tab aria-label="'+esc(t.closeTab)+'" title="'+esc(t.closeTab)+'">×</button>' : "";
      return '<button id="tab-'+esc(entry.id)+'" role="tab" aria-controls="'+(entry===tab()?"reading-main":"reading-"+esc(entry.id))+'" data-tab="'+i+'" aria-selected="'+(entry===tab())+'" tabindex="'+(entry===tab()?0:-1)+'" title="'+name+'">'+name+'</button>'+close;
    }).join("")+'</div><button data-new-tab title="'+esc(t.newTab)+'" aria-label="'+esc(t.newTab)+'">＋<span>'+esc(t.newTab)+'</span></button>';
    for (const p of panes.values()) {
      p.region.setAttribute("aria-labelledby","tab-"+p.entry.id);
      p.pane.setAttribute("aria-label",p.entry.title ?? t.mainPanel);
    }
    const selected=bar.querySelector('[aria-selected="true"]');
    const tablist=selected?.parentElement;
    if (tablist && selected.offsetLeft < tablist.scrollLeft) tablist.scrollLeft=selected.offsetLeft;
    else if (tablist && selected.offsetLeft+selected.offsetWidth > tablist.scrollLeft+tablist.clientWidth) tablist.scrollLeft=selected.offsetLeft+selected.offsetWidth-tablist.clientWidth;
    const nav=bar;
    nav?.querySelector(".selection-tools")?.remove();
    if (nav && active()) nav.append(active().selection.tools);
  }
  function activate(entry,notify=true) {
    const index=workspace.tabs.indexOf(entry);
    if (index<0 || index===workspace.index) return false;
    active()?.rememberCurrent();
    active()?.deactivate();
    workspace.index=index;
    if(entry.url) locale=parseRoute(entry.url)?.locale ?? locale;
    active()?.identifiers(true);
    save();
    if (notify) onActivate(entry,{});
    tools();
    if (entry.url && notify) active()?.openSavedDetail(parseRoute(entry.url));
    return true;
  }
  row.addEventListener("pointerdown",event=>{
    const pane=event.target.closest(".reading-pane");
    const p=[...panes.values()].find(item=>item.pane===pane);
    if (p) activate(p.entry);
  });
  row.addEventListener("focusin",event=>{
    const pane=event.target.closest(".reading-pane");
    const p=[...panes.values()].find(item=>item.pane===pane);
    if (p) activate(p.entry);
  });
  layout.addEventListener("keydown",event=>{
    if (!event.target.closest("[data-tab]") || !["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
    event.preventDefault();
    const n=workspace.tabs.length,i=workspace.index;
    activate(workspace.tabs[{ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[event.key]]);
    bar.querySelector('[aria-selected=true]')?.focus({preventScroll:true});
  });
  bar.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-history")) {
      const current=tab(), delta=Number(button.dataset.history), target=historyTarget(current,delta);
      if(!target)return;
      active()?.rememberCurrent();
      openPrimary(target.url,{historyIndex:current.historyIndex+delta,anchor:target.anchor,offset:target.scroll,replace:true});
    } else if (button.hasAttribute("data-new-tab")) {
      const current=tab(), target=new URL(current.url,location.href);
      target.searchParams.delete("sel");target.searchParams.delete("continuous");
      const entry=newTab(target.pathname+target.search+target.hash);
      workspace.tabs.push(entry);
      ensure();
      activate(entry,false);
      openPrimary(entry.url,{switching:true});
    } else if (button.hasAttribute("data-close-tab")) {
      const current=tab(), index=workspace.index, next=workspace.tabs[index===0?1:index-1];
      activate(next);
      panes.get(current.id)?.detail.remove();
      panes.get(current.id)?.disposePage();
      panes.get(current.id)?.pane.remove();
      panes.delete(current.id);
      workspace.tabs.splice(workspace.tabs.indexOf(current),1);
      workspace.index=workspace.tabs.indexOf(next);
      save();tools();
    } else if (button.hasAttribute("data-tab")) activate(workspace.tabs[Number(button.dataset.tab)]);
  });
  window.addEventListener("pagehide",()=>{for(const p of panes.values()) p.rememberCurrent();});
  document.addEventListener("visibilitychange",()=>{if(document.hidden) for(const p of panes.values()) p.rememberCurrent();});

  return {
    position:()=>active()?.position() ?? 0, current:tab,
    canJump:route=>active()?.canJump(route), jumpExisting:(...args)=>{active()?.jumpExisting(...args);tools();},
    visit(url,mode,index) {
      const entry=tab();
      if(index!==undefined)restoreHistory(entry,index);
      visitHistory(entry,{url:localUrl(url)},mode);
      save();tools();
    },
    historyIndex:()=>tab().historyIndex,
    refresh:tools, anchor:()=>active()?.savedAnchor(), save:()=>active()?.rememberCurrent(),
    select(id) {const entry=workspace.tabs.find(item=>item.id===id);return entry ? activate(entry,false) : false;},
    activateFor(element) {
      const p=[...panes.values()].find(p=>p.pane.contains(element));
      if (p) activate(p.entry);
    },
    reopenSavedDetail(route) {active()?.openSavedDetail(route);},
    show(route,anchor) {return active()?.detail.show(tab(),route,anchor) ?? Promise.resolve();},
    closeDetail() {active()?.detail.close(tab());},
    escape() {if (active()?.detail.panel && !document.querySelector("dialog[open]")) active().detail.close(tab());},
    restore(offset,anchor) {if (anchor) active().restore(anchor);else active().jump(location.href,offset);},
    mount(route,data) {
      locale=route.locale;
      ensure();
      const reader=app.querySelector("#reader");
      const content=[reader.querySelector(":scope > main"),reader.querySelector(":scope > footer")].filter(Boolean);
      const entry=tab(), url=localUrl(location.href);
      if (!currentHistory(entry)) visitHistory(entry,{url});
      if (entry.url!==url) delete entry.anchor;
      reader.append(layout);
      active().mount(route,data,content,url);
      for (const p of panes.values()) {
        p.identifiers(p.entry===entry);
        if (p.entry!==entry) void p.hydrate();
      }
      tools();
    }
  };
}
