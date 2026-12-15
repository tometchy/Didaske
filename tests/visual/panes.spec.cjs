const { test, expect } = require('../../app/node_modules/@playwright/test');

for (const locale of ['en', 'pl']) {
  test(`Read two Bible translations over literature with a pinned detail in ${locale}`, async ({ page }) => {
    const chapter = '/' + locale + '/Biblia/TNP/J/3/';
    await page.goto(chapter);
    await page.locator('[data-pane=main] [data-panel-menu]').click();
    const menu = page.locator('#panel-menu');
    await menu.locator('[name=content]').selectOption('current');
    await menu.locator('[name=placement]').selectOption('right');
    await menu.locator('[data-add-panel]').click();

    const second = page.locator('.reading-pane:not([data-pane=main])').first();
    await second.locator('.edition-switcher summary').click();
    await second.locator('.edition-switcher a[href*="/UBG/"]').click();
    await expect(second.locator('h1')).toContainText('3');
    await expect(second.locator('.edition-switcher summary')).toContainText('UBG');

    await page.locator('[data-pane=main] [data-panel-menu]').click();
    await menu.locator('[name=content]').selectOption('literature');
    await menu.locator('[name=placement]').selectOption('bottom');
    await menu.locator('[data-add-panel]').click();
    const literatureId = await page.locator('.reading-row').last().locator('[data-pane]').getAttribute('data-pane');
    const literature = page.locator(`[data-pane="${literatureId}"]`);
    await literature.locator('a[href$="/Teksty/ignatius/"]').click();
    await literature.locator('a[href$="/Ojcowie/Ignatius/Ef/"]').click();
    await literature.locator('a[href$="/Ojcowie/Ignatius/Ef/0/"]').click();
    await expect(literature.locator('.verse').first()).toBeVisible();

    await page.locator('#app #v16 sup a').first().click();
    const detail = page.locator('#dock');
    const fullPage = await detail.locator('[data-full]').getAttribute('href');
    await detail.locator('[data-edge-select]').selectOption('right');
    await expect(page.locator('#dock [data-full]')).toHaveAttribute('href', fullPage);
    await expect(page.locator('.reading-row').first().locator(':scope > [data-pane]')).toHaveCount(2);
    await expect(page.locator('.reading-row').last().locator(':scope > [data-pane]')).toHaveCount(1);
    await expect(page.locator('.reading-row').first().locator('[data-pane=main]').locator('#dock')).toBeVisible();

    await literature.locator('[data-panel-menu]').click();
    await menu.locator('[name=destination]').selectOption('main');
    await menu.locator('[name=direction]').selectOption('top');
    await menu.locator('[data-move-panel]').click();
    await expect(page.locator('.reading-row').first().locator(`[data-pane="${literatureId}"] .verse`).first()).toBeVisible();
    await expect(page.locator('#dock [data-full]')).toHaveAttribute('href', fullPage);
    await expect(page).toHaveURL(chapter);
    await literature.locator('[data-panel-menu]').click();
    await menu.locator('[name=destination]').selectOption('main');
    await menu.locator('[name=direction]').selectOption('bottom');
    await menu.locator('[data-move-panel]').click();
    await page.reload();
    await expect(page.locator('.reading-row').last().locator(`[data-pane="${literatureId}"] .verse`).first()).toBeVisible();
    await expect(page.locator('#dock [data-full]')).toHaveAttribute('href', fullPage);
    await expect(page.locator('[data-pane=main] [data-panel-menu]')).toBeInViewport();
    await expect(page).toHaveScreenshot(locale + '-reading-panels.png');
  });
}

test('Search and reading stay independent in a two-by-two layout', async ({page, context}) => {
  const chapter = '/en/Biblia/TNP/J/3/';
  await page.goto(chapter);
  const menu = page.locator('#panel-menu');
  async function add(from, content, placement) {
    await from.locator('[data-panel-menu]').click();
    await menu.locator('[name=content]').selectOption(content);
    await menu.locator('[name=placement]').selectOption(placement);
    await menu.locator('[data-add-panel]').click();
  }
  const main = page.locator('[data-pane=main]');
  const top = page.locator('.reading-row').first();
  const bottom = page.locator('.reading-row').last();
  await add(main, 'search', 'right');
  await add(main, 'current', 'bottom');
  await add(bottom.locator('.reading-pane'), 'current', 'right');
  await expect(top.locator(':scope > [data-pane]')).toHaveCount(2);
  await expect(bottom.locator(':scope > [data-pane]')).toHaveCount(2);

  const search = top.locator('.reading-pane:not([data-pane=main])');
  const query = 'translation:UBG book:J "życie wieczne"';
  await search.locator('[name=q]').fill(query);
  await search.locator('[name=q]').press('Enter');
  const result = search.locator('.hits a').first();
  await expect(result).toHaveAttribute('href', /\/Biblia\/UBG\/J\//, {timeout: 45000});
  await result.click();
  const selected = search.locator('.verse[id*="-v"]').first();
  await expect(selected).toBeVisible();
  expect(await selected.getAttribute('id')).not.toMatch(/^v/);
  await search.locator('[data-pane-back]').click();
  await expect(search.locator('[name=q]')).toHaveValue('"życie wieczne"');
  await expect(search.locator('[data-filter=translation]')).toHaveAttribute('data-value','UBG');
  await expect(search.locator('[data-filter=book]')).toHaveAttribute('data-value','J');
  await expect(result).toBeVisible();

  const study = main.locator('#dock');
  await main.locator('#v16 sup a').last().click();
  const other = bottom.locator('.reading-pane').first();
  await other.locator('sup a').first().click();
  await expect(other.locator('[data-full]')).toBeVisible();
  await expect(study.locator('[data-full]')).toHaveAttribute('href', /\/16\/#note-2$/);
  await expect(page).toHaveURL(chapter);
  await expect(main.locator('#v16 sup a')).toHaveCount(2);

  const secondTab = await context.newPage();
  await secondTab.goto(chapter);
  await expect(secondTab.locator('[data-panel-menu]')).toBeVisible();
  await expect(secondTab.locator('.reading-pane')).toHaveCount(1);
  await secondTab.close();
  await study.locator('[data-undock]').click();
  await expect(page.locator('#detail-modal [data-full]')).toHaveAttribute('href', /\/16\/#note-2$/);
  await page.keyboard.press('Escape');
  await expect(study).toHaveCount(0);
  await expect(other.locator('[data-full]')).toBeVisible();
});
