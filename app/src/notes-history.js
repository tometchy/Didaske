import { popup } from "./content-navigation.js";

const labels = {
  en:{history:"History", loading:"Loading saved versions…", empty:"No synchronized versions yet.", more:"Load older versions",
    deleted:"Deleted version", unavailable:"Unsupported version (too large or not UTF-8)", saved:"Saved version", pending:"The editor contains local or pending changes, not a saved version.",
    compare:"Compare with the editor", before:"Previous version (− removed)", after:"Current editor (+ added)",
    restore:"Restore as a new version", confirm:"Restore this text as a new version? Existing history is preserved. Unsaved editor text will be replaced.",
    offline:"History is unavailable offline.", denied:"Access to saved versions is unavailable.", changed:"History has changed. Close and reopen to refresh.",
    failed:"Could not load saved versions. Try again.", same:"The texts are identical."},
  pl:{history:"Historia zmian", loading:"Ładowanie zapisanych wersji…", empty:"Nie ma jeszcze zsynchronizowanych wersji.", more:"Wczytaj starsze wersje",
    deleted:"Usunięta wersja", unavailable:"Nieobsługiwana wersja (za duża lub nie w UTF-8)", saved:"Zapisana wersja", pending:"Edytor zawiera lokalne lub oczekujące zmiany, nie zapisaną wersję.",
    compare:"Porównaj z edytorem", before:"Poprzednia wersja (− usunięto)", after:"Obecny edytor (+ dodano)",
    restore:"Przywróć jako nową wersję", confirm:"Przywrócić ten tekst jako nową wersję? Historia zostanie zachowana. Niezapisany tekst edytora zostanie zastąpiony.",
    offline:"Historia jest niedostępna bez połączenia.", denied:"Brak dostępu do zapisanych wersji.", changed:"Historia uległa zmianie. Zamknij i otwórz ponownie.",
    failed:"Nie udało się wczytać zapisanych wersji. Spróbuj ponownie.", same:"Teksty są identyczne."}
};
export const historyLabel=locale=>labels[locale].history;

// Match shared leading/trailing lines; show the differing middle verbatim.
// This bounded comparison does not hide a change or consume quadratic memory.
export function compareVersions(before,after) {
  const a=before.split("\n"),b=after.split("\n");
  let start=0,end=0;
  while(start<a.length && start<b.length && a[start]===b[start])start++;
  while(end<a.length-start && end<b.length-start && a[a.length-end-1]===b[b.length-end-1])end++;
  return {removed:a.slice(start,a.length-end),added:b.slice(start,b.length-end),same:before===after};
}
function element(tag,text) {
  const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;
}
export function showNoteHistory({locale,trigger,load,currentText,pending,canRestore,restore,isCurrent}) {
  const t=labels[locale],dialog=popup(t.history,trigger);
  dialog.classList.add("note-history");
  const content=dialog.querySelector(".dialog-content");
  if(pending)content.append(element("p",t.pending));
  const status=element("p"),list=element("div"),preview=element("section"),more=element("button",t.more);
  status.setAttribute("role","status");more.type="button";more.hidden=true;
  content.append(status,list,more,preview);
  let page=1,snapshot=null,busy=false,restoring=false,restoreButton;
  const live=()=>dialog.open && dialog.isConnected && isCurrent();
  const versionLabel=version=>version.unavailable===true?t.unavailable:version.markdown===null?t.deleted:t.saved;
  function select(version) {
    if(!live())return;
    restoreButton=null;
    preview.replaceChildren(element("h3",versionLabel(version)));
    if(version.unavailable===true || version.markdown===null)return;
    const text=element("pre",version.markdown);
    text.tabIndex=0;
    preview.append(text);
    const comparison=element("details");
    comparison.append(element("summary",t.compare));
    comparison.addEventListener("toggle",()=>{
      if(!comparison.open)return;
      const diff=compareVersions(version.markdown,currentText());
      comparison.replaceChildren(element("summary",t.compare));
      if(diff.same)comparison.append(element("p",t.same));
      else comparison.append(element("h4",t.before),element("pre",diff.removed.map(line=>"− "+line).join("\n")),
        element("h4",t.after),element("pre",diff.added.map(line=>"+ "+line).join("\n")));
    });
    preview.append(comparison);
    const button=element("button",t.restore);button.type="button";restoreButton=button;
    button.disabled=restoring || !canRestore();
    button.onclick=async()=>{
      if(!live() || restoring || !canRestore() || !window.confirm(t.confirm))return;
      restoring=true;button.disabled=true;
      try{await restore(version.markdown);dialog.close();}
      catch{if(live())status.textContent=t.failed;}
      finally{restoring=false;if(restoreButton)restoreButton.disabled=!canRestore();}
    };
    preview.append(button);
  }
  async function next() {
    if(busy||!live())return;
    busy=true;more.disabled=true;status.textContent=t.loading;
    try{
      const data=await load({page,snapshot});
      if(!live())return;
      if(!Array.isArray(data.versions) || typeof data.snapshot!=="string")throw Error("INVALID_HISTORY");
      snapshot=data.snapshot;
      for(const version of data.versions){
        const date=new Date(version.date);
        if(!Number.isFinite(date.getTime()) || !(version.markdown===null || typeof version.markdown==="string"))continue;
        const caption=new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeStyle:"short"}).format(date);
        const choice=element("button",caption+" · "+(versionLabel(version)));choice.type="button";
        if(version.unavailable!==true && version.markdown!==null)choice.append(element("small",version.markdown.trim().slice(0,120)));
        choice.onclick=()=>select(version);list.append(choice);
      }
      status.textContent=page===1 && !list.children.length?t.empty:"";
      page++;more.hidden=!data.hasMore;
    }catch(error){
      if(!live())return;
      const code=String(error?.message??error);
      status.textContent=code==="NETWORK_ERROR"?t.offline:code==="HISTORY_CHANGED"?t.changed:
        /ACCOUNT_CHANGED|SESSION_CHANGED|REPOSITORY_CHANGED|UNSAFE_NOTES_REPOSITORY|HTTP_40[134]|INSTALLATION_ACCESS_REQUIRED/.test(code)?t.denied:t.failed;
      more.hidden=code==="HISTORY_CHANGED" || status.textContent===t.denied;
    }finally{busy=false;more.disabled=false;}
  }
  more.onclick=()=>void next();
  void next();
  return dialog;
}
