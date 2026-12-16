const { test, expect } = require('../../app/node_modules/@playwright/test');

for (const locale of ['en', 'pl']) {
  test('Patristic glosses stay with the original words in ' + locale, async ({ page }) => {
    await page.goto('/' + locale + '/Ojcowie/Ignatius/Ef/1/');
    const passage = page.locator('#v1 .father-text');
    const original = await passage.innerHTML();
    await page.locator('.layer-selector summary').click();
    const polish = page.locator('[data-layer="polish"]');
    await polish.check();
    await expect(passage.locator('.unit a').first()).toBeVisible();
    // A word link is already visible while the first SQLite import is pending.
    await expect(passage).not.toHaveAttribute('aria-busy','true',{timeout:45000});
    await expect(passage.locator('.unit .gloss[lang="pl"]').first()).toBeAttached();
    expect(await passage.evaluate(row => row.scrollWidth - row.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await polish.uncheck();
    await expect(passage.locator('.unit')).toHaveCount(0);
    expect(await passage.innerHTML()).toBe(original);
  });
}
