const {test, expect} = require('../../app/node_modules/@playwright/test');

test('Static reader is usable while a single cold snapshot warms in the background', async ({page,context}) => {
  let downloads = 0, release;
  const gate = new Promise(resolve => { release = resolve; });
  await context.route('**/data/content.sqlite3.gz', async route => {
    downloads++;
    await gate;
    await route.continue();
  });
  try {
    await page.goto('/en/');
    await page.locator('[data-open-search]').click();
    const field = page.locator('dialog input[name=q]');
    const button = page.locator('dialog .search-submit');
    await expect(page.locator('[data-pane=main] h1')).toBeVisible();
    await expect(field).toBeVisible();
    await expect(button).toBeEnabled();
    await expect(page.locator('.search-activity')).toHaveCount(0);
    // No query has been submitted; installation starts independently.
    await expect.poll(() => downloads, {timeout:15000}).toBe(1);
    await expect(page.locator('[data-pane=main] h1')).toBeVisible();
    await expect(button).toBeEnabled();
    await field.fill('translation:TNP mił');
    await button.click();
    await expect(button).toBeDisabled();
    await expect(page.locator("dialog .all-search-results")).toBeDisabled();
    await expect(button.locator('.search-button-spinner')).toBeVisible();
    await field.press('Enter');
    release();
    await expect(page.locator('main .hits li').first()).toBeVisible({timeout:45000});
    await expect(page.locator('dialog form.search')).toHaveCount(0);
    await expect(page.locator('main form.search')).toHaveCount(1);
    await page.locator('[data-open-search]').click();
    await expect(button).toBeEnabled();
    await field.fill('łaska');
    await field.press('Enter');
    await expect.poll(() => new URL(page.url()).searchParams.get('q')).toContain('łaska');
    await expect(page.locator('.search-activity')).toHaveCount(0,{timeout:45000});
    await expect(page.locator('main .hits li').first()).toBeVisible();
    expect(downloads).toBe(1);
  } finally { release(); }
});

test('Data Saver does not initiate a speculative snapshot download', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:true}});
    window.__dbRequests = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message,...rest) {
      window.__dbRequests.push(message.name);
      return post.call(this,message,...rest);
    };
  });
  await page.goto('/en/');
    await page.locator('[data-open-search]').click();
  await expect(page.locator('dialog input[name=q]')).toBeVisible();
  // Allow the delayed warmup opportunity to pass; a real search still works.
  await page.waitForTimeout(5500);
  expect(await page.evaluate(() => window.__dbRequests)).toEqual([]);
  const field = page.locator('dialog input[name=q]');
  await field.fill('translation:TNP mił');
  await field.press('Enter');
  await expect(page.locator('main .hits li').first()).toBeVisible({timeout:45000});
});
