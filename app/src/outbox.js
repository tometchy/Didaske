// Only unsent operations contain private text. Opening Pages creates no personal account.
const name = "didaske-local";
const pending = "pending_changes";
const leases = "sync_leases";
let opening;

function database() {
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      const changes = db.createObjectStore(pending, { keyPath: ["accountId", "operationId"] });
      changes.createIndex("target", ["accountId", "repositoryId", "branch", "path"], { unique: true });
      changes.createIndex("account", "accountId");
      db.createObjectStore(leases, { keyPath: "accountId" });
      db.createObjectStore("preferences", { keyPath: ["scope", "key"] });
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => { blocked = true; reject(new Error("STORAGE_BLOCKED")); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => { db.close(); opening = undefined; };
      db.onclose = () => { opening = undefined; };
      resolve(db);
    };
  }).catch(error => { opening = undefined; throw error; });
  return opening;
}

function resultOf(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact(stores, mode, work) {
  const db = await database();
  const tx = db.transaction(stores, mode, mode === "readwrite" ? { durability: "strict" } : {});
  const completion = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error("STORAGE_ABORTED"));
  });
  try {
    const [value] = await Promise.all([work(tx), completion]);
    return value;
  } catch (error) {
    try { tx.abort(); } catch { /* A storage failure may have aborted already. */ }
    throw error;
  }
}

export function getPreference(scope, key) {
  return transact("preferences", "readonly", async tx =>
    (await resultOf(tx.objectStore("preferences").get([scope, key])))?.value);
}

export function setPreference(scope, key, value) {
  return transact("preferences", "readwrite", tx => resultOf(tx.objectStore("preferences").put({ scope, key, value })));
}

export function getPending(accountId) {
  if (!Number.isSafeInteger(accountId) || accountId < 1) throw new Error("INVALID_ACCOUNT");
  return transact(pending, "readonly", tx => resultOf(tx.objectStore(pending).index("account").getAll(accountId)));
}

export async function hashText(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
}

