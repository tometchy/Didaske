const {test, expect} = require('../../app/node_modules/@playwright/test');

for (const locale of ['pl','en']) {
  const chapter = '/' + locale + '/Biblia/TR/J/1/';
  const wordURL = '/' + locale + '/Biblia/Werset/J/1/5/#word-13';
  const rootURL = '/' + locale + '/Dictionary/family/lab/';
  const exampleURL = '/' + locale + '/Biblia/Werset/Mt/1/20/#word-18';

  test('Explore a compound and its root without leaving John 1 in ' + locale, async ({page}) => {
    await page.goto(chapter);
    await page.locator('#v5 .token').last().press('Enter');
    const panel = page.locator('#dock');
    const full = panel.locator('[data-full]');
    const back = panel.locator('[data-family-back]');
    await expect(full).toHaveAttribute('href',wordURL);
    await expect(panel.getByRole('link',{name:'κατά',exact:true})).toBeVisible();
    const base = panel.getByRole('link',{name:'λαμβάνω',exact:true});
    await expect(base).toBeVisible();
    const inflection=panel.locator('.word-inflection');
    await expect(inflection).toContainText('καταλαβ-');
    await expect(inflection).toContainText(locale==='pl'?'Końcówka':'Ending');
    await expect(inflection.getByText('-εν',{exact:true}).first()).toBeVisible();
    await expect.soft(panel).toHaveScreenshot(locale+'-greek-word.png');
    // The expanded analysis takes more space; collapsing it restores the
    // compact word-family/grammar view on narrow magnifiers.
    await inflection.locator('summary').click();
    await expect(inflection).toHaveJSProperty('open',false);
    await expect(inflection.locator('summary')).toBeInViewport({ratio:1});
    await expect(panel.locator('.word-parts')).toBeInViewport({ratio:1});
    await expect(panel.locator('dd').first()).toBeInViewport({ratio:0.5});
    await panel.getByRole('link',{name:'λαβ-',exact:true}).press('Enter');
    await expect(full).toHaveAttribute('href',rootURL);
    const example = panel.getByRole('link',{name:'παραλαμβάνω',exact:true});
    await expect(example).toHaveAttribute('href',exampleURL);
    await expect.soft(panel).toHaveScreenshot(locale+'-greek-family.png');
    await example.click();
    await expect(full).toHaveAttribute('href',exampleURL);
    await expect(panel).toContainText('G3880');
    await back.click();
    await expect(full).toHaveAttribute('href',rootURL);
    await expect(example).toBeInViewport();
    await back.click();
    await expect(full).toHaveAttribute('href',wordURL);
    await base.click();
    await expect(full).toHaveAttribute('href','/' + locale + '/Dictionary/family/G2983/');
    await expect(example).toBeVisible();
    await expect(page).toHaveURL(chapter);
  });

  test('Open the root from a public word link without JavaScript in ' + locale, async ({browser,baseURL}) => {
    const page = await browser.newPage({javaScriptEnabled:false,baseURL});
    try {
      await page.goto(wordURL);
      await expect(page.locator('#word-13:target .word-inflection')).toContainText('καταλαβ-');
      await expect(page.locator('#word-13:target .word-inflection')).toBeVisible();
      await page.locator('#word-13:target').getByRole('link',{name:'λαβ-'}).click();
      await expect(page).toHaveURL(rootURL);
      const example = page.getByRole('link',{name:'παραλαμβάνω',exact:true});
      await expect(example).toHaveAttribute('href',exampleURL);
      await expect(page.locator('.family-summary')).toContainText(locale === 'pl' ? 'brać' : 'take');
      await example.click();
      await expect(page.locator('#word-18:target')).toContainText('G3880');
    } finally { await page.close(); }
  });
}

test('Browser SQLite can follow a root when static details are unavailable',async ({page}) => {
  await page.route(/\/(?:Dictionary\/family|Biblia\/Werset)\//,route=>route.abort());
  await page.goto('/en/Biblia/TR/J/1/');
  await page.locator('#v1 .token').nth(4).click();
  const panel = page.locator('#dock');
  await expect(panel.locator('.word-inflection')).toContainText('λογο-');
  await panel.getByRole('link',{name:'λεγ- / λογ-'}).click();
  await expect(panel.getByRole('link',{name:'λέγω',exact:true})).toBeVisible();
  await expect(panel.getByRole('link',{name:'λόγος',exact:true})).toBeVisible();
});
