const { test, expect } = require('../../app/node_modules/@playwright/test');

for (const locale of ['en', 'pl']) {
  const root = '/' + locale;
  const preferred = locale === 'pl' ? 'UBG' : 'KJV';
  test('Bible groups books by testament and remembers its translation in ' + locale, async ({ page }) => {
    await page.goto(root + '/');
    const book = root + '/Biblia/' + preferred + '/J/';
    const chapter = book + '3/';
    const testaments = page.locator('.testament');
    await expect(testaments.locator('h2')).toHaveText(locale === 'pl'
      ? ['Stary Testament', 'Nowy Testament'] : ['Old Testament', 'New Testament']);
    await expect(testaments.nth(0).locator('a[href$="/Rdz/"]')).toBeVisible();
    await expect(testaments.nth(1).locator('a[href="' + book + '"]')).toBeVisible();
    await expect(page.locator('main a[href="' + chapter + '"]')).toHaveCount(0);
    await expect(page.locator('.edition-switcher summary')).toContainText(preferred);
    await expect.soft(page).toHaveScreenshot(locale + '-bible-contents.png', {fullPage:true, stylePath:require("node:path").join(__dirname,"full-workspace.css")});
    await page.locator('main a[href="' + book + '"]').click();
    await expect(page.locator('main a[href="' + chapter + '"]')).toBeVisible();
    await page.locator('main a[href="' + chapter + '"]').click();
    await expect(page.locator('#v16')).toBeVisible();
    await page.locator('.edition-switcher summary').click();
    const translated = root + '/Biblia/TNP/J/3/';
    await page.locator('.edition-switcher a[href="' + translated + '"]').click();
    await expect(page.locator('#v16 sup a[data-detail][href*="#note-"]')).toHaveCount(2);
    await page.goBack();
    await expect(page).toHaveURL(chapter);
    await expect(page.locator('.edition-switcher summary')).toContainText(preferred);
    await page.locator('header a[href="' + root + '/Biblia/"]').click();
    await expect(page.locator('.testament a[href="' + root + '/Biblia/TNP/J/"]')).toBeVisible();
    const other = (locale === 'pl' ? '/en' : '/pl') + '/Biblia/';
    await page.goto(other);
    await expect(page.locator('.testament a[href$="/Biblia/TNP/J/"]')).toBeVisible();
    await page.locator('.edition-switcher summary').click();
    await page.locator('.edition-switcher a[href="' + other + 'TR/"]').click();
    await expect(page.locator('.testament a[href="' + other + 'TR/J/"]')).toBeVisible();
    await page.goto(root + '/Biblia/');
    await expect(page.locator('.testament a[href="' + root + '/Biblia/TR/J/"]')).toBeVisible();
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
      await expect.soft(page).toHaveScreenshot(locale + '-ignatius-editions.png');
      await page.locator('main a[href="' + work + '1/"]').click();
      await expect(page.locator('#v1 .father-text')).toHaveAttribute('lang', 'grc');
      await page.locator('.edition-switcher summary').click();
      await page.locator('.edition-switcher a[href="' + english + '1/"]').click();
      await expect(page.locator('#s-1 [lang=en]')).toContainText('I became acquainted through God');
      await page.locator('#s-1 sup a').first().click();
      await expect(page.locator(':target blockquote:visible')).toContainText('The fame of the Ephesians');
      await page.goto(english + '0/#s-1');
      await expect(page.locator('#s-1 [lang=en]')).toContainText('Theophorus');
      await page.locator('.edition-switcher summary').click();
      await page.locator('.edition-switcher a[href="' + work + '0/"]').click();
      await expect(page.locator('#v1 .father-text')).toContainText('Θεοφόρος');
      const polish = root + '/Teksty/ignatius/Ef/lisiecki-1924-pl/';
      await page.locator('.edition-switcher summary').click();
      await page.locator('.edition-switcher a[href="' + polish + '0/"]').click();
      await expect(page.locator('#s-1 [lang=pl]')).toContainText('Ignacy, zwany również Teoforem');
      await expect(page.locator('#credits')).toContainText('Arkadiusz Lisiecki');
      await expect(page.locator('#credits')).toContainText(locale === 'pl' ? 'możliwe błędy transkrypcji' : 'possible transcription errors');
      await expect(page.locator('#credits a[href="https://creativecommons.org/publicdomain/mark/1.0/"]')).toHaveText(locale === 'pl' ? 'Domena publiczna' : 'Public domain');
      await page.locator('.edition-switcher summary').click();
      await page.locator('.edition-switcher a[href="' + english + '0/"]').click();
      await expect(page.locator('#s-1 [lang=en]')).toContainText('Theophorus');
    } finally { await context.close(); }
  });
}

test('Literature remembers each work independently across visits and languages', async ({page}) => {
  const author = '/pl/Teksty/ignatius/';
  const greek = '/pl/Ojcowie/Ignatius/Ef/';
  const english = author + 'Ef/perseus-eng1/';
  const magnesians = '/pl/Ojcowie/Ignatius/Mag/';
  const philo = '/pl/Teksty/philo/tlg001/';
  const selectEdition = async href => {
    await page.locator('.edition-switcher summary').click();
    await page.locator('.edition-switcher a[href="' + href + '"]').click();
  };

  await page.goto(greek + '1/');
  await selectEdition(english + '1/');
  await expect(page.locator('#s-1 [lang=en]')).toBeVisible();
  await page.goto(author);
  await page.locator('main a[href="' + greek + '"]').click();
  await expect(page.locator('main a[href="' + english + '1/"]')).toBeVisible();
  await expect(page).toHaveURL(english);

  await page.goto(magnesians);
  await expect(page.locator('main a[href="' + magnesians + '1/"]')).toBeVisible();
  await page.goto(philo);
  await selectEdition(philo + '1st1K-eng1/');
  await expect(page.locator('main a[href="' + philo + '1st1K-eng1/1-25/"]')).toBeVisible();
  await page.goto(philo.replace('/pl/', '/en/'));
  await expect(page.locator('main a[href="/en/Teksty/philo/tlg001/1st1K-eng1/1-25/"]')).toBeVisible();

  await page.goto(greek + '1/');
  await expect(page.locator('#v1 [lang=grc]')).toBeVisible();
  await page.goto(greek);
  await expect(page.locator('main a[href="' + english + '1/"]')).toBeVisible();
  await selectEdition(greek);
  await expect(page.locator('main a[href="' + greek + '1/"]')).toBeVisible();
  await page.reload();
  await expect(page.locator('main a[href="' + greek + '1/"]')).toBeVisible();
});

