const {test, expect} = require('../../app/node_modules/@playwright/test');

test('Replace a Greek word with another word and a comparison in the same bottom panel', async ({page}) => {
  await page.goto('/en/Biblia/TR/J/1/');
  const words = page.locator('#v1 .token');
  await words.first().click();
  const panel = page.locator('#dock');
  await expect(panel.locator('[data-full]')).toHaveAttribute('href', await words.first().getAttribute('href'));
  await expect(panel.locator('..')).toHaveAttribute('data-edge', 'bottom');
  const box = await panel.boundingBox();
  await words.nth(1).click();
  await expect(panel.locator('[data-full]')).toHaveAttribute('href', await words.nth(1).getAttribute('href'));
  await page.locator('#v1 .verse-compare').click();
  await expect(panel.locator('[data-full]')).toHaveAttribute('href', '/en/Biblia/Werset/J/1/1/');
  expect(await panel.boundingBox()).toEqual(box);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await panel.getByRole('link', {name:'Next',exact:true}).click();
  await expect(panel.locator('[data-full]')).toHaveAttribute('href', '/en/Biblia/Werset/J/1/2/');
  await expect(page).toHaveURL('/en/Biblia/TR/J/1/');
  await panel.locator('[data-undock]').click();
  const modal = page.getByRole('dialog');
  const word = modal.locator('.token').first();
  const href = await word.getAttribute('href');
  await word.click();
  await expect(modal.locator('[data-full]')).toHaveAttribute('href',href);
  await expect(panel).toHaveCount(0);
});

test('Tabs remember continuous reading and a detached magnifier independently', async ({page}) => {
  await page.goto('/en/Biblia/TNP/J/3/');
  const continuous = page.getByLabel('Continuous reading');
  await continuous.check();
  const chapter = n => page.locator('.passage[data-chapter="' + n + '"]');
  await expect(chapter(21)).toBeAttached({timeout:45000});
  await expect(chapter(1)).toBeAttached();
  await expect(page.locator('main .pager')).toHaveCount(0);
  await expect(chapter(1).locator('strong').first()).toBeAttached();
  await expect(page.locator('#v16 sup a')).toHaveCount(2);
  await page.locator('#v16 sup a').last().click();
  await page.locator('#dock [data-undock]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-full]')).toHaveAttribute('href',/16\/#note-2$/);
  await page.mouse.click(4,4);
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button',{name:'New tab'}).click();
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveCount(2);
  await expect(continuous).not.toBeChecked();
  await expect(chapter(1)).toHaveCount(0);
  await page.locator('#v16 .verse-compare').click();
  await expect(page.locator('.pane-view')).toHaveAttribute('data-edge','bottom');
  await page.locator('#dock [data-edge-select]').selectOption('left');
  await expect(page.locator('.pane-view')).toHaveAttribute('data-edge','left');
  await tabs.first().click();
  await expect(continuous).toBeChecked();
  await expect(chapter(21)).toBeAttached();
  await expect(page.locator('#dock')).toHaveCount(0);
  await page.locator('#v16 .verse-number').click();
  await page.locator('#v17 .verse-number').click();
  await page.locator('#v16').evaluate(v=>v.scrollIntoView({block:'center'}));
  await expect(page).toHaveScreenshot('en-continuous-selection.png');
  await chapter(2).locator('.verse-compare').first().click();
  await expect(dialog.locator('[data-full]')).toHaveAttribute('href','/en/Biblia/Werset/J/2/1/');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(continuous).toBeChecked({timeout:45000});
  await page.locator('#v16 sup a').first().click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await tabs.last().click();
  await expect(page.locator('.pane-view')).toHaveAttribute('data-edge','left');
  await expect(page.locator('#dock [data-full]')).toHaveAttribute('href','/en/Biblia/Werset/J/3/16/');
  await page.getByRole('button',{name:'Close tab'}).click();
  await expect(tabs).toHaveCount(1);
  await expect(continuous).toBeChecked();
  await continuous.uncheck();
  await expect(page.locator('.passage')).toHaveCount(1);
  await expect(page.locator('main .pager')).toHaveCount(2);
  await expect(page.locator('main .pager').first()).toBeVisible();
  await expect(page.locator('main .pager').last()).toBeVisible();
});

