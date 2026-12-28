const {test,expect}=require('../../app/node_modules/@playwright/test');
for(const lang of ['pl','en']) {
  test('Compact navigation and isolated history at phone, tablet and desktop widths '+lang,async ({page})=>{
    const route='/'+lang+'/Biblia/TR/J/';
    await page.goto(route+'1/');
    await expect(page.locator('[data-pane=main] .content-navigation')).toBeVisible();
    const nav=page.locator('.compact-nav');
    for(const width of [320,360,390,768,1280]){
      await page.setViewportSize({width,height:844});
      await expect(nav).toBeVisible();
      const bounds=await nav.locator(':scope > a').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return [r.top,r.right];}));
      expect(Math.max(...bounds.map(r=>r[0]))-Math.min(...bounds.map(r=>r[0]))).toBeLessThan(3);
      expect(Math.max(...bounds.map(r=>r[1]))).toBeLessThanOrEqual(width);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await expect(page.locator('[data-history="-1"]')).toBeDisabled();
    await page.locator('[data-content-next]').click();
    await expect(page).toHaveURL(route+'2/');
    await page.locator('[data-history="-1"]').click();
    await expect(page).toHaveURL(route+'1/');
    await page.locator('[data-history="1"]').click();
    await expect(page).toHaveURL(route+'2/');
    await page.locator('header a[href$="/Knowledge/"]').click();
    await expect(page.locator('main a[href$="/Teksty/"]')).toBeVisible();
    await expect(page.locator('main a[href$="/Dictionary/"]')).toBeVisible();
    await expect(page.locator('main a[href$="/Tag/"]')).toBeVisible();
    await page.locator('main a[href$="/Dictionary/"]').click();
    await expect(page.locator('header a[href$="/Knowledge/"]')).toHaveAttribute('aria-current','page');
    await page.locator('[data-history="-1"]').click();
    await expect(page).toHaveURL('/'+lang+'/Knowledge/');
    await page.locator('[data-open-settings]').click();
    await expect(page.locator('dialog a[data-language]')).toBeVisible();
    await expect(page.locator('dialog a[href$="/Help/"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-open-settings]')).toBeFocused();
  });
}
test('Live preview uses current query and leads to full results or direct content',async ({page})=>{
  await page.goto('/en/Knowledge/');
  await page.locator('[data-open-search]').click();
  const field=page.locator('dialog input[name=q]');
  await expect(field).toBeFocused();
  await field.fill('zzzzzzzzzz');
  await field.fill('agape');
  await expect(page.locator('.search-preview .hits li').first()).toBeVisible({timeout:45000});
  await expect(page.locator('.search-preview .hits a[href*="/Dictionary/"]').first()).toBeAttached();
  await expect(page.locator('.search-preview .hits a[href*="/Biblia/"]').first()).toBeAttached();
  await page.locator('.all-search-results').click();
  await expect(page.locator('main .hits li').first()).toBeVisible({timeout:45000});
  await expect(page).toHaveURL(/q=agape/);
  await expect(page.locator('.search-dialog')).toHaveCount(0);
  await page.locator('[data-open-search]').click();
  await expect(field).toHaveValue('agape');
  await expect(page.locator('.search-preview .hits li').first()).toBeVisible({timeout:45000});
  const first=page.locator('.search-preview .hits a').first();
  const href=await first.getAttribute('href');
  await first.click();
  await expect(page).toHaveURL(new URL(href,page.url()).href);
  await expect(page.locator('.search-dialog')).toHaveCount(0);
});
