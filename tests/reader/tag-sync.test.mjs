import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {stageTag, syncTag, resolveTag, addTagFragments, tagContains, checkTagRange} from "../../app/src/tag-sync.js";

const source = await readFile(new URL("../../tags/narodzenie-jezusa.md", import.meta.url), "utf8");
const binding = {accountId:12, repositoryId:81, branch:"master"};
const path = "tags/narodzenie-jezusa.md";
function file(markdown) {
  const header = "blob " + Buffer.byteLength(markdown) + "\0";
  return {markdown, blobSha:createHash("sha1").update(header).update(markdown).digest("hex"), commitSha:"commit"};
}
function service(initial = source) {
  let remote = initial === null ? null : file(initial);
  const h = {
    rows: [], writes: [], access: {...binding,canWrite:true,canPropose:true}, proposal:null, leased:false,
    get remote() {return remote;},
    set remote(body) {remote = body === null ? null : file(body);}
  };
  const queue = {
    getPending:async () => h.rows,
    savePendingTag:async (row, expectedRevision) => {
      const next = {...row,kind:"public-tag-update",revision:expectedRevision+1,operationId:row.operationId ?? "op",state:"pending"};
      h.rows = [next]; return next;
    },
    acquireLease:async () => {h.leased=true;return {fence:8};},
    releaseLease:async () => {h.leased=false;},
    renewTagLease:async () => h.leased,
    recordTagBlock:async (row,reason) => {assert.ok(h.leased); h.rows=[{...row,blockedReason:reason}]; return true;},
    recordRemoteConflict:async (row,observed) => {
      await Promise.resolve();
      assert.ok(h.leased); h.rows=[{...row,state:"conflict",revision:row.revision+1,remote:observed}]; return true;
    },
    acknowledge:async (row,proof) => {
      await Promise.resolve();
      assert.ok(h.leased); assert.equal(proof.payloadHash,row.payloadHash); assert.equal(proof.publicTag,true);
      h.rows=[]; return true;
    }
  };
  const transport = {
    access:async () => h.access,
    get:async () => remote,
    find:async () => h.proposal,
    put:async change => {
      h.writes.push(change);
      assert.equal(change.baseSha,remote?.blobSha ?? null);
      if (change.mode === "proposal") {
        h.proposal={state:"awaiting-review",...file(change.markdown),pullRequestUrl:"https://github.com/owner/repo/pull/6"};
        return h.proposal;
      }
      remote=file(change.markdown); return {state:"awaiting-publication",...remote};
    }
  };
  return Object.assign(h,{queue,transport,stage:(input={},revision=0) =>
    stageTag({...binding,path,baseMarkdown:initial,...input},revision,queue)});
}

test("Membership, exact Markdown and ranges survive appends for Bible and Ignatius", () => {
  const raw = source.replaceAll("\n","\r\n");
  assert.equal(addTagFragments(raw,path,["Łk2,2","Mt1,25"]),raw);
  const next = addTagFragments(raw,path,["Ignatius/Ef0,1","Mk1,2","Mk1,2"]);
  assert.equal(next.replace("  - Ignatius/Ef0,1\r\n  - Mk1,2\r\n",""),raw);
  assert.ok(tagContains(next,"Ignatius/Ef0,1"));
  assert.equal(addTagFragments(null,"tags/Święto 2.md",["J3,16"]),"---\nfragments:\n  - J3,16\n---\n\n# Święto 2\n");
  assert.throws(() => addTagFragments(raw,"tags/../Notes.md",["J3,16"]),/INVALID_TAG_NAME/);
  for (const bad of ["J0,1", "J1,0", "foo/J1,1", "J1,1-8", "J1,1\n"]) {
    assert.throws(() => addTagFragments(raw,path,[bad]),/INVALID_TAG_FRAGMENT/);
  }
  assert.throws(() => tagContains(raw.replace("18-25","25-18"),"Mt1,20"),/INVALID_TAG_FRAGMENT/);
  assert.throws(() => tagContains(raw.replace("# Birth","Birth"),"Mt1,20"),/INVALID_TAG_FORMAT/);
});

test("LXX tags remain editable, distinguish native verses and recognize explicit ranges",async()=>{
  const existing="---\nfragments:\n  - Rdz1,1\n  - LXX-Rdz1,1-2\n---\n\n# Theme\nProse.\n";
  assert.ok(tagContains(existing,"LXX-Rdz1,2"));
  assert.ok(!tagContains(existing,"Rdz1,2"));
  const additions=addTagFragments(existing,path,["LXX-Rdz1,3","LXX-4Mch1,1"]);
  assert.ok(tagContains(additions,"LXX-4Mch1,1"));
  assert.match(additions,/Prose\./);
  assert.throws(()=>addTagFragments(existing,path,["LXX-Rdz1,1-1"]),/INVALID_TAG_FRAGMENT/);
  const h=service(existing);
  const row=await h.stage({fragment:"LXX-4Mch1,1"});
  assert.equal((await syncTag(row,h.transport,"direct",h.queue)).state,"awaiting-publication");
  assert.ok(tagContains(h.remote.markdown,"LXX-4Mch1,1"));
  // An exact edit based on the actual published source remains saveable.
  const exact=service(h.remote.markdown);
  const edit=await exact.stage({markdown:h.remote.markdown.replace("Prose.","Edited.")});
  assert.equal((await syncTag(edit,exact.transport,"direct",exact.queue)).state,"awaiting-publication");
  const calls=[];
  const read=async (q,args)=>{calls.push([q,args]);return [{n:args[3]-args[2]+1}];};
  assert.deepEqual(await checkTagRange("LXX-4Mch1,1",read),{isRange:false});
  assert.deepEqual(await checkTagRange("LXX-Rdz1,1-2",read),{isRange:true});
  assert.deepEqual(calls,[["tagBibleRange",["LXX-4Mch",1,1,1]],["tagBibleRange",["LXX-Rdz",1,1,2]]]);
  for (const bad of ["LXX-Rdz0,1","LXX-Rdz1,0","LXX-Rdz1,2-1","Ignatius/LXX-Rdz0,1","4Mch1,1"]) {
    await assert.rejects(checkTagRange(bad,read),/INVALID_TAG_FRAGMENT/);
  }
  await assert.rejects(checkTagRange("LXX-Rdz1,1-2",async()=>[{n:1}]),/INVALID_TAG_FRAGMENT/);
});

