import * as local from "./outbox.js";

const tagKind = "public-tag-update";
const durableBlocks = new Set(["BLOCKED_PERMISSION", "ACCESS_DENIED", "INSTALLATION_ACCESS_REQUIRED", "ACCOUNT_CHANGED",
  "REPOSITORY_CHANGED", "BRANCH_CHANGED", "SESSION_CHANGED", "SESSION_UNAVAILABLE", "EXPIRED_TOKEN", "HTTP_401", "HTTP_403", "REVIEW_REQUIRED"]);
const maxBytes = 512 * 1024;
const maxRanges = 4096;
const maxAdditions = 128;
const encoder = new TextEncoder();
const namePattern = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u;
const rangePattern = /^(?:(Ignatius)\/)?(LXX-[1-4]?[\p{L}]+|[1-3]?[\p{L}]+)([0-9]{1,3}),([0-9]{1,3})(?:-([0-9]{1,3}))?$/u;

export function validTagName(name) {
  const reserved = /^(?:CON|PRN|AUX|NUL|(?:COM|LPT)[1-9¹²³])$/iu;
  return typeof name === "string" && name === name.trim().normalize("NFC") &&
    Array.from(name).length <= 80 && encoder.encode(name + ".md").length <= 255 &&
    namePattern.test(name) && !reserved.test(name);
}

function tagName(path) {
  if (typeof path !== "string" || !path.startsWith("tags/") || !path.endsWith(".md")) throw new Error("INVALID_TAG_NAME");
  const name = path.slice(5, -3);
  if (!validTagName(name)) throw new Error("INVALID_TAG_NAME");
  return name;
}

function bindingOf({accountId, repositoryId, branch}) {
  if (![accountId, repositoryId].every(id => Number.isSafeInteger(id) && id > 0) ||
      typeof branch !== "string" || !branch || /[\x00-\x20\x7f]/u.test(branch)) throw new Error("INVALID_TAG_TARGET");
  return {accountId, repositoryId, branch};
}

function parseReference(value, allowRange) {
  const m = typeof value === "string" && rangePattern.exec(value);
  if (!m || m[0] !== value || (!allowRange && m[5]) || (!m[1] && Number(m[3]) === 0) || Number(m[4]) < 1 ||
      (m[1] && m[2].startsWith("LXX-")) || (m[5] && Number(m[5]) < Number(m[4]))) throw new Error("INVALID_TAG_FRAGMENT");
  return m;
}

function rangeOf(value, allowRange) {
  const m = parseReference(value, allowRange);
  return {book: ((m[1] ? m[1] + "/" : "") + m[2]).toLowerCase(), chapter: Number(m[3]), first: Number(m[4]), last: Number(m[5] ?? m[4])};
}

// Validate the editor's range against the same grammar used for synchronization.
export async function checkTagRange(value, read) {
  const m = parseReference(value, true);
  const chapter=Number(m[3]), first=Number(m[4]), last=Number(m[5] ?? first);
  const [row]=await read(m[1] ? "tagFatherRange" : "tagBibleRange",[m[2],chapter,first,last]);
  if (row?.n!==last-first+1) throw new Error("INVALID_TAG_FRAGMENT");
  return {isRange:m[5]!==undefined};
}

function parseTag(markdown) {
  if (typeof markdown !== "string" || markdown.includes("\0")) throw new Error("INVALID_TAG_FORMAT");
  if (encoder.encode(markdown).byteLength > maxBytes) throw new Error("TAG_TOO_LARGE");
  const front = /^---(\r?\n)fragments:\r?\n((?:  - [^\r\n]+\r?\n)+)---(?=\r?\n|$)/u.exec(markdown);
  if (!front) throw new Error("INVALID_TAG_FORMAT");
  const ranges = front[2].trimEnd().split(/\r?\n/).map(line => rangeOf(line.slice(4).trim(), true));
  const title = markdown.slice(front[0].length).split(/\r?\n/).find(line => line.length);
  if (ranges.length > maxRanges || !title?.startsWith("# ") || !title.slice(2).trim()) throw new Error("INVALID_TAG_FORMAT");
  return {ranges, newline: front[1], insertAt: front[0].length - 3};
}

function covers(ranges, reference) {
  return ranges.some(r => r.book === reference.book && r.chapter === reference.chapter &&
    r.first <= reference.first && r.last >= reference.last);
}

export function tagContains(markdown, fragment) {
  const reference = rangeOf(fragment, false);
  return markdown !== null && covers(parseTag(markdown).ranges, reference);
}

