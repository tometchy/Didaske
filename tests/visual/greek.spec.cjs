const { test, expect } = require('../../app/node_modules/@playwright/test');

const layers = ['polish', 'morphology', 'english', 'code', 'pronunciation'];

async function showLayers(page) {
  const selector = page.locator('.layer-selector summary');
  await selector.click();
  for (const layer of layers) await page.locator('[data-layer="' + layer + '"]').check();
  // Wait for the selected layers to replace their placeholders before counting glosses.
  await expect(page.locator('.aligned').first()).not.toHaveAttribute('aria-busy','true',{timeout:45000});
  await expect(page.locator('.unit').first().locator('.gloss')).toHaveCount(layers.length);
  await selector.click();
}

for (const locale of ['pl', 'en']) {
  test('Greek layers and credits on the comparison page in ' + locale, async ({ page }) => {
    await page.goto('/' + locale + '/Biblia/Werset/J/1/1/');
    const passage = page.locator('.comparison [lang="grc"]');
    const original = await passage.textContent();
    await showLayers(page);
    const credit = page.locator('main [data-body] > .pager + .credit');
    await expect(credit).toContainText('TNP');
    await expect(credit).toContainText('UBG');
    await expect(page.locator('.comparison .credit')).toHaveCount(0);
    expect(await passage.textContent()).toBe(original);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page).toHaveScreenshot(locale + '-greek-comparison.png', { fullPage: true });
    const trigger = passage.locator('a.token').nth(1);
    const target = await trigger.getAttribute('href');
    await trigger.press('Enter');
    await expect(page.locator('#dock [data-full]')).toHaveAttribute('href', target);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  });
}

test('Drag and copy only the original Matthew 1:1 across annotated words', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/pl/Biblia/TR/Mt/');
  await page.locator('a[href="/pl/Biblia/TR/Mt/1/"]').click();
  const verse = page.locator('#v1 .aligned');
  const original = await verse.textContent();
  await showLayers(page);
  await expect(verse.locator('.unit')).toHaveCount(8);
  await expect(verse.locator('.gloss.polish').first()).toHaveAttribute('data-value', 'Zwój');
  await expect(verse.locator('.gloss.morphology').nth(1)).toHaveAttribute('title', /narodzenia \/ naturalne/);
  await verse.scrollIntoViewIfNeeded();
  const first = await verse.locator('a').first().boundingBox();
  const last = await verse.locator('a').last().boundingBox();
  await page.mouse.move(first.x + 1, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(last.x + last.width - 1, last.y + last.height / 2, { steps: 30 });
  await page.mouse.up();
  expect(await page.evaluate(() => getSelection().toString())).toBe(original);
  await page.keyboard.press('ControlOrMeta+c');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(original);
  await expect(page.locator('#dock')).toHaveCount(0);
  await page.locator('#v1 .verse-compare').click();
  const dock = page.locator('#dock');
  await expect(dock.locator('.comparison .unit')).toHaveCount(8);
  await expect(dock.locator('.panel-content > .credit')).toContainText('UBG');
});
