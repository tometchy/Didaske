const {test, expect} = require('../../app/node_modules/@playwright/test');

for (const locale of ['pl', 'en']) {
  test('Global search composes and restores a scoped query in ' + locale, async ({page}) => {
    const polish = locale === 'pl';
    await page.goto('/' + locale + '/Biblia/TNP/J/3/');
    const field = page.locator('header input[name=q]');
    const suggestions = page.locator('header .search-suggestions');
    // The static chapter is visible before startup mounts the reading pane and
    // restores its scroll position. Scroll the mounted verse, not the static one.
    await page.locator('[data-pane="main"] .reading-pane-body #v30').scrollIntoViewIfNeeded();
    await expect(field).toBeInViewport();
    await field.click();
    await expect(suggestions.getByRole('button', {name:'AND', exact:true})).toBeVisible();
    await expect(page).toHaveScreenshot(locale + '-search-suggestions.png');
    await suggestions.getByRole('button', {name:polish ? /^Przekład/ : /^Translation/}).click();
    await suggestions.getByRole('button', {name:/UBG/}).click();
    await suggestions.getByRole('button', {name:/book:/}).click();
    await suggestions.getByRole('button', {name:polish ? /^Ewangelia Jana/ : /^John/}).click();
    await suggestions.getByRole('button', {name:/lang:pl/}).click();
    await expect(field).toHaveValue('translation:UBG book:J lang:pl ""');
    await field.press('Escape');
    await expect(suggestions).toBeHidden();
    const query = 'translation:UBG book:J lang:pl ("życie wieczne" OR świat) AND Jezus';
    await field.fill('translation:UBG book:J lang:pl "życie wieczne"');
    await field.click();
    await suggestions.getByRole('button', {name:'OR', exact:true}).click();
    await expect(field).toHaveValue('translation:UBG book:J lang:pl "życie wieczne" OR ');
    await field.fill(query);
    await field.press('Enter');
    const hits = page.locator('.hits li');
    await expect(hits.first()).toBeVisible();
    for (const result of await hits.all()) {
      await expect(result.locator('a')).toHaveAttribute('href', /\/Biblia\/UBG\/J\//);
      await expect(result.locator('p')).toHaveAttribute('lang', 'pl');
    }
    const first = hits.first().locator('a');
    const target = new URL(await first.getAttribute('href'), page.url());
    await first.click();
    await expect(page).toHaveURL(target.href);
    await page.goBack();
    await expect(page.locator('main input[name=q]')).toHaveValue(query);
    await expect(hits.first()).toBeVisible();
  });
}

test('Greek word search, NOT and malformed Boolean syntax', async ({page}) => {
  const query = 'in:bible lang:grc λόγος NOT θεός';
  await page.goto('/en/Search/?' + new URLSearchParams({q:query}));
  const hits = page.locator('.hits');
  await expect(hits.locator('a').first()).toHaveAttribute('href', /\/Biblia\/TR\//, {timeout:45000});
  await expect(hits.locator('p').first()).toHaveAttribute('lang', 'grc');
  const field = page.locator('main input[name=q]');
  await field.fill('λόγος OR');
  await field.press('Enter');
  await expect(page.getByRole('status')).toContainText('Check the search syntax');
  await expect(hits).toHaveCount(0);
});
