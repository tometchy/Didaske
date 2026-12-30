const { test, expect } = require("../../app/node_modules/@playwright/test");

const locales = {
  en: { signIn:"Sign in with GitHub", authorize:"Confirm access in GitHub", retry:"Try again", newNote:"New note", list:"Your notes" },
  pl: { signIn:"Zaloguj przez GitHub", authorize:"Potwierdź dostęp w GitHub", retry:"Spróbuj ponownie", newNote:"Nowa notatka", list:"Twoje notatki" }
};

for (const [locale,t] of Object.entries(locales)) {
  test(`${locale} sign-in guides selected-repository consent and opens notes automatically`, async ({page}) => {
    await page.addInitScript(() => {
      const account = {id:71,login:"reader-test"};
      const path = "kdzj/notes/12c82c6d-51c5-414a-b9f4-c40c20ac095c.md";
      const fixture = window.notesFixture = { user:null, consent:false, requests:[], opened:0 };
      window.__TAURI__ = {core:{invoke:async (command,args) => {
        if (command==="desktop_update_channel") return false;
        if (command==="read_public") return [];
        if (command==="github_status") return {configured:true,user:fixture.user};
        if (command==="github_start") return {userCode:"TEST-CODE",expiresIn:60,interval:0.01};
        if (command==="github_poll") {
          fixture.user=account;
          return {user:account};
        }
        if (command==="github_notes") {
          fixture.requests.push(args);
          if (!fixture.consent) throw new Error("INSTALLATION_ACCESS_REQUIRED");
          return {id:91,ownerId:71,name:"Notes",defaultBranch:"master"};
        }
        if (command==="github_open_installation") {
          fixture.opened++;
          fixture.consent=true;
          return {opened:true};
        }
        if (command==="github_list_notes") return [{path,blobSha:"a".repeat(40)}];
        if (command==="github_get_note") {
          if (args.path!==path) throw new Error("Unexpected note path");
          return {markdown:"# Synthetic study note\nTest text.",blobSha:"a".repeat(40)};
        }
        throw new Error("Unexpected command "+command);
      }}};
    });
    await page.goto(`/${locale}/App/`);
    const panel = page.locator(".private-notes");
    await panel.getByRole("button",{name:t.signIn}).click();
    await expect(panel.getByRole("button",{name:t.authorize})).toBeVisible();
    await expect(panel.getByText(/Only select repositories/)).toBeVisible();
    await expect(panel.getByText(/All repositories/)).toBeVisible();
    expect(await page.evaluate(() => window.notesFixture.requests)).toEqual([
      {accountId:71,repositoryId:null,create:true}
    ]);
    await panel.getByRole("button",{name:t.authorize}).click();
    await expect(panel.getByRole("button",{name:t.authorize})).toBeEnabled();
    expect(await page.evaluate(() => window.notesFixture.opened)).toBe(1);
    // Simulate returning to the app from the provider, not a second manual connect action.
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(panel.getByRole("button",{name:t.newNote})).toBeVisible();
    await expect(panel.getByRole("heading",{name:t.list})).toBeVisible();
    await panel.getByRole("button",{name:"Synthetic study note"}).click();
    await expect(panel.locator("textarea")).toHaveValue("# Synthetic study note\nTest text.");
    expect(await page.evaluate(() => window.notesFixture.requests)).toEqual([
      {accountId:71,repositoryId:null,create:true},
      {accountId:71,repositoryId:null,create:true}
    ]);
  });
}