// Keep the published source byte-for-byte, including its line endings and prose.
export function addTagFragments(markdown, path, fragments) {
  const name = tagName(path);
  if (!Array.isArray(fragments) || !fragments.length || fragments.length > maxAdditions) throw new Error("INVALID_TAG_FRAGMENT");
  const parsed = markdown === null ? {ranges: [], newline: "\n", insertAt: 0} : parseTag(markdown);
  const additions = [];
  for (const fragment of fragments) {
    const reference = rangeOf(fragment, false);
    if (!covers(parsed.ranges, reference)) {
      additions.push("  - " + fragment + parsed.newline);
      parsed.ranges.push(reference);
    }
  }
  const items = additions.join("");
  const result = markdown === null ? "---\nfragments:\n" + items + "---\n\n# " + name + "\n" :
    markdown.slice(0, parsed.insertAt) + items + markdown.slice(parsed.insertAt);
  if (encoder.encode(result).byteLength > maxBytes) throw new Error("TAG_TOO_LARGE");
  if (parsed.ranges.length > maxRanges) throw new Error("INVALID_TAG_FORMAT");
  return result;
}

async function gitBlobSha(markdown) {
  if (markdown === null) return null;
  const bytes = encoder.encode(markdown);
  const header = encoder.encode("blob " + bytes.length + "\0");
  const blob = new Uint8Array(header.length + bytes.length);
  blob.set(header);
  blob.set(bytes, header.length);
  const hash = await crypto.subtle.digest("SHA-1", blob);
  return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, "0")).join("");
}

export async function listTagDrafts(binding, queue = local) {
  const {accountId, repositoryId, branch} = bindingOf(binding);
  return (await queue.getPending(accountId)).filter(row => row.kind === tagKind && row.repositoryId === repositoryId && row.branch === branch);
}

export async function exportTagDrafts(binding) {
  return JSON.stringify({formatVersion: 1, operations: await listTagDrafts(binding)}, null, 2);
}

export async function stageTag(input, expectedRevision = 0, queue = local) {
  const binding = bindingOf(input);
  tagName(input.path);
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new Error("STALE_EDITOR");
  const row = (await listTagDrafts(binding, queue)).find(r => r.path === input.path);
  // On a stale save preserve what the losing editor saw, not a projection of the winning draft.
  const current = row?.revision === expectedRevision ? row : null;
  const baseMarkdown = current ? current.baseMarkdown : input.baseMarkdown ?? null;
  const baseSha = current ? current.baseSha : input.baseSha ?? await gitBlobSha(baseMarkdown);
  let markdown, fragments;
  if (Object.hasOwn(input, "fragment")) {
    rangeOf(input.fragment, false);
    markdown = addTagFragments(current?.markdown ?? baseMarkdown, input.path, [input.fragment]);
    const before = current?.fragments ?? [];
    fragments = current && !before.length ? [] : [...new Set([...before, input.fragment])];
    if (fragments.length > maxAdditions) throw new Error("INVALID_TAG_FRAGMENT");
  } else {
    markdown = input.markdown;
    parseTag(markdown);
    fragments = [];
  }
  const draft = {...binding, path: input.path, baseMarkdown, baseSha, fragments, markdown,
    operationId: input.operationId ?? current?.operationId, payloadHash: await local.hashText(markdown)};
  return queue.savePendingTag(draft, expectedRevision);
}

export async function resolveTag(row, selection = row.fragments.length ? row.fragments : row.markdown, queue = local) {
  if (row.kind !== tagKind || row.state !== "conflict") throw new Error("STALE_EDITOR");
  const remote = Object.hasOwn(row, "remote") ? row.remote : {markdown: row.baseMarkdown, blobSha: row.baseSha};
  const baseMarkdown = remote?.markdown ?? null;
  const fragments = Array.isArray(selection) ? selection : [];
  const markdown = Array.isArray(selection) ? addTagFragments(baseMarkdown, row.path, selection) : selection;
  parseTag(markdown);
  return queue.savePendingTag({...bindingOf(row), path: row.path, baseMarkdown, baseSha: remote?.blobSha ?? null,
    fragments, markdown, operationId: row.operationId, payloadHash: await local.hashText(markdown)}, row.revision, true);
}

function intended(row, remote) {
  if (remote === null) return false;
  if (typeof remote?.markdown !== "string" || !remote.blobSha || !remote.commitSha) throw new Error("UNCONFIRMED_TAG");
  if (!row.fragments.length) return remote.markdown === row.markdown;
  const {ranges} = parseTag(remote.markdown);
  return row.fragments.every(f => covers(ranges, rangeOf(f, false)));
}

// A disappeared or rewritten source range can represent an intentional editorial change.
// Added ranges and unrelated prose can be retained while replaying a semantic addition.
function safeAdditionBase(row, remote) {
  if (row.baseMarkdown === null) return true;
  if (!remote) return false;
  const before = parseTag(row.baseMarkdown).ranges;
  const now = parseTag(remote.markdown).ranges;
  return before.every(old => now.some(r => old.book === r.book && old.chapter === r.chapter && old.first === r.first && old.last === r.last));
}

