const { test, expect } = require('../../app/node_modules/@playwright/test');
const path = require('node:path');

test('Shared tag drafts survive reopening and fence account, revisions and proposal retries', async ({context}) => {
  const root = "http://localhost:19309";
  await context.route(root+"/**", route => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (["outbox.js","tag-sync.js"].includes(name)) return route.fulfill({
      path:path.resolve(__dirname,"../../app/src",name),contentType:"text/javascript"
    });
    return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Tag persistence fixture</title>"});
  });
  async function open(page) {
    await page.goto(root);
    await page.evaluate(async () => {
      window.tags=await import("/tag-sync.js");
      window.outbox=await import("/outbox.js");
      window.binding={accountId:12,repositoryId:44,branch:"master"};
      window.target={...binding,path:"tags/Świadectwo.md",baseMarkdown:null};
    });
  }
  const a=await context.newPage(), b=await context.newPage();
  await open(a); await open(b);
  const first=await a.evaluate(()=>tags.stageTag({...target,fragment:"J3,16"},0));
  const revoked=await a.evaluate(async row=>{
    const access=async()=>({...binding,canWrite:false});
    try {await tags.syncTag(row,{access});} catch (error) {return error.message;}
  },first);
  expect(revoked).toBe("BLOCKED_PERMISSION");
  await open(a);
  const retained=await a.evaluate(async()=>(await tags.listTagDrafts(binding))[0]);
  expect(retained.blockedReason).toBe("BLOCKED_PERMISSION");
  expect(retained.markdown).toBe(first.markdown);
  const lease=await a.evaluate(()=>outbox.acquireLease(binding.accountId,"first-window"));
  expect(await a.evaluate(([row,lock])=>outbox.renewTagLease(row,lock,"proposal"),[first,lease])).toBe(true);
  const second=await b.evaluate(()=>tags.stageTag({...target,fragment:"Mt1,1"},0));
  expect(second.operationId).toBe(first.operationId);
  expect(second.state).toBe("conflict");
  expect(second.blockedReason).toBeNull();
  expect(second.proposalStarted).toBe(true);
  expect(second.alternatives.map(item=>item.fragments)).toEqual([["Mt1,1"]]);
  const proof={...first,publicTag:true,state:"awaiting-review",pullRequestUrl:"https://github.com/owner/repo/pull/1",blobSha:"blob",commitSha:"commit"};
  expect(await a.evaluate(input=>outbox.acknowledge(...input),[first,proof,lease])).toBe(false);
  await a.close();
  await open(b);
  expect(await b.evaluate(()=>tags.listTagDrafts({...binding,branch:"feature"}))).toEqual([]);
  expect(await b.evaluate(()=>tags.listTagDrafts({...binding,accountId:13}))).toEqual([]);
  expect(await b.evaluate(()=>tags.listTagDrafts({...binding,repositoryId:45}))).toEqual([]);
  const restored=await b.evaluate(async()=>JSON.parse(await tags.exportTagDrafts(binding)).operations[0]);
  expect(restored).toEqual(second);
  const resolved=await b.evaluate(row=>tags.resolveTag(row,["J3,16","Mt1,1"]),restored);
  expect(resolved.revision).toBeGreaterThan(second.revision);
  expect(resolved.fragments).toEqual(["J3,16","Mt1,1"]);
  expect(await b.evaluate(l=>outbox.releaseLease(l),lease)).toBe(true);
  const fresh=await b.evaluate(()=>outbox.acquireLease(binding.accountId,"new-window"));
  expect(await b.evaluate(args=>outbox.acknowledge(...args),[resolved,{...proof,payloadHash:resolved.payloadHash},lease])).toBe(false);
  const remote={markdown:resolved.markdown,blobSha:"public",commitSha:"head"};
  const proposal={...remote,markdown:first.markdown,pullRequestUrl:proof.pullRequestUrl,state:"awaiting-review"};
  await b.evaluate(args=>outbox.recordRemoteConflict(...args),[resolved,remote,fresh,proposal]);
  const reviewed=await b.evaluate(async()=>tags.resolveTag((await tags.listTagDrafts(binding))[0],["Mk1,2"]));
  expect(reviewed.operationId).not.toBe(first.operationId);
  expect(reviewed.proposalStarted).toBe(false);
  expect(await b.evaluate(args=>outbox.acknowledge(...args),[resolved,proof,fresh])).toBe(false);
  const finalProof={...proof,payloadHash:reviewed.payloadHash};
  expect(await b.evaluate(args=>outbox.acknowledge(...args),[reviewed,{...finalProof,publicTag:false,private:true},fresh])).toBe(false);
  expect(await b.evaluate(args=>outbox.acknowledge(...args),[reviewed,finalProof,fresh])).toBe(true);
  expect(await b.evaluate(()=>tags.listTagDrafts(binding))).toEqual([]);
});
