const { test, expect } = require('../../app/node_modules/@playwright/test');

for (const locale of ['en', 'pl']) {
  const root = '/' + locale;
  const preferred = locale === 'pl' ? 'UBG' : 'KJV';
  test('Bible opens its chapters with a translation picker in ' + locale, async ({ page }) => {
    await page.goto(root + '/');
    await page.locator('header a[href="' + root + '/Biblia/"]').click();
    const chapter = root + '/Biblia/' + preferred + '/J/3/';
    await expect(page.locator('main a[href="' + chapter + '"]')).toBeVisible();
    await expect(page.locator('.edition-switcher summary')).toContainText(preferred);
    await expect(page).toHaveScreenshot(locale + '-bible-contents.png');
    await page.locator('main a[href="' + chapter + '"]').click();
    await expect(page.locator('#v16')).toBeVisible();
    await page.locator('.edition-switcher summary').click();
    const translated = root + '/Biblia/TNP/J/3/';
    await page.locator('.edition-switcher a[href="' + translated + '"]').click();
    await expect(page.locator('#v16 a[data-detail][href*="notes"]')).toHaveCount(2);
    await page.goBack();
    await expect(page).toHaveURL(chapter);
  });

  test('Ignatius keeps the chapter and its original links in ' + locale, async ({ browser, baseURL }) => {
    const context = await browser.newContext({javaScriptEnabled:false, baseURL});
    try {
      const page = await context.newPage();
      const work = root + '/Ojcowie/Ignatius/Ef/';
      const english = root + '/Teksty/ignatius/Ef/perseus-eng1/';
      await page.goto(root + '/Teksty/ignatius/');
      await page.locator('main a[href="' + work + '"]').click();
      await expect(page.locator('main a[href="' + work + '1/"]')).toBeVisible();
      await page.locator('.edition-switcher summary').click();
      await expect(page).toHaveScreenshot(locale + '-ignatius-editions.png');
      await page.locator('main a[href="' + work + '1/"]').click();
      await expect(page.locator('#v1 .father-text')).toHaveAttribute('lang', 'grc');
      await page.locator('.edition-switcher summary').click();
      await page.locator('.edition-switcher a[href="' + english + '1/"]').click();
      await expect(page.locator('#s-1 [lang=en]')).toContainText('I became acquainted through God');
      await page.locator('#s-1 sup a').first().click();
      await expect(page.locator('blockquote')).toContainText('The fame of the Ephesians');
      await page.goto(english + '0/#s-1');
      await expect(page.locator('#s-1 [lang=en]')).toContainText('Theophorus');
      await page.locator('.edition-switcher summary').click();
      await page.locator('.edition-switcher a[href="' + work + '0/"]').click();
      await expect(page.locator('#v1 .father-text')).toContainText('Θεοφόρος');
    } finally { await context.close(); }
  });
}
