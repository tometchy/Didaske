const {test, expect} = require('../../app/node_modules/@playwright/test');

// Gate the actual worker request instead of adding delays to production.
async function installGate(page) {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage;
    const pending = [];
    const gate = window.__searchGate = {
      enabled: true, requests: 0,
      release(fail = false) {
        this.enabled = false;
        for (const {worker, message, rest} of pending.splice(0)) {
          if (fail) worker.dispatchEvent(new MessageEvent("message", {
            data:{id:message.id,error:"TEST_DATA_UNAVAILABLE"}
          }));
          else post.call(worker,message,...rest);
        }
      }
    };
    Worker.prototype.postMessage = function(message,...rest) {
      if (typeof message?.name === "string" && /SearchCount$|^searchCount$/.test(message.name)) {
        gate.requests++;
        if (gate.enabled) { pending.push({worker:this,message,rest}); return; }
      }
      return post.call(this,message,...rest);
    };
  });
}
for (const locale of ['pl','en']) {
  test('Search activity, pagination and navigation in ' + locale, async ({page}, testInfo) => {
    await installGate(page);
    await page.goto('/' + locale + '/Search/');
    const form = page.locator('header form.search');
    const field = form.locator('input[name=q]');
    const button = form.locator('button:not([type]),button[type=submit]');
    const activity = page.locator('.search-activity');
    await expect(form.locator('.search-filter-chips')).toHaveCount(1);
    await expect(form.locator('select[name=scope]')).toHaveCount(0);
    await expect(page.locator('form.search')).toHaveCount(1);
    await expect(button).toBeVisible();
    await field.fill('translation:TNP mił');
    await field.press('Enter');
    await expect(activity).toHaveText(locale === 'pl' ? 'Wyszukiwanie…' : 'Searching…');
    await expect(button).toBeDisabled();
    await expect(button.locator('.search-button-spinner')).toBeVisible();
    await expect(form).toHaveAttribute('aria-busy','true');
    await expect.poll(() => page.evaluate(() => window.__searchGate.requests)).toBe(1);
    await field.press('Enter');
    await form.dispatchEvent('submit',{bubbles:true,cancelable:true});
    await expect.poll(() => page.evaluate(() => window.__searchGate.requests)).toBe(1);
    await page.screenshot({path:testInfo.outputPath(locale+'-search-loading.png'),animations:'disabled'});
    await page.evaluate(() => window.__searchGate.release());
    await expect(activity).toHaveCount(0,{timeout:60000});
    await expect(button).toBeEnabled();
    await expect(button.locator('.search-button-spinner')).toHaveCount(0);
    await expect(page.locator('main form.search')).toHaveCount(0);
    await expect(page.locator('.search-count')).toBeVisible();
    const results = page.locator('.hits li a');
    await expect(results).toHaveCount(50);
    const first = await results.evaluateAll(links => links.map(a=>a.href));
    await page.screenshot({path:testInfo.outputPath(locale+'-search-results.png'),animations:'disabled'});
    await page.evaluate(() => {window.__searchGate.enabled=true;});
    const next = page.locator('[data-search-page]').last();
    await next.click();
    await expect(activity).toBeVisible();
    await expect(next).toHaveAttribute('aria-disabled','true');
    await next.dispatchEvent('click',{button:0,bubbles:true,cancelable:true});
    await expect.poll(() => page.evaluate(() => window.__searchGate.requests)).toBe(2);
    await page.evaluate(() => window.__searchGate.release());
    await expect(page).toHaveURL(/[?&]page=2(?:&|$)/);
    await expect(activity).toHaveCount(0);
    await expect(results).toHaveCount(50);
    const second = await results.evaluateAll(links => links.map(a=>a.href));
    expect(new Set([...first,...second]).size).toBe(100);
    await page.goBack();
    await expect(activity).toHaveCount(0,{timeout:60000});
    await expect(field).toHaveValue('mił');
    await expect(form.locator('[data-filter=translation]')).toHaveAttribute('data-value','TNP');
    await expect.poll(() => results.evaluateAll(links => links.map(a=>a.href))).toEqual(first);
  });
}
test('Header search releases controls after error and ignores stale completion', async ({page}) => {
  await installGate(page);
  await page.goto('/en/Biblia/TNP/J/3/');
  const header = page.locator('header form.search');
  const field = header.locator('input[name=q]');
  await field.fill('translation:TNP mił');
  await header.locator('button[type=submit]').click();
  await expect(page.locator('.search-activity')).toBeVisible();
  await expect(header.locator('button[type=submit]')).toBeDisabled();
  await expect.poll(() => page.evaluate(() => window.__searchGate.requests)).toBe(1);
  await page.evaluate(() => window.__searchGate.release(true));
  await expect(page.locator('.search-activity')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('This search scope is currently unavailable.');
  await expect(page.locator('header form.search button[type=submit]')).toBeEnabled();
  await page.evaluate(() => {window.__searchGate.enabled=true;});
  await page.locator('header input[name=q]').fill('translation:TNP mił');
  await page.locator('header input[name=q]').press('Enter');
  await expect(page.locator('.search-activity')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__searchGate.requests)).toBe(2);
  await page.locator('main .crumbs a').first().click();
  await expect(page).not.toHaveURL(/\/Search\//);
  await page.evaluate(() => window.__searchGate.release());
  await expect(page.locator('.search-activity')).toHaveCount(0);
  await expect(page.locator('main input[name=q]')).toHaveCount(0);
  await expect(page.locator('header input[name=q]')).toHaveCount(1);
});

test('Cold direct search URL exposes one busy header form before results', async ({page}) => {
  await installGate(page);
  await page.goto('/en/Search/?' + new URLSearchParams({q:'translation:TNP mił'}));
  const form = page.locator('header form.search');
  await expect(form).toHaveAttribute('aria-busy','true');
  await expect(form.locator('button[type=submit]')).toBeDisabled();
  await expect(form.locator('.search-button-spinner')).toBeVisible();
  await expect(page.locator('form.search')).toHaveCount(1);
  await page.evaluate(() => window.__searchGate.release());
  await expect(page.locator('.hits li').first()).toBeVisible({timeout:45000});
  await expect(form.locator('button[type=submit]')).toBeEnabled();
});

test('Static search document has exactly one header search without JavaScript', async ({browser,baseURL}) => {
  const context = await browser.newContext({javaScriptEnabled:false});
  try {
    const page = await context.newPage();
    await page.goto(baseURL+'/pl/Search/');
    await expect(page.locator('form.search')).toHaveCount(1);
    await expect(page.locator('header form.search button[type=submit]')).toBeVisible();
    // Playwright's text matcher intentionally ignores <noscript> text.
    await expect.poll(() => page.locator('main noscript').evaluate(node => node.textContent)).toContain('Wyszukiwanie wymaga JavaScript');
  } finally { await context.close(); }
});

test('The search input and submit button stay on the same row with contextual chips', async ({page}) => {
  await page.goto('/pl/Biblia/TNP/J/3/');
  const form = page.locator('header form.search');
  const field = form.locator('input[name=q]');
  const button = form.locator('button[type=submit]');
  await expect(form.locator('.search-filter-chip')).toHaveCount(4);
  for (const width of [320,390,800,1280]) {
    await page.setViewportSize({width,height:844});
    const inputBox = await field.boundingBox();
    const buttonBox = await button.boundingBox();
    expect(inputBox.width).toBeGreaterThan(20);
    expect(buttonBox.x).toBeGreaterThan(inputBox.x);
    expect(Math.abs((inputBox.y + inputBox.height/2) - (buttonBox.y + buttonBox.height/2))).toBeLessThan(3);
  }
});


test('Idle filters use one row and disclose all chips when focused', async ({page}) => {
  await page.goto('/pl/Biblia/TNP/J/3/');
  const form = page.locator('header form.search');
  const row = form.locator('.search-input-row');
  const field = form.locator('input[name=q]');
  const hidden = form.locator('.search-filter-overflow');
  await page.setViewportSize({width:320,height:844});
  await expect(hidden).toBeVisible();
  await expect(hidden).toContainText(/… \+\d/);
  const idleHeight=(await row.boundingBox()).height;
  await hidden.click();
  await expect(field).toBeFocused();
  await expect(hidden).toBeHidden();
  await expect(form.locator('.search-filter-chip:visible')).toHaveCount(4);
  expect((await row.boundingBox()).height).toBeGreaterThan(idleHeight);
  await field.evaluate(node=>node.blur());
  await expect(hidden).toBeVisible();
  await expect.poll(async ()=>(await row.boundingBox()).height).toBeCloseTo(idleHeight,0);
});
