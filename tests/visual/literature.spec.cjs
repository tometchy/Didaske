const { test, expect } = require('../../app/node_modules/@playwright/test');

for (const locale of ['en', 'pl']) {
  const catalog = '/' + locale + '/Teksty/';
  const work = catalog + 'philo/tlg001/';
  const greek = work + '1st1K-grc1/1-25/';
  const english = work + '1st1K-eng1/1-25/';
  test('Literature catalog and navigation in ' + locale, async ({page}) => {
    await page.goto('/' + locale + '/');
    await page.locator('header nav a[href$="/Knowledge/"]').click();
    await page.locator('main a[href="' + catalog + '"]').click();
    await expect(page.getByRole('heading', {name:locale === 'en' ? 'Literature' : 'Literatura', exact:true})).toBeVisible();
    await expect(page.locator('[data-pdf]')).toHaveCount(0);
    await expect(page.locator('main a[href="' + catalog + 'ignatius/"]')).toBeVisible();
    await expect(page.locator('main a[href="' + catalog + 'philo/"]')).toBeVisible();
    await expect.soft(page).toHaveScreenshot(locale + '-literature.png', {fullPage:true, stylePath:require("node:path").join(__dirname,"full-workspace.css")});
    await page.locator('main a[href="' + catalog + 'filters/non-christian/"]').click();
    await expect(page.locator('main a[href="' + catalog + 'ignatius/"]')).toHaveCount(0);
    await page.locator('main a[href="' + catalog + 'philo/"]').click();
    await page.locator('main a[href="' + work + '"]').click();
    await page.locator('main a[href="' + greek + '"]').click();
    await expect(page.locator('#s-24 [lang=grc]')).toContainText('τὸν νοητὸν κόσμον');
    const marker = page.locator('#s-1 sup a').first();
    await marker.press('Enter');
    const dock = page.locator('#dock');
    await expect(dock.locator('blockquote')).toContainText('I p. 1 M.');
    await expect(dock.locator('[data-full]')).toHaveAttribute('href', greek + '#note-1-1');
    await dock.locator('[data-edge-select]').selectOption('left');
    await expect(page.locator('#dock blockquote')).toContainText('I p. 1 M.');
  });
  test('Philo editions and citations without JavaScript in ' + locale, async ({browser, baseURL}) => {
    const context = await browser.newContext({javaScriptEnabled:false, baseURL});
    try {
      const page = await context.newPage();
      await page.goto(work);
      await page.locator('main a[href="' + greek + '"]').click();
      await page.locator('.edition-switcher summary').click();
      await page.locator('.edition-switcher a[href="' + english + '"]').click();
      await expect(page.locator('#s-24 [lang=en]')).toContainText('the reason of God');
      await page.goto(greek);
      await page.locator('#s-1 sup a').first().click();
      await expect(page.locator('blockquote:visible')).toContainText('I p. 1 M.');
      await page.locator('a[href="' + work + '1st1K-grc1/#credits"]:visible').click();
      await expect(page.locator('#credits')).toContainText('Cohn');
    } finally { await context.close(); }
  });
}