// Exercise the complete UI-to-outbox-to-transport path, in addition to the
// isolated outbox and repository-identity contracts. These are synthetic
// accounts/files; actual GitHub consent remains a controlled-account trial.
for (const existing of [false,true]) {
  test('Anonymous notes auto-sync into '+(existing?'an existing':'a newly created')+' private Notes repository',async({page})=>{
    await page.addInitScript(hasExisting=>{
      const account={id:71,login:'reader-test'};
      const formerPath='kdzj/notes/12c82c6d-51c5-414a-b9f4-c40c20ac095c.md';
      const original={markdown:'# Existing private note',blobSha:'a'.repeat(40)};
      const target={accountId:71,repositoryId:91,branch:'master'};
      const fixture=window.notesFixture={user:null,exists:hasExisting,created:0,requests:[],writes:[],
        remote:hasExisting?{[formerPath]:original}:{}};
      const verified=args=>{
        if(!fixture.user || args.accountId!==target.accountId || args.repositoryId!==target.repositoryId ||
          args.branch!==target.branch)throw Error('UNSAFE_NOTES_REPOSITORY');
      };
      window.__TAURI__={core:{invoke:async(command,args)=>{
        if(command==='desktop_update_channel')return false;
        if(command==='read_public')return [];
        if(command==='github_status')return {configured:true,user:fixture.user};
        if(command==='github_start')return {userCode:'TEST-CODE',expiresIn:60,interval:0.01};
        if(command==='github_poll'){fixture.user=account;return {user:account};}
        if(command==='github_notes'){
          fixture.requests.push(args);
          if(args.accountId!==account.id)throw Error('ACCOUNT_CHANGED');
          if(!fixture.exists){
            if(!args.create)throw Error('NOT_FOUND');
            fixture.exists=true;fixture.created++;
          }
          return {id:91,ownerId:71,name:'Notes',defaultBranch:'master'};
        }
        if(command==='github_list_notes'){
          verified(args);return Object.entries(fixture.remote).map(([path,row])=>({path,blobSha:row.blobSha}));
        }
        if(command==='github_get_note'){verified(args);return fixture.remote[args.path]??null;}
        if(command==='github_put_note'){
          verified(args);
          if(fixture.remote[args.path] || args.baseSha!==null)throw Error('UNEXPECTED_OVERWRITE');
          fixture.writes.push(args.path);
          fixture.remote[args.path]={markdown:args.markdown,blobSha:'b'.repeat(40)};
          return fixture.remote[args.path];
        }
        throw Error('Unexpected command '+command);
      }}};
    },existing);
    await page.goto('/en/Notes/');
    const panel=page.locator('.private-notes');
    await expect(panel.getByRole('alert')).toContainText('not synchronized until you sign in');
    await panel.getByRole('button',{name:'My first note'}).click();
    await panel.locator('textarea').fill('# Edited example');
    await panel.getByRole('button',{name:'Save on this device'}).click();
    await panel.getByRole('button',{name:'Edited example'}).waitFor();
    await panel.getByRole('button',{name:'New note'}).click();
    await panel.locator('textarea').fill('# Another offline note');
    await panel.getByRole('button',{name:'Save on this device'}).click();
    await panel.getByRole('button',{name:'Another offline note'}).waitFor();
    await panel.getByRole('link',{name:'Application – download and sign-in instructions'}).click();
    await panel.getByRole('button',{name:'Sign in with GitHub'}).click();
    await expect(panel.getByRole('button',{name:'Edited example'})).toBeVisible();
    await expect(panel.getByRole('button',{name:'Another offline note'})).toBeVisible();
    await expect(panel.getByText('No pending changes.')).toBeVisible();
    const result=await page.evaluate(()=>window.notesFixture);
    expect(result.created).toBe(existing?0:1);
    expect(result.writes).toHaveLength(2);
    expect(new Set(result.writes).size).toBe(2);
    expect(Object.values(result.remote).map(row=>row.markdown).sort()).toEqual(
      ['# Edited example','# Another offline note',...(existing?['# Existing private note']:[])].sort());
  });
}