export async function saveNote({ accountId, repositoryId, branch, path, markdown, baseSha = null, baseMarkdown = null }, expectedRevision) {
  if (![accountId, repositoryId].every(id => Number.isSafeInteger(id) && id > 0) ||
      typeof branch !== "string" || !branch || !/^kdzj\/notes\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.md$/i.test(path) ||
      typeof markdown !== "string" || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new Error("INVALID_NOTE");
  const payloadHash = await hashText(markdown);
  return transact(pending, "readwrite", async tx => {
    const store = tx.objectStore(pending);
    const old = await resultOf(store.index("target").get([accountId, repositoryId, branch, path]));
    const record = old ?? {
      accountId, repositoryId, branch, path, operationId: crypto.randomUUID(), revision: 0,
      formatVersion: 1, kind: "note-upsert", state: "pending", baseSha, baseMarkdown,
      createdAt: new Date().toISOString(), alternatives: []
    };
    if (record.revision !== expectedRevision || record.state === "conflict") {
      if (!old) throw new Error("STALE_EDITOR"); // Keep the caller's unsaved buffer.
      if (record.payloadHash === payloadHash || record.alternatives.some(item => item.payloadHash === payloadHash)) return record;
      record.alternatives.push({ markdown, payloadHash, expectedRevision, baseSha });
      record.state = "conflict";
    } else {
      Object.assign(record, { markdown, payloadHash });
    }
    record.updatedAt = new Date().toISOString();
    record.revision++;
    await resultOf(store.put(record));
    return record;
  });
}

// Tag payloads are prepared outside the transaction. The target index serializes
// even two first saves, while the revision protects an editor that was left open.
export function savePendingTag(draft, expectedRevision, resolution = false) {
  return transact(pending, "readwrite", async tx => {
    const store = tx.objectStore(pending);
    const target = [draft.accountId, draft.repositoryId, draft.branch, draft.path];
    const old = await resultOf(store.index("target").get(target));
    const now = new Date().toISOString();
    if ((!old && expectedRevision !== 0) || (old && old.kind !== "public-tag-update") ||
        (draft.operationId && old?.operationId !== draft.operationId)) throw new Error("STALE_EDITOR");
    if (resolution && (old?.state !== "conflict" || old.revision !== expectedRevision || old.operationId !== draft.operationId)) throw new Error("STALE_EDITOR");
    if (!resolution && old?.state === "pending" && old.payloadHash === draft.payloadHash &&
        JSON.stringify(old.fragments) === JSON.stringify(draft.fragments)) return old;
    let record;
    if (old && !resolution && (old.revision !== expectedRevision || old.state === "conflict")) {
      const variant = { markdown: draft.markdown, fragments: draft.fragments, payloadHash: draft.payloadHash, baseSha: draft.baseSha, expectedRevision };
      const identical = item => item.payloadHash === variant.payloadHash && JSON.stringify(item.fragments) === JSON.stringify(variant.fragments);
      if (identical(old) || old.alternatives.some(identical)) return old;
      record = { ...old, state: "conflict", alternatives: [...old.alternatives, variant] };
    } else {
      const separateProposal = resolution && Boolean(old.proposal);
      const operationId = separateProposal ? crypto.randomUUID() : old?.operationId ?? crypto.randomUUID();
      if (separateProposal) await resultOf(store.delete([old.accountId, old.operationId]));
      record = { ...draft, kind: "public-tag-update", formatVersion: 1, operationId,
        proposalStarted: !separateProposal && Boolean(old?.proposalStarted),
        blockedReason: old?.blockedReason ?? null,
        state: "pending", createdAt: old?.createdAt ?? now, alternatives: [] };
    }
    record.revision = (old?.revision ?? 0) + 1;
    record.updatedAt = now;
    await resultOf(store.put(record));
    return record;
  });
}

export function acquireLease(accountId, ownerId, ttl = 30000) {
  if (!ownerId || !Number.isSafeInteger(ttl) || ttl < 1) throw new Error("INVALID_LEASE");
  return transact(leases, "readwrite", async tx => {
    const store = tx.objectStore(leases);
    const before = await resultOf(store.get(accountId));
    const now = Date.now();
    if (before?.ownerId && before.until > now) return null;
    const lease = { accountId, ownerId, fence: (before?.fence ?? 0) + 1, until: now + ttl };
    await resultOf(store.put(lease));
    return lease;
  });
}

function sameLease(a, b) {
  return a && b && a.ownerId === b.ownerId && a.fence === b.fence && a.accountId === b.accountId;
}

export function renewTagLease(operation, lease, mode) {
  return transact([pending, leases], "readwrite", async tx => {
    const store = tx.objectStore(leases);
    const current = await resultOf(store.get(operation.accountId));
    if (!sameLease(current, lease) || current.until <= Date.now()) return false;
    const row = await resultOf(tx.objectStore(pending).get([operation.accountId, operation.operationId]));
    if (row?.kind !== "public-tag-update" || row.state !== "pending" || row.revision !== operation.revision || row.payloadHash !== operation.payloadHash) return false;
    if (row.blockedReason || (mode === "proposal" && !row.proposalStarted)) {
      await resultOf(tx.objectStore(pending).put({ ...row, blockedReason: null, proposalStarted: row.proposalStarted || mode === "proposal" }));
    }
    await resultOf(store.put({ ...current, until: Date.now() + 90000 }));
    return true;
  });
}

export function recordTagBlock(operation, reason, lease) {
  return transact([pending, leases], "readwrite", async tx => {
    const current = await resultOf(tx.objectStore(leases).get(operation.accountId));
    if (!sameLease(current, lease) || current.until <= Date.now()) return false;
    const store = tx.objectStore(pending);
    const row = await resultOf(store.get([operation.accountId, operation.operationId]));
    if (row?.kind !== "public-tag-update" || row.state !== "pending" || row.revision !== operation.revision || row.payloadHash !== operation.payloadHash) return false;
    row.blockedReason = reason;
    await resultOf(store.put(row));
    return true;
  });
}

export function releaseLease(lease) {
  return transact(leases, "readwrite", async tx => {
    const store = tx.objectStore(leases);
    if (!sameLease(await resultOf(store.get(lease.accountId)), lease)) return false;
    await resultOf(store.put({ ...lease, ownerId: null, until: 0 }));
    return true;
  });
}

// The sync engine constructs proof only after checking the remote file or PR.
export function acknowledge(operation, proof, lease) {
  return transact([pending, leases], "readwrite", async tx => {
    const currentLease = await resultOf(tx.objectStore(leases).get(operation.accountId));
    if (!sameLease(currentLease, lease) || currentLease.until <= Date.now()) return false;
    const store = tx.objectStore(pending);
    const key = [operation.accountId, operation.operationId];
    const row = await resultOf(store.get(key));
    if (!row || row.state !== "pending" || row.revision !== operation.revision || row.payloadHash !== operation.payloadHash ||
        !proof?.blobSha || !["accountId", "repositoryId", "branch", "path", "payloadHash"].every(field => row[field] === proof[field])) return false;
    if (row.kind === "public-tag-update") {
      if (proof.publicTag !== true || !proof.commitSha || !["awaiting-publication", "awaiting-review"].includes(proof.state) ||
          (proof.state === "awaiting-review" && !proof.pullRequestUrl)) return false;
    } else if (row.kind !== "note-upsert" || proof.private !== true) return false;
    await resultOf(store.delete(key));
    return true;
  });
}

export async function exportPending(accountId, kind) {
  const rows = await getPending(accountId);
  return JSON.stringify({ formatVersion: 1, operations: kind ? rows.filter(row => row.kind === kind) : rows }, null, 2);
}

export function recordRemoteConflict(operation, remote, lease, proposal) {
  return transact([pending, leases], "readwrite", async tx => {
    const currentLease = await resultOf(tx.objectStore(leases).get(operation.accountId));
    if (!sameLease(currentLease, lease) || currentLease.until <= Date.now()) return false;
    const store = tx.objectStore(pending);
    const row = await resultOf(store.get([operation.accountId, operation.operationId]));
    if (!row || row.revision !== operation.revision) return false;
    row.remote = remote;
    if (row.kind === "public-tag-update") {
      row.blockedReason = null;
      if (proposal) row.proposal = proposal;
    }
    row.state = "conflict";
    row.revision++;
    await resultOf(store.put(row));
    return true;
  });
}

export async function resolveNote(operation, markdown, remote) {
  const payloadHash = await hashText(markdown);
  return transact(pending, "readwrite", async tx => {
    const store = tx.objectStore(pending);
    const row = await resultOf(store.get([operation.accountId, operation.operationId]));
    if (!row || row.revision !== operation.revision || row.state !== "conflict") throw new Error("STALE_EDITOR");
    Object.assign(row, {
      revision: row.revision + 1, markdown, payloadHash, baseSha: remote?.blobSha ?? null,
      baseMarkdown: remote?.markdown ?? null, alternatives: [], state: "pending", updatedAt: new Date().toISOString()
    });
    delete row.remote;
    await resultOf(store.put(row));
    return row;
  });
}

// Anonymous notes live with preferences, not in the replaceable corpus DB.
// The migration into the account-scoped outbox and removal from the local list
// are one IndexedDB transaction. No note is lost on a failed or repeated login.
const anonymousKey = ["notes-local","v1"];
const notePathPattern = /^kdzj\/notes\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.md$/i;
export async function localNotes(example) {
  return transact("preferences","readwrite",async tx=>{
    const store=tx.objectStore("preferences");
    let entry=await resultOf(store.get(anonymousKey));
    if (!entry) {
      entry={scope:anonymousKey[0],key:anonymousKey[1],value:[{
        path:"kdzj/notes/"+crypto.randomUUID()+".md",markdown:example,revision:1
      }]};
      await resultOf(store.put(entry));
    }
    return entry.value;
  });
}
export async function saveLocalNote(row, markdown) {
  if (!notePathPattern.test(row.path) || typeof markdown!=="string") throw new Error("INVALID_NOTE");
  return transact("preferences","readwrite",async tx=>{
    const store=tx.objectStore("preferences");
    const entry=await resultOf(store.get(anonymousKey));
    if (!entry) throw new Error("STALE_EDITOR");
    const existing=entry.value.find(item=>item.path===row.path);
    const stale=(existing?.revision ?? 0)!==row.revision;
    const next={path:stale?"kdzj/notes/"+crypto.randomUUID()+".md":row.path,markdown,revision:stale?1:row.revision+1};
    entry.value=entry.value.filter(item=>item.path!==next.path).concat(next);
    await resultOf(store.put(entry));
    return next;
  });
}
export async function importLocalNotes(notes) {
  if (!Array.isArray(notes) || !notes.every(row=>row && notePathPattern.test(row.path) && typeof row.markdown==="string"))
    throw new Error("INVALID_NOTE");
  return transact("preferences","readwrite",async tx=>{
    const store=tx.objectStore("preferences");
    const entry=await resultOf(store.get(anonymousKey)) ?? {scope:anonymousKey[0],key:anonymousKey[1],value:[]};
    for (const note of notes) {
      if (entry.value.some(row=>row.markdown===note.markdown && row.path===note.path)) continue;
      const path=entry.value.some(row=>row.path===note.path) ? "kdzj/notes/"+crypto.randomUUID()+".md" : note.path;
      entry.value.push({path,markdown:note.markdown,revision:1});
    }
    await resultOf(store.put(entry));
  });
}
export async function adoptLocalNotes(binding) {
  if (![binding.accountId,binding.repositoryId].every(id=>Number.isSafeInteger(id)&&id>0) || !binding.branch)
    throw new Error("INVALID_NOTE");
  // Hash before opening the transaction (IDB may auto-close while awaiting crypto).
  const snapshot=await transact("preferences","readonly",async tx=>(await resultOf(tx.objectStore("preferences").get(anonymousKey)))?.value ?? []);
  const prepared=await Promise.all(snapshot.map(async row=>({...row,payloadHash:await hashText(row.markdown)})));
  return transact(["preferences",pending],"readwrite",async tx=>{
    const preferences=tx.objectStore("preferences"), queue=tx.objectStore(pending);
    const entry=await resultOf(preferences.get(anonymousKey));
    if (!entry?.value.length) return [];
    const adopted=[];
    for (const draft of prepared) {
      if (!entry.value.some(row=>row.path===draft.path && row.revision===draft.revision && row.markdown===draft.markdown)) continue;
      let path=draft.path;
      const target=[binding.accountId,binding.repositoryId,binding.branch,path];
      const existing=await resultOf(queue.index("target").get(target));
      if (existing?.markdown===draft.markdown && existing.state==="pending") {
        adopted.push(existing);
      } else {
        if (existing) path="kdzj/notes/"+crypto.randomUUID()+".md";
        const now=new Date().toISOString();
        const operation={...binding,path,markdown:draft.markdown,payloadHash:draft.payloadHash,baseSha:null,baseMarkdown:null,
          operationId:crypto.randomUUID(),revision:1,formatVersion:1,kind:"note-upsert",state:"pending",alternatives:[],createdAt:now,updatedAt:now};
        await resultOf(queue.add(operation));
        adopted.push(operation);
      }
      entry.value=entry.value.filter(row=>row.path!==draft.path);
    }
    await resultOf(preferences.put(entry));
    return adopted;
  });
}

// Imported books are local account/device data, independent of public
// corpus snapshots and the pending-only synchronized Notes store.
export function privateBooks(scope) {
  return getPreference("private-books",scope).then(value=>value??[]);
}
export function updatePrivateBooks(scope,book,remove=false) {
  return transact("preferences","readwrite",async tx=>{
    const store=tx.objectStore("preferences");
    const row=await resultOf(store.get(["private-books",scope]));
    const books=(row?.value??[]).filter(item=>item.id!==book.id);
    if(!remove)books.push(book);
    await resultOf(store.put({scope:"private-books",key:scope,value:books}));
    return books;
  });
}