test("Stage multiple semantic edits on a single row, then safely reapply them to newer remote prose", async () => {
  const h=service();
  const first=await h.stage({fragment:"J3,16"});
  assert.equal(first.baseSha,file(source).blobSha);
  const row=await h.stage({fragment:"Ignatius/Ef0,1"},first.revision);
  assert.deepEqual(row.fragments,["J3,16","Ignatius/Ef0,1"]);
  h.remote=source.replace("describing","about");
  const result=await syncTag(row,h.transport,"direct",h.queue);
  assert.equal(result.state,"awaiting-publication");
  assert.match(h.remote.markdown,/Passages about/);
  assert.ok(tagContains(h.remote.markdown,"J3,16"));
  assert.ok(tagContains(h.remote.markdown,"Ignatius/Ef0,1"));
  assert.deepEqual(h.rows,[]);
});

test("Strict replacements require their original blob or an explicitly resolved conflict", async () => {
  const h=service();
  const row=await h.stage({markdown:source.replace("Birth of Jesus","Nativity")});
  h.remote=source.replace("Passages describing","Gospel accounts describing");
  assert.equal((await syncTag(row,h.transport,"direct",h.queue)).state,"conflict");
  assert.equal(h.writes.length,0);
  assert.equal(h.rows[0].remote.markdown,h.remote.markdown);
  const chosen=h.remote.markdown.replace("Birth of Jesus","Nativity");
  const next=await resolveTag(h.rows[0],chosen,h.queue);
  assert.deepEqual(next.fragments,[]);
  assert.equal(next.baseSha,h.remote.blobSha);
  assert.equal((await syncTag(next,h.transport,"direct",h.queue)).state,"awaiting-publication");
  assert.equal(h.remote.markdown,chosen);
});

test("Changed ranges, malformed files and remote deletion stay pending as conflicts", async () => {
  for (const changed of [source.replace("18-25","20-25"),source.replace("fragments:","bad:"),null]) {
    const h=service(); const row=await h.stage({fragment:"J3,16"}); h.remote=changed;
    assert.equal((await syncTag(row,h.transport,"direct",h.queue)).state,"conflict");
    assert.equal(h.writes.length,0); assert.equal(h.rows[0].remote?.markdown ?? null,changed);
  }
});

test("A lost direct response and new remote range covering the addition do not cause a second write", async () => {
  const h=service(); const row=await h.stage({fragment:"J3,16"}); const put=h.transport.put;
  h.transport.put=async change=>{await put(change);throw new Error("DISCONNECTED");};
  await assert.rejects(syncTag(row,h.transport,"direct",h.queue),/DISCONNECTED/);
  assert.equal(h.rows.length,1);
  h.remote=h.remote.markdown.replace("J3,16","J3,15-20");
  assert.equal((await syncTag(row,h.transport,"direct",h.queue)).state,"awaiting-publication");
  assert.equal(h.writes.length,1); assert.equal(h.rows.length,0);
});

test("Branch protection requires explicit proposal and a confirmed PR; reconcile a lost PR response on restart", async () => {
  const h=service(null); h.access.protected=true;
  const row=await h.stage({fragment:"J3,16"});
  await assert.rejects(syncTag(row,h.transport,"direct",h.queue),/REVIEW_REQUIRED/);
  const put=h.transport.put;
  h.transport.put=async change=>{await put(change);throw new Error("DISCONNECTED");};
  await assert.rejects(syncTag(row,h.transport,"proposal",h.queue),/DISCONNECTED/);
  assert.equal(h.rows.length,1); assert.equal(h.remote,null);
  const result=await syncTag(row,h.transport,"proposal",h.queue);
  assert.equal(result.state,"awaiting-review");assert.equal(result.pullRequestUrl,h.proposal.pullRequestUrl);
  assert.equal(h.writes.length,1); assert.equal(h.rows.length,0);
});

test("Denied permissions, switched account/repository/branch or expired ownership prevent mutation", async () => {
  for (const access of [{canWrite:false},{accountId:99},{repositoryId:99},{branch:"next"}]) {
    const h=service();const row=await h.stage({fragment:"J3,16"});Object.assign(h.access,access);
    await assert.rejects(syncTag(row,h.transport,"direct",h.queue),/BLOCKED_PERMISSION|REPOSITORY_CHANGED/);
    assert.equal(h.writes.length,0);assert.equal(h.rows.length,1);assert.ok(h.rows[0].blockedReason);
  }
  const h=service();const row=await h.stage({fragment:"J3,16"});h.queue.renewTagLease=async()=>false;
  assert.equal((await syncTag(row,h.transport,"direct",h.queue)).state,"pending");
  assert.equal(h.writes.length,0);assert.equal(h.rows.length,1);
});