test('Collect nonconsecutive verses from different books as linked Markdown', async ({page,context}) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.goto('/pl/Biblia/TNP/J/3/');
  const copy = page.locator('[data-copy-verses]');
  await expect(copy).toBeHidden();
  const select = n => page.locator('#v'+n+' .verse-number').click();
  await select(16);
  await select(15);
  await select(17);
  await select(18);
  await select(17);
  await expect(page.locator('#v16 .verse-number')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#dock')).toHaveCount(0);
  await expect(copy).toHaveText('Kopiuj Markdown (3)');
  await page.getByRole('button',{name:'Nowa karta'}).click();
  await expect(page.getByRole('tab')).toHaveCount(2);
  await page.locator('.crumbs a[href="/pl/Biblia/TNP/"]').click();
  await page.locator('main a[href="/pl/Biblia/TNP/Hbr/"]').click();
  await page.locator('main a[href="/pl/Biblia/TNP/Hbr/3/"]').click();
  await select(1);
  await expect(copy).toHaveText('Kopiuj Markdown (4)');
  await copy.click();
  const value = await page.evaluate(() => navigator.clipboard.readText());
  expect(value).toContain('# [Ewangelia Jana 3:15–16](https://didaske.com/pl/Biblia/TNP/J/3/#v15)\n\n> 15. ');
  expect(value).toContain('\n> 16. W ten właśnie sposób Bóg umiłował świat');
  expect(value).toContain('\n\n# [Ewangelia Jana 3:18](https://didaske.com/pl/Biblia/TNP/J/3/#v18)\n\n> 18. ');
  expect(value).toContain('\n\n# [Hebrajczyków 3:1](https://didaske.com/pl/Biblia/TNP/Hbr/3/#v1)\n\n> 1. Dlatego też');
  expect(value).not.toMatch(/\*|> 17\./);
  await page.getByRole('tab').first().click();
  await expect(page.locator('#v16 .verse-number')).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'Wyczyść zaznaczenie'}).click();
  await expect(copy).toBeHidden();
  await expect(page.locator('#v16 .verse-number')).toHaveAttribute('aria-pressed','false');
});

for (const locale of ['pl','en']) {
  test(`Navigate from both ends of a single chapter in ${locale}`, async ({page},testInfo) => {
    const base = '/' + locale + '/Biblia/TNP/J/';
    const before = page.locator('main .pager:has(+ .passage)');
    const after = page.locator('main .passage + .pager');
    const verify = async (neighbors) => {
      await expect(page.locator('main .passage')).toHaveCount(1);
      await expect(before).toHaveCount(1);
      await expect(after).toHaveCount(1);
      for (const pager of [before,after]) {
        await expect(pager.locator('a')).toHaveCount(neighbors.length);
        for (const [i,n] of neighbors.entries()) {
          await expect(pager.locator('a').nth(i)).toHaveAttribute('href',base+n+'/');
        }
      }
    };
    await page.goto(base+'3/');
    await expect(page.locator('[data-continuous]')).not.toBeChecked();
    await verify([2,4]);
    await before.scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath(locale+'-chapter-top.png'),animations:'disabled'});
    await after.scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath(locale+'-chapter-bottom.png'),animations:'disabled'});
    await after.locator('a').last().click();
    await expect(page).toHaveURL(base+'4/');
    await verify([3,5]);
    await before.locator('a').first().click();
    await expect(page).toHaveURL(base+'3/');
    await verify([2,4]);
    await page.goto(base+'1/');
    await verify([2]);
    // The sample static build only emits John 1–4; use the live reader for other chapters.
    await page.goto(base);
    await expect(page.getByRole('tab')).toBeVisible();
    await page.locator('main [data-body] a[href="'+base+'21/"]').click();
    await expect(page).toHaveURL(base+'21/');
    await verify([20]);
    const single = '/'+locale+'/Biblia/TR/Flm/';
    await page.goto(single);
    await expect(page.getByRole('tab')).toBeVisible();
    await page.locator('main [data-body] a[href="'+single+'1/"]').click();
    await expect(page).toHaveURL(single+'1/');
    await expect(page.locator('main .passage[data-chapter="1"]')).toHaveCount(1);
    await expect(page.locator('main .pager')).toHaveCount(0);
  });
}
