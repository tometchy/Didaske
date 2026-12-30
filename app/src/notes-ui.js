import { getPreference, setPreference, getPending, saveNote, exportPending, resolveNote, localNotes, saveLocalNote, adoptLocalNotes, importLocalNotes } from "./outbox.js";
import { takePrivateNote } from "./private-search.js";
import { popup } from "./content-navigation.js";
import { catalog } from "./i18n/index.js";
import { pathFor } from "./routes.js";
import { historyLabel, showNoteHistory } from "./notes-history.js";
import { syncOne } from "./notes-sync.js";
import { connectPrivateNotes, needsInstallation, noteTitle } from "./notes-onboarding.js";

const strings = {
  pl: {
    title:"Logowanie przez GitHub",
    webWarning:"UWAGA: Notatki są zapisywane tylko w tej przeglądarce. Nie są synchronizowane ani przechowywane permanentnie. Usunięcie danych przeglądarki spowoduje ich utratę. Aby synchronizować, pobierz aplikację Didaske.",
    localWarning:"UWAGA: Notatki nie są synchronizowane, dopóki nie zalogujesz się przez GitHub. Są zapisywane na tym urządzeniu niezależnie od aktualizacji Biblii i aplikacji.",
    guide:"Aplikacja – pobieranie i instrukcja logowania", notesLink:"Przejdź do notatek",
    example:"# Moja pierwsza notatka\n\nTu możesz zapisywać przemyślenia, cytaty i odnośniki do Biblii. Zmień ten tekst lub utwórz nową notatkę.",
    steps:"Kliknij przycisk poniżej. Otworzy się GitHub w przeglądarce. Wpisz kod pokazany w Didaske, zaloguj się (lub utwórz konto) i potwierdź dostęp aplikacji. Jeśli pojawi się wybór repozytorium, wybierz wyłącznie Notes, jeśli już je masz. Jeśli go nie masz, wróć do Didaske – aplikacja spróbuje utworzyć prywatne Notes automatycznie. Po powrocie lokalne notatki zostaną przypisane do tego konta i wysłane do prywatnego Notes.",
    exportLocal:"Eksportuj lokalne notatki",importLocal:"Importuj notatki z pliku",imported:"Zaimportowano notatki.", syncing:"Synchronizowanie lokalnych notatek…",
    titleLocal:"Notatki lokalne", configuration:"Logowanie wymaga zarejestrowanej aplikacji GitHub z włączonym Device Flow.",
    signIn:"Zaloguj przez GitHub", cancel:"Anuluj", code:"Wpisz ten kod na github.com/login/device",
    intro:"Zaloguj się lub utwórz konto w GitHub. Didaske zapisuje notatki w prywatnym miejscu o nazwie Notes. Jeśli go nie masz, aplikacja spróbuje utworzyć je automatycznie.",
    connecting:"Przygotowywanie prywatnych notatek…", authorize:"Potwierdź dostęp w GitHub",
    consent:"Jeśli GitHub poprosi o dostęp do repozytoriów, wybierz Only select repositories i tylko Notes. Nie wybieraj All repositories. Jeśli Notes nie ma na liście, wróć tutaj i ponów próbę. Nie udzielaj dostępu do innych repozytoriów.",
    unsafe:"Nie można bezpiecznie połączyć notatek. Sprawdź, czy Notes nadal jest Twoim prywatnym repozytorium i nie zmieniło nazwy ani domyślnej gałęzi.",
    retryConnect:"Spróbuj ponownie", remoteNotes:"Twoje notatki", loadingNotes:"Ładowanie notatek…", noNotes:"Nie masz jeszcze zsynchronizowanych notatek.", more:"Pokaż więcej", untitled:"Notatka",
    newNote:"Nowa notatka", save:"Zapisz na urządzeniu", send:"Synchronizuj", edit:"Otwórz",
    export:"Eksportuj oczekujące zmiany", pending:"Oczekujące zmiany", clean:"Brak oczekujących zmian.",
    saved:"Zapisano na tym urządzeniu.", synced:"Zapisano i sprawdzono w GitHub.", editor:"Treść Markdown",
    offline:"Praca lokalna", connected:"Połączono z GitHub", logout:"Wyloguj", failed:"Nie udało się wykonać operacji.",
    retry:"Zmiany pozostają na urządzeniu.", conflict:"Konflikt wersji", resolve:"Zachowaj wybraną treść jako rozwiązanie",
    mine:"Zapis lokalny", remote:"Wersja z GitHub", alternative:"Inna zmiana lokalna", load:"Otwórz plik z repozytorium",
    active:"Notatkę można zapisać na tym urządzeniu także bez internetu.", exportText:"Pobierz tekst edytora", busy:"Synchronizacja trwa w innym oknie."
  },
  en: {
    title:"Sign in with GitHub",
    webWarning:"WARNING: Notes are saved only in this browser. They are not synchronized or permanent. Clearing browser data will remove them. Download the Didaske application to synchronize notes.",
    localWarning:"WARNING: Notes are not synchronized until you sign in with GitHub. Your notes are saved on this device independently of Bible and app updates.",
    guide:"Application – download and sign-in instructions", notesLink:"Open notes",
    example:"# My first note\n\nSave your reflections, quotations and Bible links here. Edit this text or create a new note.",
    steps:"Click the button below. GitHub opens in your browser. Enter the code shown in Didaske, sign in (or create an account) and authorize the app. If asked to select repositories, choose only Notes if it already exists. If it does not, return to Didaske – the app will try to create private Notes automatically. On return, local notes will be assigned to this account and uploaded to private Notes.",
    exportLocal:"Export local notes",importLocal:"Import notes from a file",imported:"Notes imported.", syncing:"Synchronizing local notes…",
    titleLocal:"Local notes", configuration:"Sign-in requires a registered GitHub App with Device Flow enabled.",
    signIn:"Sign in with GitHub", cancel:"Cancel", code:"Enter this code at github.com/login/device",
    intro:"Sign in or create a GitHub account. Didaske saves notes in a private place called Notes. If you do not have one, the app will try to create it automatically.",
    connecting:"Preparing private notes…", authorize:"Confirm access in GitHub",
    consent:"If GitHub asks for repository access, choose Only select repositories and only Notes. Do not select All repositories. If Notes is not listed, return here and retry. Do not grant access to unrelated repositories.",
    unsafe:"The notes cannot be connected safely. Check that Notes is still your private repository and that its name and default branch have not changed.",
    retryConnect:"Try again", remoteNotes:"Your notes", loadingNotes:"Loading notes…", noNotes:"You do not have any synchronized notes yet.", more:"Show more", untitled:"Note",
    newNote:"New note", save:"Save on this device", send:"Synchronize", edit:"Open",
    export:"Export pending changes", pending:"Pending changes", clean:"No pending changes.",
    saved:"Saved on this device.", synced:"Saved and verified on GitHub.", editor:"Markdown text",
    offline:"Working locally", connected:"Connected to GitHub", logout:"Sign out", failed:"Could not complete the operation.",
    retry:"Pending edits remain on this device.", conflict:"Conflicting versions", resolve:"Save selected text as the resolution",
    mine:"Local text", remote:"GitHub version", alternative:"Other local edit", load:"Open a repository file",
    active:"You can save notes on this device while offline.", exportText:"Download editor text", busy:"Another window is synchronizing."
  }
};

