const { test, expect } = require('../../app/node_modules/@playwright/test');

for (const locale of ['en', 'pl']) {
  test(`Read two Bible translations over literature with a pinned detail in ${locale}`, async ({ page }) => {
    const chapter = '/' + locale + '/Biblia/TNP/J/3/';
    await page.goto(chapter);
    await page.locator('#app [data-panel-menu]').click();
    const menu = page.locator('#panel-menu');
    await menu.locator('[name=content]').selectOption('current');
    await menu.locator('[name=placement]').selectOption('right');
    await menu.locator('[data-add-panel]').click();

    const second = page.locator('.reading-pane[data-pane]').first();
    await second.locator('.edition-switcher summary').click();
    await second.locator('.edition-switcher a[href*="/UBG/"]').click();
    await expect(second.locator('h1')).toContainText('3');
    await expect(second.locator('.edition-switcher summary')).toContainText('UBG');

    await page.locator('#app [data-panel-menu]').click();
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
    const detail = page.locator('#detail-modal');
    const fullPage = await detail.locator('[data-full]').getAttribute('href');
    await detail.locator('[data-edge-select]').selectOption('right');
    await detail.locator('[data-place]').click();
    await expect(page.locator('[data-workspace-detail] [data-full]')).toHaveAttribute('href', fullPage);
    await expect(page.locator('.reading-row').first().locator(':scope > [data-pane]')).toHaveCount(3);
    await expect(page.locator('.reading-row').last().locator(':scope > [data-pane]')).toHaveCount(1);
    await expect(page.locator('.reading-row').first().locator('[data-pane]').last().locator('[data-workspace-detail]')).toBeVisible();

    await literature.locator('[data-panel-menu]').click();
    await menu.locator('[name=destination]').selectOption('main');
    await menu.locator('[name=direction]').selectOption('top');
    await menu.locator('[data-move-panel]').click();
    await expect(page.locator('.reading-row').first().locator(`[data-pane="${literatureId}"] .verse`).first()).toBeVisible();
    await expect(page.locator('[data-workspace-detail] [data-full]')).toHaveAttribute('href', fullPage);
    await expect(page).toHaveURL(chapter);
    await literature.locator('[data-panel-menu]').click();
    await menu.locator('[name=destination]').selectOption('main');
    await menu.locator('[name=direction]').selectOption('bottom');
    await menu.locator('[data-move-panel]').click();
    await page.reload();
    await expect(page.locator('.reading-row').last().locator(`[data-pane="${literatureId}"] .verse`).first()).toBeVisible();
    await expect(page.locator('[data-workspace-detail] [data-full]')).toHaveAttribute('href', fullPage);
    await expect(page.locator('#app [data-panel-menu]')).toBeInViewport();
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
  const main = page.locator('#app');
  const top = page.locator('.reading-row').first();
  const bottom = page.locator('.reading-row').last();
  await add(main, 'search', 'right');
  await add(main, 'current', 'bottom');
  await add(bottom.locator('.reading-pane'), 'study', 'right');
  await expect(top.locator(':scope > [data-pane]')).toHaveCount(2);
  await expect(bottom.locator(':scope > [data-pane]')).toHaveCount(2);

  const search = top.locator('.reading-pane');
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
  await expect(search.locator('[name=q]')).toHaveValue(query);
  await expect(result).toBeVisible();

  const study = bottom.locator('[data-workspace-detail]');
  await main.locator('#v16 sup a').last().click();
  await page.getByRole('button', {name:'Show in study panel'}).click();
  await expect(study.locator('[data-full]')).toHaveAttribute('href', /\/16\/notes\/2\/$/);
  await expect(page).toHaveURL(chapter);
  await expect(main.locator('#v16 sup a')).toHaveCount(2);

  const secondTab = await context.newPage();
  await secondTab.goto(chapter);
  await expect(secondTab.locator('[data-panel-menu]')).toBeVisible();
  await expect(secondTab.locator('.reading-layout')).toHaveCount(0);
  await secondTab.close();
  await study.locator('[data-undock]').click();
  await expect(page.locator('#detail-modal [data-full]')).toHaveAttribute('href', /\/16\/notes\/2\/$/);
  await page.keyboard.press('Escape');
  await expect(bottom.locator('[data-workspace-detail]')).toHaveCount(0);
});