export async function syncTag(row, transport, mode = "direct", queue = local) {
  if (row.kind !== tagKind || !["direct","proposal"].includes(mode)) throw new Error("INVALID_TAG_TARGET");
  if (row.state !== "pending") return {state: "conflict"};
  const file = {...bindingOf(row), path: row.path};
  tagName(file.path);
  const lease = await queue.acquireLease(file.accountId, crypto.randomUUID(), 90000);
  if (!lease) return {state: "busy"};
  try {
    const access = await transport.access({accountId:file.accountId});
    if (access?.repositoryId !== file.repositoryId || access.branch !== file.branch ||
        (access.accountId !== undefined && access.accountId !== file.accountId)) throw new Error("REPOSITORY_CHANGED");
    if (!access.canWrite || (mode === "proposal" && access.canPropose === false)) throw new Error("BLOCKED_PERMISSION");
    const attempt = {...file, operationId:row.operationId};
    const conflict = async (remote, proposal) => ({state: await queue.recordRemoteConflict(row, remote, lease, proposal) ? "conflict" : "pending"});
    const proposalConflict = async proposal => conflict(await transport.get(file), proposal);
    const finish = async (state, remote) => {
      if (!intended(row, remote) || (state === "awaiting-review" && !remote.pullRequestUrl)) throw new Error("UNCONFIRMED_TAG");
      const proof = {...file, publicTag:true, state, blobSha:remote.blobSha, commitSha:remote.commitSha,
        pullRequestUrl:remote.pullRequestUrl, payloadHash:row.payloadHash};
      if (!await queue.acknowledge(row, proof, lease)) return {state:"pending"};
      return {state, blobSha:proof.blobSha, commitSha:proof.commitSha, pullRequestUrl:proof.pullRequestUrl};
    };
    if (mode === "proposal" || row.proposalStarted) {
      if (!transport.find) throw new Error("PROPOSAL_LOOKUP_REQUIRED");
      let prior;
      try { prior = await transport.find(attempt); }
      catch (error) {
        const reason = error?.message ?? String(error);
        if (!["PROPOSAL_CLOSED","UNEXPECTED_PROPOSAL"].includes(reason)) throw error;
        return await proposalConflict({reason});
      }
      if (prior) {
        if (!["awaiting-review","awaiting-publication"].includes(prior.state)) return await proposalConflict(prior);
        let accepted = false;
        try { accepted = intended(row, prior); } catch { /* Preserve the divergent PR and the current branch for review. */ }
        if (!accepted) return await proposalConflict(prior);
        return await finish(prior.state, prior);
      }
      if (mode === "direct") throw new Error("REVIEW_REQUIRED");
    }
    const remote = await transport.get(file);
    let markdown;
    try {
      if (intended(row, remote)) return await finish("awaiting-publication", remote);
      if (row.fragments.length) {
        if (!safeAdditionBase(row, remote)) return await conflict(remote);
        markdown = addTagFragments(remote?.markdown ?? null, file.path, row.fragments);
      } else {
        if ((remote?.blobSha ?? null) !== row.baseSha) return await conflict(remote);
        markdown = row.markdown;
      }
    } catch (error) {
      if (!["INVALID_TAG_FORMAT","INVALID_TAG_FRAGMENT","TAG_TOO_LARGE"].includes(error.message)) throw error;
      return await conflict(remote);
    }
    if (mode === "direct" && access.protected) throw new Error("REVIEW_REQUIRED");
    if (!await queue.renewTagLease(row, lease, mode)) return {state:"pending"};
    let receipt;
    try { receipt = await transport.put({...attempt, baseSha:remote?.blobSha ?? null, fragments:row.fragments, markdown, mode}); }
    catch (error) {
      const reason = error?.message ?? String(error);
      if (["PROPOSAL_CLOSED","UNEXPECTED_PROPOSAL"].includes(reason)) return await proposalConflict({reason});
      if (!["CONFLICT","HTTP_409","HTTP_422"].includes(reason)) throw error;
      const latest = await transport.get(file);
      try {
        if (intended(row, latest)) return await finish("awaiting-publication", latest);
        if (row.fragments.length && safeAdditionBase(row, latest)) return {state:"pending"};
      } catch (parseError) {
        if (!["INVALID_TAG_FORMAT","INVALID_TAG_FRAGMENT","TAG_TOO_LARGE"].includes(parseError.message)) throw parseError;
      }
      return await conflict(latest);
    }
    if (mode === "proposal") {
      const confirmed = await transport.find(attempt);
      if (!confirmed || !["awaiting-review","awaiting-publication"].includes(confirmed.state)) throw new Error("UNCONFIRMED_TAG");
      return await finish(confirmed.state, confirmed);
    }
    if (receipt?.state !== "awaiting-publication") throw new Error("UNCONFIRMED_TAG");
    return await finish("awaiting-publication", await transport.get(file));
  } catch (error) {
    const reason = error?.message ?? String(error);
    if (durableBlocks.has(reason)) await queue.recordTagBlock(row, reason, lease);
    throw error;
  } finally {
    await queue.releaseLease(lease);
  }
}
