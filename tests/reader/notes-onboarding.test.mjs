import test from "node:test";
import assert from "node:assert/strict";
import { connectPrivateNotes, needsInstallation, noteTitle } from "../../app/src/notes-onboarding.js";

const user = {id: 42, login:"reader"};
const repo = {id:17,ownerId:42,name:"Notes",defaultBranch:"main"};
const binding = {accountId:42,repositoryId:17,branch:"main"};

test("first sign-in requests discovery and safe creation through the native bridge", async () => {
  const calls = [];
  const result = await connectPrivateNotes(async (command,args) => {
    calls.push({command,args}); return repo;
  },user,null);
  assert.deepEqual(calls,[{command:"github_notes",args:{accountId:42,repositoryId:null,create:true}}]);
  assert.deepEqual(result,binding);
});

test("reconnecting never creates a replacement repository", async () => {
  await connectPrivateNotes(async (cmd,args) => {
    assert.equal(cmd,"github_notes");
    assert.deepEqual(args,{accountId:42,repositoryId:17,create:false});
    return repo;
  },user,binding);
});

test("reject mismatched account, name, or bound repository ID", async () => {
  for (const bad of [{...repo,ownerId:43},{...repo,name:"notes"},{...repo,id:18},{...repo,defaultBranch:""},{...repo,defaultBranch:"renamed"}]) {
    await assert.rejects(connectPrivateNotes(async () => bad,user,binding),/REPOSITORY_CHANGED/);
  }
  await assert.rejects(connectPrivateNotes(async () => assert.fail("no native call"),user,{...binding,accountId:43}),/ACCOUNT_CHANGED/);
  await assert.rejects(connectPrivateNotes(async () => assert.fail("no native call"),user,{...binding,repositoryId:null}),/REPOSITORY_CHANGED/);
});

test("consent UI does not treat network or unsafe repository errors as permission prompts", () => {
  for (const code of ["INSTALLATION_ACCESS_REQUIRED","HTTP_403","HTTP_404"]) {
    assert.ok(needsInstallation(new Error(code)));
  }
  for (const code of ["NETWORK_ERROR","UNSAFE_NOTES_REPOSITORY","HTTP_429","SESSION_CHANGED"]) {
    assert.ok(!needsInstallation(code));
  }
});

test("note labels come from text, not internal paths", () => {
  assert.equal(noteTitle("\n## Study notes\nMore text","Note"),"Study notes");
  assert.equal(noteTitle("   ","Note"),"Note");
  assert.equal(noteTitle("a".repeat(150),"Note").length,100);
});