test('History preview does not edit the note; restoring uses the normal non-forced save',async({page})=>{
  await page.addInitScript(()=>{
    const account={id:71,login:'reader-test'},path='kdzj/notes/12c82c6d-51c5-414a-b9f4-c40c20ac095c.md';
    let current={markdown:'# New version',blobSha:'a'.repeat(40)};
    window.historyFixture={writes:[],blockStatus:false,accountChecks:0};
    window.__TAURI__={core:{invoke:async(command,args)=>{
      if(command==='desktop_update_channel')return false;
      if(command==='read_public')return [];
      if(command==='github_status'){
        if(window.historyFixture.blockStatus){
          window.historyFixture.blockStatus=false;
          window.historyFixture.accountChecks++;
          await new Promise(resolve=>window.historyFixture.releaseStatus=resolve);
        }
        return {configured:true,user:account};
      }
      if(command==='github_notes')return {id:91,ownerId:71,name:'Notes',defaultBranch:'master'};
      if(command==='github_list_notes')return [{path,blobSha:current.blobSha}];
      if(command==='github_get_note')return args.path===path?current:null;
      if(command==='github_note_history'){
        if(args.path!==path||args.accountId!==71||args.repositoryId!==91||args.branch!=='master')throw Error('wrong scope');
        return {snapshot:'head',hasMore:args.page===1,versions:[...(args.page===1?[{date:'2026-01-01T11:00:00Z',markdown:null,unavailable:true}]:[]),{date:'2026-01-01T10:00:00Z',markdown:args.page===1?'# Old version':'# Earliest version'}]};
      }
      if(command==='github_put_note'){
        if(args.path!==path)throw Error('unrelated note');
        if(args.baseSha!==current.blobSha)throw Error('conflict');
        window.historyFixture.writes.push(args);
        current={markdown:args.markdown,blobSha:'b'.repeat(40)};return current;
      }
      throw Error('Unexpected '+command);
    }}};
  });
  await page.goto('/en/Notes/');
  const panel=page.locator('.private-notes');
  await panel.getByRole('button',{name:'New version'}).click();
  await panel.getByRole('button',{name:'History',exact:true}).click();
  const dialog=page.locator('dialog.note-history');
  await dialog.getByRole('button',{name:/Unsupported version/}).click();
  await expect(dialog.locator('h3')).toContainText('Unsupported version');
  await expect(dialog.getByRole('button',{name:'Restore as a new version'})).toHaveCount(0);
  await dialog.getByRole('button',{name:/Old version/}).click();
  await expect(dialog.locator('pre').first()).toHaveText('# Old version');
  await expect(panel.locator('textarea')).toHaveValue('# New version');
  await dialog.getByRole('button',{name:'Load older versions'}).click();
  await expect(dialog.getByRole('button',{name:/Earliest version/})).toBeVisible();
  await page.evaluate(()=>window.historyFixture.blockStatus=true);
  page.once('dialog',d=>d.accept());
  await dialog.getByRole('button',{name:'Restore as a new version'}).click();
  await expect.poll(()=>page.evaluate(()=>window.historyFixture.accountChecks)).toBe(1);
  await dialog.getByRole('button',{name:/Earliest version/}).click();
  await expect(dialog.getByRole('button',{name:'Restore as a new version'})).toBeDisabled();
  await page.evaluate(()=>window.historyFixture.releaseStatus());
  await expect(dialog).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>window.historyFixture.writes.length)).toBe(1);
  expect(await page.evaluate(()=>window.historyFixture.writes[0])).toMatchObject({markdown:'# Old version',baseSha:'a'.repeat(40)});
});


test('Cancelling sign-in preserves an unsaved account-bound offline note',async({page})=>{
  await page.addInitScript(()=>{
    const account={id:71,login:'reader-test'};
    window.notesFixture={starts:0};
    window.__TAURI__={core:{invoke:async(command,args)=>{
      if(command==='desktop_update_channel')return false;
      if(command==='read_public')return [];
      if(command==='github_status')return {configured:true,user:sessionStorage.getItem('fixtureOffline')?null:account};
      if(command==='github_notes')return {id:91,ownerId:71,name:'Notes',defaultBranch:'master'};
      if(command==='github_list_notes')return [];
      if(command==='github_get_note')return null;
      if(command==='github_put_note')throw Error('NETWORK_ERROR');
      if(command==='github_start'){window.notesFixture.starts++;return {userCode:'TEST-CODE',expiresIn:60,interval:1};}
      if(command==='github_poll')return {state:'pending'};
      if(command==='github_logout')return {};
      throw Error('Unexpected '+command);
    }}};
  });
  await page.goto('/en/Notes/');
  const panel=page.locator('.private-notes');
  await panel.getByRole('button',{name:'New note'}).click();
  await panel.locator('textarea').fill('# Offline draft');
  await panel.getByRole('button',{name:'Save on this device'}).click();
  await expect(panel.getByText('Offline draft',{exact:true})).toBeVisible();
  await page.evaluate(()=>sessionStorage.setItem('fixtureOffline','1'));
  await page.reload();
  const signIn=panel.getByRole('button',{name:'Sign in with GitHub'});
  await expect(signIn).toBeVisible();
  await panel.getByText('Offline draft',{exact:true}).locator('..').getByRole('button',{name:'Open',exact:true}).click();
  await panel.locator('textarea').fill('# Keep unsaved edit');
  page.once('dialog',d=>d.dismiss());
  await signIn.click();
  await expect(signIn).toBeEnabled();
  await expect(panel.locator('textarea')).toHaveValue('# Keep unsaved edit');
  expect(await page.evaluate(()=>window.notesFixture.starts)).toBe(0);
  await panel.getByRole('button',{name:'Save on this device'}).click();
  await expect(panel.getByText('Keep unsaved edit',{exact:true})).toBeVisible();
});
