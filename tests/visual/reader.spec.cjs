const { test, expect } = require('../../app/node_modules/@playwright/test');

const { browserReader } = require('../drivers/browser.cjs');
const { checkSourceNotes } = require('../dsl/reader.cjs');
const examples = require('../fixtures/tnp-notes.cjs');

for (const locale of ['pl','en']) {
  test(`Next chapter link aligns right at the start of a book in ${locale}`, async ({ page }) => {
    const book = '/' + locale + '/Biblia/TNP/J/';
    await page.goto(book + '1/');
    const pager = page.locator('.pager').first();
    const next = pager.locator('a');
    await expect(next).toHaveAttribute('href', book + '2/');
    const { pagerRight, nextRight } = await pager.evaluate(element => ({
      pagerRight: element.getBoundingClientRect().right,
      nextRight: element.querySelector('a').getBoundingClientRect().right
    }));
    expect(nextRight).toBeGreaterThan(pagerRight - 1);
  });

  test(`TNP note and dock in ${locale}`, async ({ page }) => {
    await page.goto('/' + locale + '/Biblia/TNP/J/3/');
    // Compare the normal mounted reader, not the static startup document.
    // Early detail replay uses nearest-edge scrolling; a regular click in
    // the mounted pane uses Playwright's centered scroll. The separate
    // delayed-preferences test below covers the early-startup behavior.
    const markers = page.locator('[data-pane="main"] #v16 sup a');
    await expect(markers).toHaveCount(2);
    expect(await markers.allTextContents()).toEqual(['*','**']);
    const target = await markers.nth(1).getAttribute('href');
    await markers.nth(1).click();
    const dock = page.locator('#dock');
    await expect(dock).toBeVisible();
    const link = dock.locator('a[href="' + target + '"]');
    await expect(link).toBeVisible();
    await expect.soft(page).toHaveScreenshot(locale + '-bottom.png');
    await dock.locator('[data-undock]').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // A short footnote has intrinsic height before the user explicitly resizes it.
    expect((await dialog.boundingBox()).height).toBeLessThan(page.viewportSize().height * .6);
    await expect.soft(page).toHaveScreenshot(locale + '-note.png');
    await dialog.locator('[data-edge-select]').selectOption('right');
    await expect(dock).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('main')).toBeVisible();
    await expect.soft(page).toHaveScreenshot(locale + '-dock.png');
  });

  test(`Return from a TNP footnote to the marked verse in ${locale}`, async ({page}) => {
    const chapter = '/' + locale + '/Biblia/TNP/J/3/';
    await page.goto(chapter);
    await page.locator('#v16 sup a').nth(1).click();
    const dock = page.locator('#dock');
    await dock.locator('[data-undock]').click();
    const dialog = page.getByRole('dialog');
    const back = dialog.locator('a[href="' + chapter + '#v16"]');
    await back.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(url => url.pathname === chapter && url.hash === '#v16');
    await expect(page.locator('#v16')).toBeInViewport();
    await page.goBack();
    await expect(dialog.locator('[data-full]')).toHaveAttribute('href', '/' + locale + '/Biblia/Werset/J/3/16/#note-2');
    await expect(page).toHaveURL(chapter);
    await expect(page.locator('#v16')).toBeInViewport();
  });

  test(`Public direct links and source markup without JavaScript in ${locale}`, async ({browser,baseURL})=>{
    const ctx = await browser.newContext({ javaScriptEnabled:false, baseURL });
    try {
      const page = await ctx.newPage();
      await page.goto('/' + locale + '/Biblia/TNP/J/1/');
      const verse = page.locator('#v38');
      await expect(verse.locator('strong').first()).toBeVisible();
      expect((await verse.locator('strong').allTextContents()).join('')).toEqual('Czego szukacie?');
      const reader = browserReader(page, baseURL, { staticPages: true });
      for (const { passage, notes } of examples) {
        await checkSourceNotes(reader, { ...passage, locale }, notes);
      }
      const comparison = '/' + locale + '/Biblia/Werset/J/1/1/';
      await page.goto(comparison + '#word-2');
      const detail = page.locator('#word-2:target');
      await expect(detail.getByRole('heading', {name:'ἀρχῇ'})).toBeVisible();
      await expect(detail).toContainText('G746');
      // When the smaller shared table is selected, all visible values and real
      // headers are present without JavaScript; only the addressed row is shown.
      if (await detail.evaluate(node=>node.tagName==="TR")) {
        await expect(page.locator('#word-table th').filter({hasText:locale==="pl"?"Strong":"Strong"}).first()).toBeVisible();
        await expect(page.locator('#word-1 h1')).toBeHidden();
        await expect(detail.locator('a[hreflang]')).toHaveAttribute('href','/'+(locale==="pl"?"en":"pl")+'/Biblia/Werset/J/1/1/#word-2');
        await expect(page.locator('#word-study [data-word-back] a')).toBeVisible();
        await page.goto(comparison+'#word-1');
        await expect(page.locator('#word-1 h1')).toBeVisible();
        await expect(page.locator('#word-2 h1')).toBeHidden();
      }
      await expect(page.locator('#app')).toBeHidden();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://didaske.com' + comparison);
    } finally { await ctx.close(); }
  });
}

