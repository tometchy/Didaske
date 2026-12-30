const {test,expect}=require('../../app/node_modules/@playwright/test');
const path=require('node:path');
test('Local notes search stays in the modal and opens the actual note',async({page})=>{
  await page.goto('/en/Notes/');
  const panel=page.locator('.private-notes');
  await panel.getByRole('button',{name:'My first note'}).click();
  await panel.locator('textarea').fill('# Unique note\nAn unmistakable local word');
  await panel.getByRole('button',{name:'Save on this device'}).click();
  await panel.getByRole('button',{name:'Unique note'}).waitFor();
  await panel.getByRole('button',{name:'New note'}).click();
  await panel.locator('textarea').fill('# Different note');
  await panel.getByRole('button',{name:'Save on this device'}).click();
  await panel.getByRole('button',{name:'Different note'}).click();
  await expect(panel.locator('textarea')).toHaveValue('# Different note');
  await page.locator('[data-open-search]').click();
  await page.locator('dialog input[name=q]').fill('in:notes unmistakable');
  await expect(page.locator('.private-search-hit')).toContainText('Unique note');
  await page.locator('.all-search-results').click();
  await expect(page).toHaveURL('/en/Notes/');
  await expect(page.locator('.private-search-hit')).toContainText('Unique note');
  await page.locator('.private-search-hit').click();
  await expect(page.locator('dialog.search-dialog')).toHaveCount(0);
  await expect(panel.locator('textarea')).toHaveValue('# Unique note\nAn unmistakable local word');
  await expect(page).toHaveURL('/en/Notes/');
});
test('Private EPUB imports text without executing HTML and is searchable only on-device',async({page})=>{
  await page.goto('/en/Teksty/');
  const library=page.locator('.private-library');
  await library.locator('summary').click();
  await library.locator('input[type=file]').setInputFiles(path.resolve(__dirname,'../fixtures/private-book.epub'));
  await expect(library.locator('pre')).toContainText('Unrepeatable test phrase');
  expect(await page.evaluate(()=>window.__privateEpubExecuted)).toBeUndefined();
  await library.locator('select').selectOption('1');
  await expect(library.locator('pre')).toContainText('Different section');
  await expect(library.locator('pre')).not.toContainText('Unrepeatable test phrase');
  await page.locator('[data-open-search]').click();
  await page.locator('dialog input[name=q]').fill('in:books zolw');
  await expect(page.locator('.private-search-hit')).toContainText('Private fixture');
  await page.locator('.private-search-hit').click();
  await expect(page.locator('dialog.search-dialog')).toHaveCount(0);
  await expect(library.locator('pre')).toContainText('Unrepeatable test phrase');
  await expect(page).toHaveURL('/en/Teksty/');
});

test('Private search retains readable results from a partial remote index and reuses an in-flight build',async({page})=>{
  await page.addInitScript(()=>{
    const account={id:71,login:'reader-test'},path='kdzj/notes/12c82c6d-51c5-414a-b9f4-c40c20ac095c.md';
    let resolve;
    const gate=new Promise(r=>resolve=r);
    window.privateSearchFixture={calls:0,release:()=>resolve()};
    window.__TAURI__={core:{invoke:async(command,args)=>{
      if(command==='desktop_update_channel')return false;
      if(command==='read_public')return [];
      if(command==='github_status')return {configured:true,user:account};
      if(command==='github_notes')return {id:91,ownerId:71,name:'Notes',defaultBranch:'master'};
      if(command==='github_list_notes')return [{path,blobSha:'a'.repeat(40)}];
      if(command==='github_get_note')return {markdown:'# Readable note\nMatching text',blobSha:'a'.repeat(40)};
      if(command==='github_note_search_page'){
        window.privateSearchFixture.calls++;
        await gate;
        return {snapshot:'head',hasMore:false,partial:true,notes:[{path,markdown:'# Readable note\nMatching text'}]};
      }
      throw Error('Unexpected '+command);
    }}};
  });
  await page.goto('/en/Notes/');
  await expect(page.locator('.private-notes').getByRole('button',{name:'Readable note'})).toBeVisible();
  await page.locator('[data-open-search]').click();
  const input=page.locator('dialog input[name=q]');
  await input.fill('in:notes initial');
  await expect.poll(()=>page.evaluate(()=>window.privateSearchFixture.calls)).toBe(1);
  await input.fill('in:notes matching');
  await page.evaluate(()=>window.privateSearchFixture.release());
  await expect(page.locator('.private-search-hit')).toContainText('Readable note');
  await expect(page.locator('.search-preview [role=status]')).toContainText(/partial|incomplete/i);
  expect(await page.evaluate(()=>window.privateSearchFixture.calls)).toBe(1);
});