function notifyAccountChange() {
  const topic="didaske-github-session";
  window.dispatchEvent(new Event(topic));
  if (typeof BroadcastChannel==="function") {
    const channel=new BroadcastChannel(topic);
    channel.postMessage("changed");
    channel.close();
  }
}

function node(tag, text) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  return element;
}

function download(text, filename, type) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const anchor = node("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mountNotes(parent, locale, {native=true,application=false}={}) {
  if (!parent || parent.querySelector(".private-notes")) return;
  const t = strings[locale];
  const panel = node("section");
  panel.className = "private-notes";
  const content = node("div"), status = node("p");
  status.setAttribute("role","status");
  if (application) panel.append(node("h2",t.title));
  panel.append(content,status);
  const body=parent.querySelector("[data-body]") ?? parent;
  if (application) body.prepend(panel);
  else body.replaceChildren(panel);
  let session, binding, connected = false, pollGeneration = 0, editor;
  let attemptedAccount = null, connectionError = null, renderGeneration = 0, waitingConsent = false;
  let editedText, savedText, activeActions = 0, historyDialog;
  let noteChoices=[], currentNote;
  const toolbar=!application && parent.closest(".reading-pane")?.querySelector(".content-navigation");
  const nav=catalog[locale];
  function registerNote(path,label,action) {
    const existing=noteChoices.find(item=>item.path===path);
    if(existing)Object.assign(existing,{label,action});
    else noteChoices.push({path,label,action});
    refreshNoteNavigation();
  }
  function refreshNoteNavigation() {
    if(!toolbar)return;
    const prev=toolbar.querySelector("[data-content-previous]"),next=toolbar.querySelector("[data-content-next]"),place=toolbar.querySelector("[data-choose-place]");
    if(!prev||!next||!place)return;
    toolbar.hidden=!currentNote;
    const index=noteChoices.findIndex(item=>item.path===currentNote);
    const open=async item=>{
      if(!item||activeActions)return;
      activeActions++;
      try{await item.action();}catch{status.textContent=t.failed;}finally{activeActions--;}
    };
    for(const [button,item] of [[prev,noteChoices[index-1]],[next,index>=0&&noteChoices[index+1]]]){
      button.disabled=!item;button.onclick=()=>open(item);
    }
    place.disabled=false;place.querySelector("span").textContent=noteChoices[index]?.label??t.untitled;
    place.setAttribute("aria-label",place.querySelector("span").textContent+" · "+nav.choosePlace);
    place.onclick=()=>{
      const dialog=popup(nav.choosePlace,place),list=dialog.querySelector(".dialog-content");
      list.classList.add("location-options");
      for(const item of noteChoices){const choice=node("button",item.label);choice.type="button";choice.onclick=()=>{dialog.close();void open(item);};list.append(choice);}
    };
  }
  const guard = event => {
    if (activeActions || (editedText?.isConnected && editedText.value !== savedText)) event.preventDefault();
    if (!activeActions && !panel.isConnected) window.removeEventListener("didaske:prepare-update", guard);
  };
  window.addEventListener("didaske:prepare-update", guard);
  const invoke = (cmd,args) => window.__TAURI__.core.invoke(cmd,args);
  const get = args => invoke("github_get_note", args);
  const put = args => invoke("github_put_note", args);

  function button(label, action, container = content) {
    const b = node("button",label);
    b.type = "button";
    b.addEventListener("click", async () => {
      activeActions++;
      b.disabled = true;
      try { await action(); }
      catch (error) { status.textContent = t.failed + " " + String(error?.message ?? error) + " " + t.retry; }
      finally { activeActions--; b.disabled = false; }
    });
    container.append(b);
    return b;
  }

  function hasUnsavedEditor() {
    return Boolean(editedText?.isConnected && editedText.value!==savedText);
  }
  function confirmDiscardEditor() {
    return !hasUnsavedEditor() || window.confirm(locale==="pl"?"Porzucić niezapisane zmiany?":"Discard unsaved changes?");
  }
  async function openEditor(row,anonymous=false) {
    if(!confirmDiscardEditor())return;
    historyDialog?.close();
    currentNote=row.path;
    const known=noteChoices.find(item=>item.path===row.path);
    if(known)known.label=noteTitle(row.markdown,t.untitled);
    else registerNote(row.path,noteTitle(row.markdown,t.untitled),()=>openEditor(row,anonymous));
    refreshNoteNavigation();
    editor?.remove();
    editor = node("section");
    content.append(editor);
    editor.append(node("h3",noteTitle(row.markdown,t.newNote)));
    const label = node("label",t.editor);
    const text = node("textarea");
    text.rows = 12;
    text.value = row.markdown;
    editedText = text;
    savedText = text.value;
    label.append(text);
    editor.append(label);
    if (row.state === "conflict") {
      const versions = [[t.mine,row.markdown],...(row.alternatives ?? []).map(a=>[t.alternative,a.markdown])];
      if (row.remote) versions.push([t.remote,row.remote.markdown]);
      for (const [name,body] of versions) {
        const details = node("details");
        details.append(node("summary",name),node("pre",body));
        editor.append(details);
      }
    }
    let writing=Promise.resolve();
    async function saveCurrent() {
      text.readOnly = true;
      try {
        if (anonymous) {
          await writing;
          if(savedText!==text.value) row=await saveLocalNote(row,text.value);
        } else if (row.state === "conflict") {
          const remote = Object.hasOwn(row,"remote") ? row.remote : {blobSha:row.baseSha,markdown:row.baseMarkdown};
          await resolveNote(row,text.value,remote);
        } else {
          await saveNote({...row,markdown:text.value},row.revision);
        }
        if (editedText === text) savedText = text.value;
        if (!anonymous && connected) {
          const pending=(await getPending(row.accountId)).find(item=>item.path===row.path && item.repositoryId===row.repositoryId && item.branch===row.branch);
          if (pending?.state==="pending") {
            try { await syncOne(pending,{get,put}); } catch { /* Saved locally; retry remains available. */ }
          }
        }
        await show(); status.textContent = t.saved;
      } finally {
        text.readOnly = false;
      }
    }
    button(row.state === "conflict" ? t.resolve : t.save,saveCurrent,editor);
    if(!anonymous && (row.baseSha || row.state)) {
      const trigger=button(historyLabel(locale),()=>{
        const target={accountId:row.accountId,repositoryId:row.repositoryId,branch:row.branch,path:row.path};
        const isCurrent=()=>panel.isConnected && editedText===text && text.isConnected && currentNote===row.path &&
          Number(session?.id)===row.accountId && binding?.repositoryId===row.repositoryId && binding?.branch===row.branch;
        historyDialog=showNoteHistory({locale,trigger,
          load:args=>invoke("github_note_history",{...target,...args}),currentText:()=>text.value,
          pending:Boolean(row.state) || text.value!==savedText,
          isCurrent,canRestore:()=>isCurrent() && connected && !activeActions && row.state!=="conflict",
          restore:async markdown=>{
            if(!isCurrent() || !connected || activeActions || row.state==="conflict")throw Error("STALE_EDITOR");
            activeActions++;
            try {
              const fresh=await invoke("github_status");
              if(Number(fresh.user?.id)!==row.accountId || !isCurrent() || !connected)throw Error("ACCOUNT_CHANGED");
              // Do not rebase against current remote text: preserve the editor's
              // original base SHA and revision so conflicts remain detectable.
              text.value=markdown;await saveCurrent();
            } finally {activeActions--;}
          }});
      },editor);
      trigger.disabled=!session || !connected;
      if(trigger.disabled)trigger.title=locale==="pl"?"Historia jest niedostępna bez połączenia.":"History is unavailable offline.";
    }
    button(t.exportText, () => download(text.value,row.path.split("/").pop(),"text/markdown;charset=utf-8"),editor);
    if (anonymous) {
      text.addEventListener("input",()=>{
        const value=text.value;
        activeActions++;
        writing=writing.catch(()=>{}).then(async()=>{
          row=await saveLocalNote(row,value);
          if (editedText===text) savedText=value;
          status.textContent=t.saved;
        }).catch(()=>{status.textContent=t.failed+" "+t.retry;}).finally(()=>{activeActions--;});
      });
    }
    text.focus();
  }

  function navLink(label,kind) {
    const a=node("a",label); a.href=pathFor({kind,locale}); return a;
  }
  function warning() {
    const box=node("p",native?t.localWarning:t.webWarning);
    box.className="notes-warning"; box.setAttribute("role","alert");
    box.append(" ",navLink(t.guide,"application"));
    content.append(box);
  }
  async function showLocal(current) {
    const notes=await localNotes(t.example);
    if (!current()) return;
    content.append(node("h3",t.titleLocal));
    button(t.newNote,async()=>{
      const row=await saveLocalNote({path:"kdzj/notes/"+crypto.randomUUID()+".md",revision:0},"");
      await openEditor(row,true);
    });
    const requestedPath=takePrivateNote(null,parent.closest(".reading-pane-body"));
    for (const row of notes) {
      const title=noteTitle(row.markdown,t.untitled);
      const open=()=>openEditor(row,true);
      registerNote(row.path,title,open);button(title,open);
      if(row.path===requestedPath)await open();
    }
    button(t.exportLocal,async()=>download(JSON.stringify({formatVersion:1,notes:await localNotes(t.example)},null,2),"didaske-local-notes.json","application/json"));
  }
  function importControl() {
    const label=node("label",t.importLocal+" ");
    const input=node("input"); input.type="file";input.accept=".json,application/json";
    input.onchange=async()=>{
      try {
        const file=input.files[0];if(!file)return;
        if(file.size>5*1024*1024)throw Error("FILE_TOO_LARGE");
        const data=JSON.parse(await file.text());
        if(data.formatVersion!==1)throw Error("INVALID_NOTE");
        await importLocalNotes(data.notes);
        await show(true);
        status.textContent=t.imported;
      } catch {status.textContent=t.failed;}
    };
    label.append(input);content.append(label);
  }

  async function show(retry = false) {
    noteChoices=[];currentNote=undefined;refreshNoteNavigation();
    const generation = ++renderGeneration;
    const current = () => panel.isConnected && generation === renderGeneration;
    if (!native) {
      content.replaceChildren(); warning(); await showLocal(current);
      if(current())importControl();
      return;
    }
    const info = await invoke("github_status");
    if (!current()) return;
    if ((session?.id ?? null) !== (info.user?.id ?? null)) {
      connected = false;
      attemptedAccount = null;
      connectionError = null;
      waitingConsent = false;
    }
    session = info.user;
    const selectedAccount = session ? Number(session.id) : await getPreference("notes","offlineAccount");
    const previous = selectedAccount ? await getPreference("notes-account",String(selectedAccount)) : null;
    if (!current()) return;
    binding = previous;
    content.replaceChildren();
    if (!info.configured) {
      if(application) content.append(node("p",t.configuration));
      else {warning();await showLocal(current);if(current())importControl();}
      return;
    }
    if (!session) {
      if (application) {
        content.append(node("p",t.intro),node("p",t.steps),node("p",t.consent));
        button(t.signIn,login);
      } else {warning();button(t.signIn,login);}
    } else {
      const account = session;
      if (!connected && (retry || attemptedAccount !== Number(account.id))) {
        attemptedAccount = Number(account.id);
        content.append(node("p",t.connecting));
        activeActions++;
        try {
          const next = await connectPrivateNotes(invoke,account,binding);
          const fresh = await invoke("github_status");
          if (!current() || Number(fresh.user?.id) !== Number(account.id)) return;
          await setPreference("notes-account",String(next.accountId),next);
          await setPreference("notes","offlineAccount",next.accountId);
          if (!current()) return;
          binding = next;
          // Seed once, even when the account had no Notes before this login.
          await localNotes(t.example);
          const verified=await invoke("github_status");
          if(!current() || Number(verified.user?.id)!==binding.accountId) return;
          const adopted=await adoptLocalNotes(binding);
          connected = true;
          if (adopted.length) status.textContent=t.syncing;
          const queued=(await getPending(binding.accountId)).filter(row=>row.kind==="note-upsert" && row.repositoryId===binding.repositoryId && row.branch===binding.branch && row.state==="pending");
          for (const operation of queued) {
            try {await syncOne(operation,{get,put});} catch {status.textContent=t.retry;}
          }
          connectionError = null;
          waitingConsent = false;
        } catch (error) {
          if (!current()) return;
          connectionError = error;
        } finally { activeActions--; }
        content.replaceChildren();
      }
      content.append(node("p",t.connected + " · " + session.login));
      button(t.logout, async () => {
        renderGeneration++;
        await invoke("github_logout");
        await setPreference("notes","offlineAccount",null);
        notifyAccountChange();
        connected=false; attemptedAccount=null; waitingConsent=false; await show();
      });
      if (!connected) {
        const errorCode = String(connectionError?.message ?? connectionError);
        content.append(node("p",["UNSAFE_NOTES_REPOSITORY","REPOSITORY_CHANGED"].includes(errorCode) ? t.unsafe : t.failed));
        if (needsInstallation(connectionError)) {
          content.append(node("p",t.consent));
          button(t.authorize, async () => {
            waitingConsent = true;
            try { await invoke("github_open_installation",{accountId:Number(account.id)}); }
            catch (e) { waitingConsent = false; throw e; }
          });
        }
        button(t.retryConnect, () => show(true));
        if (!application) warning();
      }
    }
    if (application && !connected) return;
    if (application && connected) {
      content.append(navLink(t.notesLink,"personalNotes"));
    }
    if (connected && retry) {
      // Retrying/importing also dispatches prior pending work without losing it.
      for (const operation of await adoptLocalNotes(binding)) {
        try {await syncOne(operation,{get,put});} catch {status.textContent=t.retry;}
      }
    }
    if (!binding) {
      await showLocal(current);
      if(current())importControl();
      return;
    }
    if (!application) importControl();
    content.append(node("p",t.active));
    const target = { accountId:binding.accountId, repositoryId:binding.repositoryId, branch:binding.branch };
    button(t.newNote, () => openEditor({...target,path:"kdzj/notes/"+crypto.randomUUID()+".md",markdown:"",baseSha:null,revision:0}));
    const rows = (await getPending(binding.accountId)).filter(row => row.kind === "note-upsert");
    if (!current()) return;
    const localRows = rows.filter(r => r.repositoryId === target.repositoryId && r.branch === target.branch);
    const requestedPath=takePrivateNote(target,parent.closest(".reading-pane-body"));
    if (session && connected) {
      const list = node("section");
      content.append(list);
      async function loadNotes() {
        list.replaceChildren(node("h3",t.remoteNotes),node("p",t.loadingNotes));
        try {
          const files = await invoke("github_list_notes",target);
          if (!current()) return;
          const remote = files.map(f => typeof f === "string" ? f : f.path)
            .filter(path => !localRows.some(row => row.path === path));
          list.replaceChildren(node("h3",t.remoteNotes));
          if (!files.length) list.append(node("p",t.noNotes));
          const openRemote=path=>async ()=>{
            const existing = (await getPending(target.accountId)).find(r => r.kind === "note-upsert" && r.path === path && r.repositoryId === target.repositoryId && r.branch === target.branch);
            if (!current()) return;
            if (existing) return openEditor(existing);
            const note = await get({...target,path});
            if (!current()) return;
            if (!note) throw new Error("NOT_FOUND");
            return openEditor({...target,path,markdown:note.markdown,baseMarkdown:note.markdown,baseSha:note.blobSha,revision:0});
          };
          // Register the whole authorized list without downloading private content.
          // Titles for non-visible entries are resolved only when opened.
          for(const [index,path] of remote.entries())registerNote(path,t.untitled+" "+(index+1),openRemote(path));
          if(remote.includes(requestedPath))await openRemote(requestedPath)();
          let offset = 0;
          async function page() {
            const end = Math.min(offset+8,remote.length);
            for (;offset<end && current();offset++) {
              const path = remote[offset];
              const fallback = t.untitled + " " + (offset+1);
              const open=openRemote(path);
              const b=button(fallback,open,list);
              // Retrieve only the visible page's titles; never persist synchronized text.
              try {
                const note = await get({...target,path});
                if (current() && note) {b.textContent = noteTitle(note.markdown,fallback);registerNote(path,b.textContent,open);}
              } catch { /* The reader can retry by opening the note. */ }
            }
            if (offset<remote.length && current()) {
              const more = button(t.more,async () => { more.remove(); await page(); },list);
            }
          }
          await page();
        } catch {
          if (!current()) return;
          list.replaceChildren(node("h3",t.remoteNotes),node("p",t.failed));
          button(t.retryConnect,loadNotes,list);
        }
      }
      void loadNotes();
    }
    content.append(node("h3",t.pending));
    if (!rows.length) content.append(node("p",t.clean));
    for (const row of localRows) {
      const line = node("div");
      line.append(node("span",(row.state === "conflict" ? t.conflict+" · " : "")+noteTitle(row.markdown,t.untitled)));
      registerNote(row.path,noteTitle(row.markdown,t.untitled),()=>openEditor(row));
      button(t.edit,() => openEditor(row),line);
      if (row.state === "pending" && session && connected) button(t.send, async () => {
        const result = await syncOne(row,{get,put});
        await show();
        status.textContent = ({synced:t.synced, conflict:t.conflict,busy:t.busy,pending:t.retry})[result];
      },line);
      content.append(line);
      if(row.path===requestedPath)await openEditor(row);
    }
    if (rows.length) button(t.export, async () => download(await exportPending(binding.accountId,"note-upsert"),"didaske-pending.json","application/json"));
  }

  window.addEventListener("didaske-github-session",function accountChanged() {
    if (!panel.isConnected) {window.removeEventListener("didaske-github-session",accountChanged);return;}
    historyDialog?.close();
    if (!activeActions && (!editedText?.isConnected || editedText.value===savedText))
      void show().catch(()=>{status.textContent=t.failed;});
  });
  window.addEventListener("focus",function resumeConsent() {
    if (!panel.isConnected) { window.removeEventListener("focus",resumeConsent); return; }
    if (waitingConsent && !activeActions) {
      waitingConsent = false;
      void show(true).catch(() => { status.textContent=t.failed; });
    }
  });

  async function login() {
    // The sign-in button itself holds one action. Do not replace an editor
    // while another save or import is still running.
    if(activeActions>1 || !confirmDiscardEditor())return;
    const original=editedText?.isConnected?editedText:null;
    const approved=original?.value;
    const wasReadOnly=original?.readOnly;
    const attempt = ++pollGeneration;
    let start;
    if(original)original.readOnly=true;
    try {
      start=await invoke("github_start");
      // A different editor or a new modification may have appeared while
      // the native authorization window was opening. Never discard it.
      if(attempt!==pollGeneration || !panel.isConnected || activeActions>1 ||
         (hasUnsavedEditor() && (editedText!==original || editedText.value!==approved))) {
        await invoke("github_logout");
        return;
      }
    } finally {if(original)original.readOnly=wasReadOnly;}
    renderGeneration++;
    content.replaceChildren(node("p",t.intro), node("p",t.code), node("strong",start.userCode));
    button(t.cancel,async () => { pollGeneration++; await invoke("github_logout"); await show(); });
    const expiry = Date.now()+start.expiresIn*1000;
    let interval = start.interval;
    while (Date.now()<expiry && attempt===pollGeneration && panel.isConnected) {
      await new Promise(resolve=>setTimeout(resolve,interval*1000));
      if (attempt !== pollGeneration || !panel.isConnected) return;
      const response = await invoke("github_poll");
      if (response.user) { notifyAccountChange(); await show(); return; }
      interval = response.interval || interval;
      if (!["pending","slow_down","authorization_pending"].includes(response.state)) throw new Error(response.state);
    }
    if (attempt===pollGeneration && panel.isConnected) { await invoke("github_logout"); await show(); }
  }
  show().catch(() => { status.textContent = t.failed; });
}