test('Footnote activated before reading panes mount opens after startup', async ({page}) => {
  // Delay the actual asynchronous preference database open without waiting
  // an arbitrary amount of time or changing the visible static document.
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function(name, ...args) {
      const request = open.call(this,name,...args);
      if (name === 'didaske-local') Object.defineProperty(request,'onsuccess',{
        configurable:true, set(handler) {
          request.addEventListener('success', event => {
            window.__releaseReadingPreferences = () => handler.call(request,event);
          },{once:true});
        }
      });
      return request;
    };
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const chapter = '/en/Biblia/TNP/J/3/';
  await page.goto(chapter);
  await expect.poll(() => page.evaluate(() => typeof window.__releaseReadingPreferences)).toBe('function');
  await expect(page.locator('[data-pane="main"]')).toHaveCount(0);
  const markers = page.locator('#v16 sup a');
  await expect(markers).toHaveCount(2);
  // Only the most recent activation should survive startup.
  await markers.first().click();
  await markers.nth(1).click();
  await expect(page).toHaveURL(chapter);
  await expect(page.locator('#dock')).toHaveCount(0);
  await page.evaluate(() => window.__releaseReadingPreferences());
  const dock = page.locator('#dock');
  await expect(dock).toBeVisible();
  await expect(dock.locator('[data-full]')).toHaveAttribute('href','/en/Biblia/Werset/J/3/16/#note-2');
  await expect(page).toHaveURL(chapter);
  expect(errors).toEqual([]);
});

test('Keyboard activation, edge changes, passage navigation and independent tabs', async ({page,context})=>{
  await page.goto('/en/Biblia/TNP/J/3/');
  const tab = await context.newPage();
  await tab.goto('/pl/Biblia/TNP/J/1/');
  const trigger = page.locator('#v16 sup a').first();
  await trigger.focus();
  await trigger.press('Enter');
  const dialog = page.getByRole('dialog');
  const dock = page.locator('#dock');
  await expect(dock.getByRole('link',{name:'Open full page'})).toBeVisible();
  await dock.locator('[data-undock]').click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.locator('[data-edge-select]').selectOption('right');
  await expect(dock).toBeVisible();
  await expect(tab.locator('#dock')).toHaveCount(0);
  for (const edge of ['left','top','bottom','right']) {
    await dock.locator('[data-edge-select]').selectOption(edge);
    await expect(page.locator('.pane-view')).toHaveAttribute('data-edge',edge);
  }
  await page.locator('main a[href="/en/Biblia/TNP/J/4/"]').last().click();
  await expect(page).toHaveURL(/\/J\/4\/$/);
  await expect(dock.locator('[data-full]')).toHaveAttribute('href','/en/Biblia/Werset/J/3/16/#note-1');
  await dock.locator('[data-undock]').click();
  await expect(dialog).toBeVisible();
  await expect(page.locator('#dock')).toHaveCount(0);
  await dialog.locator('[data-full]').click();
  await expect(page).toHaveURL(/#note-1$/);
  await expect(tab).toHaveURL(/\/pl\/Biblia\/TNP\/J\/1\/$/);
});


for (const locale of ['pl','en']) {
  test(`Reading tabs meet the bottom edge of the toolbar in ${locale}`, async ({ page }) => {
    await page.goto('/' + locale + '/Biblia/TNP/J/3/');
    const pane = page.locator('[data-pane=main]');
    const toolbar = page.locator('.reading-pane-tools');
    const tabs = toolbar.locator('[role=tab]');
    const close = toolbar.locator('[data-close-tab]');

    async function checkAlignment(count, activeIndex) {
      await expect(tabs).toHaveCount(count);
      const active = tabs.nth(activeIndex);
      await expect(active).toHaveAttribute('aria-selected', 'true');
      await expect(active).toBeVisible();
      if (count === 2) await expect(close).toBeVisible();
      await expect.poll(() => toolbar.evaluate(bar => {
        const bottom = bar.getBoundingClientRect().bottom - parseFloat(getComputedStyle(bar).borderBottomWidth);
        const differences = Array.from(bar.querySelectorAll('[role=tab]'), tab =>
          Math.abs(bottom - tab.getBoundingClientRect().bottom)
        );
        return Math.max(...differences);
      })).toBeLessThanOrEqual(1);
    }

    await checkAlignment(1, 0);
    await toolbar.locator('[data-new-tab]').click();
    await checkAlignment(2, 1);
    await toolbar.locator('[data-tab="0"]').click();
    await checkAlignment(2, 0);
    await close.click();
    await checkAlignment(1, 0);

    const body = pane.locator('.reading-pane-body:visible');
    await body.evaluate(element => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(body.locator('.pager a').last()).toBeInViewport();
    await checkAlignment(1, 0);
  });
}
