const {test, expect} = require('../../app/node_modules/@playwright/test');

for (const locale of ['pl', 'en']) {
  test('Global search composes and restores a scoped query in ' + locale, async ({page}) => {
    const polish = locale === 'pl';
    await page.goto('/' + locale + '/Biblia/TNP/J/3/');
    const field = page.locator('dialog input[name=q]');
    const suggestions = page.locator('dialog .search-suggestions');
    // The static chapter is visible before startup mounts the reading pane and
    // restores its scroll position. Scroll the mounted verse, not the static one.
    await page.locator('[data-pane="main"] .reading-pane-body #v30').scrollIntoViewIfNeeded();
    await page.locator('[data-open-search]').click();
    await expect(field).toBeInViewport();
    const chips = page.locator('dialog .search-input-row .search-filter-chips');
    await expect(chips.locator('[data-filter=in]')).toHaveAttribute('data-value','bible');
    await expect(chips.locator('[data-filter=translation]')).toHaveAttribute('data-value','TNP');
    await expect(chips.locator('[data-filter=book]')).toHaveAttribute('data-value','J');
    await expect(chips.locator('[data-filter=lang]')).toHaveAttribute('data-value','pl');
    await expect(chips.locator('[data-filter=book]')).toContainText(polish ? 'Ewangelia Jana' : 'John');
    await field.click();
    await expect(suggestions.getByRole('button', {name:'AND', exact:true})).toBeVisible();
    await expect(chips.locator('.search-filter-chip')).toHaveCount(4);
    await expect.soft(page).toHaveScreenshot(locale + '-search-suggestions.png');
    await suggestions.getByRole('button', {name:polish ? /^Przekład/ : /^Translation/}).click();
    await suggestions.getByRole('button', {name:/UBG/}).click();
    await suggestions.getByRole('button', {name:/book:/}).click();
    await suggestions.getByRole('button', {name:polish ? /^Ewangelia Jana/ : /^John/}).click();
    await suggestions.getByRole('button', {name:/lang:pl/}).click();
    await expect(field).toHaveValue('""');
    await expect(chips.locator('[data-filter=translation]')).toHaveAttribute('data-value','UBG');
    await chips.locator('[data-filter=in]').click();
    await expect(chips.locator('[data-filter=in]')).toHaveCount(0);
    await expect(chips.locator('.search-filter-chip')).toHaveCount(3);
    await field.click();
    await page.locator('.all-search-results').focus();
    await expect(suggestions).toBeVisible();
    await expect(chips.locator(".search-filter-chip:visible")).toHaveCount(3);
    const query = 'translation:UBG book:J lang:pl ("życie wieczne" OR świat) AND Jezus';
    await field.fill('translation:UBG book:J lang:pl "życie wieczne"');
    await field.click();
    await suggestions.getByRole('button', {name:'OR', exact:true}).click();
    await expect(field).toHaveValue('"życie wieczne" OR ');
    await field.fill(query);
    await field.press('Enter');
    const hits = page.locator('main .hits li');
    await expect(hits.first()).toBeVisible();
    for (const result of await hits.all()) {
      await expect(result.locator(':scope > a')).toHaveAttribute('href', /\/Biblia\/UBG\/J\//);
      await expect(result.locator('p')).toHaveAttribute('lang', 'pl');
    }
    const first = hits.first().locator(':scope > a');
    const target = new URL(await first.getAttribute('href'), page.url());
    await first.click();
    await expect(page).toHaveURL(target.href);
    await page.goBack();
    await page.locator("[data-open-search]").click();
    await expect(page.locator('dialog input[name=q]')).toHaveValue('("życie wieczne" OR świat) AND Jezus');
    await expect(page.locator('dialog .search-filter-chip')).toHaveCount(3);
    await page.keyboard.press('Escape');
    await expect(hits.first()).toBeVisible();
  });
}

test('Greek word search, NOT and malformed Boolean syntax', async ({page}) => {
  const query = 'in:bible lang:grc λόγος NOT θεός';
  await page.goto('/en/Search/?' + new URLSearchParams({q:query}));
  const hits = page.locator('main .hits');
  await expect(hits.locator('a').first()).toHaveAttribute('href', /\/Biblia\/(?:TR|F35-GRC)\//, {timeout:45000});
  // Both Greek editions are valid in this scope; verify every result, not an
  // accidental ranking of one edition above the other.
  for (const result of await hits.locator('li').all()) {
    await expect(result.locator(':scope > a')).toHaveAttribute('href', /\/Biblia\/(?:TR|F35-GRC)\//);
    await expect(result.locator('p')).toHaveAttribute('lang', 'grc');
    const text = (await result.locator('p').innerText()).toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replaceAll('ς','σ');
    expect(text).toMatch(/(?:^|[^\p{L}\p{N}])λογοσ/u);
    expect(text).not.toMatch(/(?:^|[^\p{L}\p{N}])θεοσ/u);
  }
  await page.locator('[data-open-search]').click();
  const field = page.locator('dialog input[name=q]');
  await field.fill('λόγος OR');
  await field.press('Enter');
  // The committed search can briefly announce progress while the previous
  // result count still exists. Await completion, then assert the error in
  // the active results region rather than every live region on the page.
  await expect(page.locator('.search-dialog')).toHaveCount(0);
  await expect(page.locator('.search-activity')).toHaveCount(0);
  await expect(page.locator('[data-pane=main] main').getByRole('status')).toContainText('Check the search syntax');
  await expect(hits).toHaveCount(0);
});


for (const locale of ['pl','en']) {
  test('Context chips are removable independently on literature and Bible routes in ' + locale, async ({page}) => {
    await page.goto('/' + locale + '/Teksty/');
    await page.locator('[data-open-search]').click();
    const header = page.locator('dialog form.search');
    const chips = header.locator('.search-filter-chip');
    await expect(chips).toHaveCount(1);
    await expect(chips.first()).toHaveAttribute('data-value','literature');
    await expect(page.locator('main a[href*="Search"]')).toHaveCount(0);
    await chips.first().click();
    await expect(chips).toHaveCount(0);
    await header.locator('input').fill('λογος');
    await header.locator('input').press('Enter');
    await expect(page).toHaveURL(/[?&]q=([^&]+)$/);
    expect(new URL(page.url()).searchParams.get('q')).toBe('λογος');
    await page.goto('/' + locale + '/Biblia/TNP/J/3/');
    await page.locator('[data-open-search]').click();
    await expect(chips).toHaveCount(4);
    await header.locator('input').focus();
    await header.locator('[data-filter=book]').click();
    await expect(header.locator('[data-filter=book]')).toHaveCount(0);
    await expect(chips).toHaveCount(3);
    await header.locator('input').fill('mił');
    await header.locator('input').press('Enter');
    await expect(page.locator('main .hits li').first()).toBeVisible();
    const query = new URL(page.url()).searchParams.get('q');
    expect(query).toContain('translation:TNP');
    expect(query).toContain('lang:pl');
    expect(query).not.toContain('book:');
    await page.locator('[data-open-search]').click();
    await expect(page.locator('dialog .search-filter-chip')).toHaveCount(3);
  });
}


for (const locale of ['pl','en']) {
  test('Inline chips support typed and dropdown qualifiers in ' + locale, async ({page}) => {
    await page.goto('/' + locale + '/Search/');
    await page.locator('[data-open-search]').click();
    const form = page.locator('dialog form.search');
    const field = form.locator('input[name=q]');
    const row = form.locator('.search-input-row');
    const chips = row.locator('.search-filter-chip');
    const menu = form.locator('.search-suggestions');
    await field.fill('translation:TN');
    await expect(chips).toHaveCount(0);
    await expect(menu.getByRole('button',{name:/TNP/})).toBeVisible();
    await field.fill('translation:TNP ');
    await expect(row.locator('[data-filter=translation]')).toHaveAttribute('data-value','TNP');
    await expect(field).toHaveValue('');
    await field.fill('book:J');
    await field.press('Enter');
    await expect(row.locator('[data-filter=book]')).toHaveAttribute('data-value','J');
    await expect(field).toHaveValue('');
    await row.locator('[data-filter=translation]').click();
    await row.locator('[data-filter=book]').click();
    await field.click();
    await menu.getByRole('button',{name:/author:/}).click();
    await menu.getByRole('button',{name:/philo|filon/i}).click();
    await expect(row.locator('[data-filter=author]')).toHaveAttribute('data-value','philo');
    await menu.getByRole('button',{name:/work:/}).click();
    await menu.getByRole('button',{name:/tlg001/}).click();
    await expect(row.locator('[data-filter=work]')).toHaveAttribute('data-value','tlg001');
    await menu.getByRole('button',{name:/edition:/}).click();
    await menu.getByRole('button',{name:/1st1K-eng1/}).click();
    await expect(row.locator('[data-filter=edition]')).toHaveAttribute('data-value','1st1K-eng1');
    await field.fill('lang:en ');
    await expect(row.locator('[data-filter=lang]')).toHaveAttribute('data-value','en');
    await field.fill('creation');
    await field.press('Enter');
    await expect(page.locator('main .hits a').first()).toHaveAttribute('href',/\/Teksty\/philo\/tlg001\/1st1K-eng1\//);
  });
}



test('Search entry point is available in static markup and focuses the modal after startup', async ({page}) => {
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/assets/index-*.js',async route=>{await gate;await route.continue();});
  try {
    await page.goto('/pl/Search/',{waitUntil:'commit'});
    await expect(page.locator('[data-open-search]')).toBeVisible();
    await expect(page.locator('form.search')).toHaveCount(0);
    release();
    await page.locator('[data-pane=main]').waitFor();
    await page.locator('[data-open-search]').click();
    const field=page.locator('dialog input[name=q]');
    await expect(field).toBeFocused();
    await field.fill('translation:TN');
    await page.locator('dialog .search-suggestions').getByRole('button',{name:/TNP/}).click();
    await expect(page.locator('dialog [data-filter=translation]')).toHaveAttribute('data-value','TNP');
  } finally {release();}
});

test('Passive Bible reading renders contextual labels without initializing SQLite', async ({page}) => {
  await page.addInitScript(() => {
    const original = Worker.prototype.postMessage;
    window.__searchMetadataQueries = [];
    Worker.prototype.postMessage = function(message,...rest) {
      if (message?.name === 'lookupBook') window.__searchMetadataQueries.push(message.name);
      return original.call(this,message,...rest);
    };
  });
  const snapshots = [];
  page.on('request', request => {
    if (/\/data\/(?:content|literature)\.sqlite3\.gz(?:[?#]|$)/.test(request.url())) snapshots.push(request.url());
  });
  await page.goto('/en/Biblia/TNP/J/3/');
  await page.locator('[data-open-search]').click();
  const book = page.locator('dialog .search-filter-chip[data-filter=book]');
  await expect(book).toHaveText('John×');
  await expect(page.locator('[data-pane="main"] #v16')).toBeVisible();
  expect(await page.evaluate(() => window.__searchMetadataQueries)).toEqual([]);
  expect(snapshots).toEqual([]);
});

test('Switching translations can find Greek from a Polish chapter', async ({page}) => {
  await page.goto('/pl/Biblia/TNP/J/1/');
  await page.locator('[data-open-search]').click();
  const form = page.locator('dialog form.search');
  const field = form.locator('input[name=q]');
  await expect(form.locator('[data-filter=lang]')).toHaveAttribute('data-value','pl');
  await field.fill('translation:TR λόγος');
  await expect(form.locator('[data-filter=lang]')).toHaveCount(0);
  await field.press('Enter');
  await expect(page.locator('main .hits a').first()).toHaveAttribute('href',/\/Biblia\/TR\/J\//,{timeout:45000});
  await expect(page.locator('main .hits p').first()).toHaveAttribute('lang','grc');
});


test('Chapter-scoped search renders selectable, comparable Bible verses',async({page})=>{
  await page.goto('/en/Search/?'+new URLSearchParams({q:'translation:TNP book:J chapter:3 mił'}));
  const verse=page.locator('main .hits .search-verse').first();
  await expect(verse).toBeVisible({timeout:45000});
  await verse.locator('[data-selection]').click();
  await expect(page.locator('.selection-tools')).toBeVisible();
  await page.locator('.share-verses summary').click();
  await expect(page.locator('[data-copy-whatsapp]')).toBeVisible();
  await verse.locator('.verse-compare').click();
  await expect(page.locator('#dock [data-full]')).toBeVisible();
});

for (const locale of ['pl','en']) {
  test('Strong filter is readable above the field and the idle modal has no empty results area ('+locale+')', async ({page})=>{
    await page.goto('/'+locale+'/Search/');
    await page.locator('[data-open-search]').click();
    const dialog=page.locator('dialog.search-dialog');
    const input=dialog.locator('input[name=q]');
    const filter=dialog.locator('.search-suggestions').getByRole('button',{name:/concordance:only/});
    await expect(filter).toBeInViewport();
    await expect(dialog.locator('.search-preview')).toBeHidden();
    const filterBox=await filter.boundingBox(), inputBox=await input.boundingBox();
    expect(filterBox.y+filterBox.height).toBeLessThan(inputBox.y);
    await filter.click();
    await expect(dialog.locator('[data-filter=concordance]')).toHaveAttribute('data-value','only');
    await input.fill('G4983');
    await expect(dialog.locator('.search-preview .hits a').first()).toBeVisible({timeout:45000});
    await expect(dialog.locator('.search-preview .hits a').first()).toHaveAttribute('href',/\/Biblia\/(?:TR|F35-GRC|F35-ENG)\//);
    await input.fill('body');
    await expect(dialog.locator('.search-preview')).toContainText(locale==='pl'?'Wpisz kod Stronga':'Enter a Strong code');
    await input.fill('');
    await expect(dialog.locator('.search-preview')).toBeHidden();
  });
}
