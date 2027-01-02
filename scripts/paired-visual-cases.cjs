// The same semantic states are exercised on both builds, including views whose
// normal tests make only geometry/behavior assertions (e.g. PR #76).
const chapter = '/Biblia/TNP/J/3/';
const first = '/Biblia/TNP/J/1/';
const note = async page => {
  await page.locator('#v16 sup a').last().click();
  await page.locator('#dock [data-full]').waitFor({state:'visible'});
};
const scroll = selector => async page => page.locator(selector).scrollIntoViewIfNeeded();
// The installed reader adapter is simulated in this isolated browser capture.
// No account, private content or external GitHub request is used.
const notesFixture = signedIn => page => page.addInitScript(active => {
  const account = {id:71,login:"reader-test"};
  const path = "kdzj/notes/12c82c6d-51c5-414a-b9f4-c40c20ac095c.md";
  window.__TAURI__ = {core:{invoke:async (command,args) => {
    if (command==="desktop_update_channel") return false;
    if (command==="read_public") return [];
    if (command==="github_status") return {configured:true,user:active?account:null};
    if (command==="github_notes") return {id:91,ownerId:71,name:"Notes",defaultBranch:"master"};
    if (command==="github_list_notes") return [{path,blobSha:"a".repeat(40)}];
    if (command==="github_get_note" && args.path===path)
      return {markdown:"# Synthetic study note\nTest text.",blobSha:"a".repeat(40)};
    if (command==="github_note_history") return {snapshot:"synthetic",hasMore:false,versions:[{date:"2026-01-01T10:00:00Z",markdown:"# Earlier version\nSynthetic history."}]};
    throw Error("Unexpected native command "+command);
  }}};
}, signedIn);
const notesHeader = async page => {
  await page.locator(".private-notes h2").evaluate(el=>el.scrollIntoView({block:"start"}));
};
async function openSeptuagint(page, {side} = {}) {
  await page.locator('.edition-switcher summary').click();
  const lxx=page.locator('.edition-switcher a[href$="/Biblia/LXX/"]');
  // Only the historical base may lack the edition. A missing head is a failure.
  if(side==='base' && !(await lxx.count())) return false;
  await lxx.waitFor({state:'visible',timeout:15000});
  await lxx.click();
  await page.locator('a[href$="/Biblia/LXX/LXX-Rdz/"]').waitFor({state:'visible'});
  return true;
}
module.exports = [
  ['home', '/', null],
  ['bible-catalog', '/Biblia/', null],
  // Base may have no LXX edition; the proposed build must have it.
  ['septuagint-catalog', '/Biblia/', async (page,context) => {
    await openSeptuagint(page,context);
  }],
  ['septuagint-chapter', '/Biblia/', async (page,context) => {
    if(await openSeptuagint(page,context)) {
      await page.locator('a[href$="/Biblia/LXX/LXX-Rdz/"]').click();
      await page.locator('a[href$="/Biblia/LXX/LXX-Rdz/1/"]').click();
      await page.locator('#v1 [lang=grc]').waitFor({state:'visible'});
    }
  }],
  ['chapter-list', '/Biblia/TNP/J/', null],
  ['first-chapter-next-top', first, async page => {const toolbar=page.locator('.content-navigation:visible');if(await toolbar.count())await toolbar.scrollIntoViewIfNeeded();else await page.locator('main .pager').first().scrollIntoViewIfNeeded();}],
  ['first-chapter-next-bottom', first, async page => page.locator('main .pager').last().scrollIntoViewIfNeeded()],
  ['chapter-idle', chapter, null],
  ['chapter-reading', chapter, scroll('#v16')],
  ['search-filters-focused', chapter, async page => {
    if(await page.locator('[data-open-search]').count())await page.locator('[data-open-search]').click();
    else await page.locator('header input[name=q]').click();
    await page.locator('.search-suggestions').waitFor({state:'visible'});
  }],
  // The old reader has no live modal preview: complete the same search there
  // instead of pretending it had an equivalent preview interface.
  ['search-live-preview', chapter, async page => {
    const open=page.locator('[data-open-search]');
    if(await open.count()){
      await open.click();
      await page.locator('dialog input[name=q]').fill('mił');
      await page.locator('.search-preview .hits li').first().waitFor({state:'visible', timeout:45000});
    } else {
      const field=page.locator('header input[name=q]');
      await field.fill('mił');
      await field.press('Enter');
      await page.locator('main .hits li').first().waitFor({state:'visible', timeout:45000});
    }
  }],
  ['search-word-fragment', '/Biblia/TNP/', async page => {
    await page.locator('[data-open-search]').click();
    await page.locator('dialog input[name=q]').fill('wyczaju');
    // Capture the same completed search intent: the base has no matches,
    // the fixed build has matching verses. Do not capture the loading state.
    await page.locator('.search-preview .hits li, .search-preview [role=status]').first()
      .waitFor({state:'visible', timeout:45000});
  }],
  ['search-strong-concordance', '/Search/', async page => {
    await page.locator('[data-open-search]').click();
    const filter=page.locator('.search-suggestions button').filter({hasText:'concordance:only'});
    // The base does not have the concordance-only qualifier. Compare the
    // same Strong lookup without it instead of failing setup on the base.
    if(await filter.count())await filter.click();
    await page.locator('dialog input[name=q]').fill('G4983');
    await page.locator('.search-preview .hits li').first().waitFor({state:'visible', timeout:45000});
  }],
  ['search-results', '/Search/?q=translation%3ATNP%20book%3AJ%20mi%C5%82', async page => {
    await page.locator('.hits li').first().waitFor({state:'visible', timeout:45000});
  }],
  ['footnote-bottom', chapter, note],
  ['footnote-right', chapter, async page => {
    await note(page);
    await page.locator('#dock [data-edge-select]').selectOption('right');
    await page.locator('.pane-view[data-edge=right] #dock [data-full]').waitFor({state:'visible'});
  }],
  ['footnote-floating', chapter, async page => {
    await note(page);
    await page.locator('#dock [data-undock]').click();
    await page.getByRole('dialog').locator('[data-full]').waitFor({state:'visible'});
  }],
  ['reading-tabs', chapter, async page => {
    await page.locator('[data-new-tab]').click();
    await page.locator('[role=tab]').nth(1).waitFor({state:'visible'});
  }],
  ['greek-chapter', '/Biblia/TR/J/1/', null],
  ['greek-word', '/Biblia/TR/J/1/', async page => {
    await page.locator('#v1 .token').first().click();
    await page.locator('#dock [data-full]').waitFor({state:'visible'});
  }],
  ['greek-inflection', '/Biblia/TR/J/1/', async page => {
    await page.locator('#v1 .token').nth(4).click();
    await page.locator('#dock [data-full]').waitFor({state:'visible'});
  }],
  ['greek-compound-inflection', '/Biblia/TR/J/1/', async page => {
    await page.locator('#v5 .token').last().click();
    await page.locator('#dock [data-full]').waitFor({state:'visible'});
  }],
  // Compare the compact reading state: older builds already show only the
  // family and grammar; newer builds also have the collapsible form analysis.
  ['greek-compound-collapsed', '/Biblia/TR/J/1/', async page => {
    await page.locator('#v5 .token').last().click();
    await page.locator('#dock [data-full]').waitFor({state:'visible'});
    const summary=page.locator('#dock .word-inflection[open] > summary');
    if(await summary.count()) await summary.click();
  }],
  ['verse-comparison', '/Biblia/Werset/J/1/1/', null],
  ['dictionary', '/Dictionary/', null],
  ['knowledge', '/', async page=>{const knowledge=page.locator('header a[href$="/Knowledge/"]');if(await knowledge.count())await knowledge.click();else await page.locator('header a[href$="/Teksty/"]').click();}],
  ['context-tools', '/Biblia/TR/J/1/', async page=>{const tools=page.locator('[data-context-tools]');if(await tools.count())await tools.click();else await page.locator('.layer-selector summary').click();}],
  ['settings', '/', async page=>{const settings=page.locator('[data-open-settings]');if(await settings.count())await settings.click();else await page.locator('header a[href$="/Help/"]').click();}],
  ['literature-catalog', '/Teksty/', null],
  ['literature-author', '/Teksty/ignatius/', null],
  ['literature-passage', '/Ojcowie/Ignatius/Ef/1/', null],
  ['literature-edition-picker', '/Ojcowie/Ignatius/Ef/1/', async page => {
    await page.locator('.edition-switcher summary').click();
  }],
  // The base has no Polish Ignatius edition. Record the same reading intent
  // starting from the shared Greek chapter, then follow the new link if present.
  ['literature-polish-edition', '/Ojcowie/Ignatius/Ef/1/', async page => {
    await page.locator('.edition-switcher summary').click();
    const polish = page.locator('.edition-switcher a[href$="/Teksty/ignatius/Ef/lisiecki-1924-pl/1/"]');
    if (await polish.count()) {
      await polish.click();
      await page.locator('#s-1 [lang=pl]').waitFor({state:'visible'});
    }
  }],
  ['tags', '/Tag/', null],
  ['help', '/Help/', null],
  ['application', '/App/', null],
  // The base has no public Notes route; capture the same navigation intent
  // from Application without pretending a predecessor Notes view exists.
  ['public-notes', '/App/', async page => {
    const link=page.locator('header nav a[href$="/Notes/"]');
    if (await link.count()) {
      await link.click();
      await page.locator('.notes-warning').waitFor();
      await page.locator('.private-notes button').first().waitFor();
    }
  }],
  ['native-notes-sign-in', '/App/', async page => {
    await page.locator(".private-notes").getByRole("button",{name:/Sign in with GitHub|Zaloguj przez GitHub/}).waitFor();
    await notesHeader(page);
  }, notesFixture(false)],
  ['native-notes-connected', '/App/', async page => {
    const panel = page.locator(".private-notes");
    const oldConnect = panel.getByRole("button",{name:/Connect private Notes repository|Połącz prywatne repozytorium Notes/});
    const newNote = panel.getByRole("button",{name:/New note|Nowa notatka/});
    await oldConnect.or(newNote).first().waitFor();
    if (await oldConnect.count()) await oldConnect.click();
    await newNote.waitFor();
    const oldLoad = panel.getByRole("button",{name:/Open a repository file|Otwórz plik z repozytorium/});
    if (await oldLoad.count()) await oldLoad.click();
    await panel.getByRole("button",{name:/Synthetic study note|12c82c6d-51c5-414a-b9f4-c40c20ac095c/}).waitFor();
    await notesHeader(page);
  }, notesFixture(true)],
  ['verse-sharing', chapter, async page => {
    await page.locator('#v16 [data-verse-select], #v16 [data-selection], #v16 .verse-number').first().click();
    await page.locator('.share-verses summary').click();
  }],
  ['continuous-reading', chapter, async page => {
    await page.locator('[data-context-tools]').click();
    await page.locator('[data-continuous]').check();
    await page.locator('.passage[data-chapter="21"]').waitFor({state:'attached',timeout:45000});
    await page.locator('.passage[data-chapter="3"]').scrollIntoViewIfNeeded();
  }],
  ['native-notes-direct', '/Notes/', async page => {
    await page.locator('.private-notes button').first().waitFor({state:'visible'});
  }, notesFixture(false)],
  ['native-note-history', '/Notes/', async page => {
    const panel=page.locator('.private-notes');
    await panel.getByRole('button',{name:/Synthetic study note/}).click();
    // Opening a note loads the editor asynchronously. Wait for it before
    // testing whether the build has history; the base has no history control.
    await panel.locator('textarea').waitFor();
    const history=panel.getByRole('button',{name:/^History$|^Historia zmian$/});
    if(await history.count()) {
      await history.click();
      const dialog=page.locator('dialog.note-history');
      await dialog.getByRole('button',{name:/Earlier version/}).click();
      await dialog.locator('pre').first().waitFor({state:'visible'});
    }
  }, notesFixture(true)],
  ['private-book-import', '/Teksty/', async page => {
    const library=page.locator('.private-library');
    if(await library.waitFor({state:"attached",timeout:2000}).then(()=>true).catch(()=>false)) {
      await library.locator('summary').click();
      await library.locator('input[type=file]').setInputFiles(require('node:path').resolve(__dirname,'../tests/fixtures/private-book.epub'));
      await library.locator('pre').waitFor();
    }
  }]
];
