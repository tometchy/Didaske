const {test,expect} = require('../../app/node_modules/@playwright/test');

test('Three independent search tabs query the verified SQLite snapshot', async ({context,baseURL}) => {
  const pages = await Promise.all(Array.from({length:3}, () => context.newPage()));
  const missingTerm = 'qqdidaskeqq';
  const phrases = ['grace', missingTerm, 'Jezus'];
  for (const page of pages) await page.goto(baseURL+'/en/Search/');
  await Promise.all(pages.map(async (page,i) => {
    const term = phrases[i];
    await page.locator('[data-open-search]').click();
    await page.locator('dialog input[name=q]').fill(term);
    await page.locator('dialog input[name=q]').press('Enter');
    await expect(page).toHaveURL(new RegExp('q=' + term), {timeout:55000});
    if (term === missingTerm) {
      await expect(page.locator('main').getByRole('status')).toHaveText(['No passages found. · Total results: 0']);
      await expect(page.locator('#main-content .hits')).toHaveCount(0);
    } else {
      const matches = page.locator('#main-content .hits li').filter({ hasText: term });
      await expect(matches.first().getByRole('link')).toBeVisible();
    }
    await expect(page.locator('#reading-error')).toHaveCount(0);
  }));
});
