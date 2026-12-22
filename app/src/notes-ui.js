import { getPreference, setPreference, getPending, saveNote, exportPending, resolveNote } from "./outbox.js";
import { syncOne } from "./notes-sync.js";
import { connectPrivateNotes, needsInstallation, noteTitle } from "./notes-onboarding.js";

const strings = {
  pl: {
    title:"Prywatne notatki", configuration:"Logowanie wymaga zarejestrowanej aplikacji GitHub z włączonym Device Flow.",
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
    title:"Private notes", configuration:"Sign-in requires a registered GitHub App with Device Flow enabled.",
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

export function mountNotes(parent, locale) {
  if (!parent || parent.querySelector(".private-notes")) return;
  const t = strings[locale];
  const panel = node("section");
  panel.className = "private-notes";
  const content = node("div"), status = node("p");
  status.setAttribute("role","status");
  panel.append(node("h2",t.title),content,status);
  (parent.querySelector(".page") ?? parent).append(panel);
  let session, binding, connected = false, pollGeneration = 0, editor;
  let attemptedAccount = null, connectionError = null, renderGeneration = 0, waitingConsent = false;
  let editedText, savedText, activeActions = 0;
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

  async function openEditor(row) {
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
    button(row.state === "conflict" ? t.resolve : t.save, async () => {
      text.readOnly = true;
      try {
        if (row.state === "conflict") {
          const remote = Object.hasOwn(row,"remote") ? row.remote : {blobSha:row.baseSha,markdown:row.baseMarkdown};
          await resolveNote(row,text.value,remote);
        } else {
          await saveNote({...row,markdown:text.value},row.revision);
        }
        if (editedText === text) savedText = text.value;
        await show(); status.textContent = t.saved;
      } finally {
        text.readOnly = false;
      }
    },editor);
    button(t.exportText, () => download(text.value,row.path.split("/").pop(),"text/markdown;charset=utf-8"),editor);
    text.focus();
  }

  async function show(retry = false) {
    const generation = ++renderGeneration;
    const current = () => panel.isConnected && generation === renderGeneration;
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
    if (!info.configured) { content.append(node("p",t.configuration)); return; }
    if (!session) {
      content.append(node("p",t.intro));
      button(t.signIn, login);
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
          connected = true;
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
        notifyAccountChange();
        await setPreference("notes","offlineAccount",null);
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
      }
    }
    if (!binding) return;
    content.append(node("p",t.active));
    const target = { accountId:binding.accountId, repositoryId:binding.repositoryId, branch:binding.branch };
    button(t.newNote, () => openEditor({...target,path:"kdzj/notes/"+crypto.randomUUID()+".md",markdown:"",baseSha:null,revision:0}));
    const rows = (await getPending(binding.accountId)).filter(row => row.kind === "note-upsert");
    if (!current()) return;
    const localRows = rows.filter(r => r.repositoryId === target.repositoryId && r.branch === target.branch);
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
          let offset = 0;
          async function page() {
            const end = Math.min(offset+8,remote.length);
            for (;offset<end && current();offset++) {
              const path = remote[offset];
              const fallback = t.untitled + " " + (offset+1);
              const b = button(fallback,async () => {
                const existing = (await getPending(target.accountId)).find(r => r.kind === "note-upsert" && r.path === path && r.repositoryId === target.repositoryId && r.branch === target.branch);
                if (!current()) return;
                if (existing) return openEditor(existing);
                const note = await get({...target,path});
                if (!current()) return;
                if (!note) throw new Error("NOT_FOUND");
                return openEditor({...target,path,markdown:note.markdown,baseMarkdown:note.markdown,baseSha:note.blobSha,revision:0});
              },list);
              // Retrieve only the visible page's titles; never persist synchronized text.
              try {
                const note = await get({...target,path});
                if (current() && note) b.textContent = noteTitle(note.markdown,fallback);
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
      button(t.edit,() => openEditor(row),line);
      if (row.state === "pending" && session && connected) button(t.send, async () => {
        const result = await syncOne(row,{get,put});
        await show();
        status.textContent = ({synced:t.synced, conflict:t.conflict,busy:t.busy,pending:t.retry})[result];
      },line);
      content.append(line);
    }
    if (rows.length) button(t.export, async () => download(await exportPending(binding.accountId,"note-upsert"),"didaske-pending.json","application/json"));
  }

  window.addEventListener("focus",function resumeConsent() {
    if (!panel.isConnected) { window.removeEventListener("focus",resumeConsent); return; }
    if (waitingConsent && !activeActions) {
      waitingConsent = false;
      void show(true).catch(() => { status.textContent=t.failed; });
    }
  });

  async function login() {
    const attempt = ++pollGeneration;
    const start = await invoke("github_start");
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
