const { test, expect } = require('../../app/node_modules/@playwright/test');

for (const locale of ['en', 'pl']) {
  test('Patristic glosses use the same column as the passage in ' + locale, async ({ page }) => {
    await page.goto('/' + locale + '/Ojcowie/Ignatius/Ef/1/');
    await page.locator('.layer-selector summary').click();
    const polish = page.locator('[data-layer="polish"]');
    await polish.check();
    const annotations = page.locator('#v1 .aligned');
    await expect(annotations.locator('.unit').first()).toBeVisible();
    const dimensions = await annotations.evaluate(panel => {
      const passage = panel.parentNode.querySelector('.father-text').getBoundingClientRect();
      const glosses = panel.getBoundingClientRect();
      return { left: Math.abs(glosses.left - passage.left),
        width: Math.abs(glosses.width - passage.width),
        overflow: document.documentElement.scrollWidth - window.innerWidth };
    });
    expect(dimensions.left).toBeLessThan(2);
    expect(dimensions.width).toBeLessThan(2);
    expect(dimensions.overflow).toBeLessThanOrEqual(1);
    await polish.uncheck();
    await expect(annotations).toBeHidden();
  });
}
