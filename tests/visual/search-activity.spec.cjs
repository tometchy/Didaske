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
    await page.locator('[data-open-search]').click();
    const form = page.locator('dialog form.search');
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
    await expect(form).toHaveCount(0);
    await expect(page.locator('[data-open-search]')).toBeVisible();
    await expect(page.locator('main form.search')).toHaveCount(0);
    await expect(page.locator('.search-count')).toBeVisible();
    // Count result rows and their one primary passage link, not the
    // newly available comparison, word and footnote links within each row.
    const rows = page.locator('main .hits > li');
    const results = rows.locator(':scope > a');
    await expect(rows).toHaveCount(50);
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
    await expect(rows).toHaveCount(50);
    await expect(results).toHaveCount(50);
    const second = await results.evaluateAll(links => links.map(a=>a.href));
    expect(new Set([...first,...second]).size).toBe(100);
    await page.goBack();
    await expect(activity).toHaveCount(0,{timeout:60000});
    await page.locator('[data-open-search]').click();
    await expect(field).toHaveValue('mił');
    await expect(form.locator('[data-filter=translation]')).toHaveAttribute('data-value','TNP');
    await page.keyboard.press("Escape");
    await expect.poll(() => results.evaluateAll(links => links.map(a=>a.href))).toEqual(first);
  });
}
test('Header search releases controls after error and ignores stale completion', async ({page}) => {
  await installGate(page);
  await page.goto('/en/Biblia/TNP/J/3/');
  await page.locator('[data-open-search]').click();
  const header = page.locator('dialog form.search');
  const field = header.locator('input[name=q]');
  await field.fill('translation:TNP mił');
  await header.locator('button[type=submit]').click();
  await expect(page.locator('.search-activity')).toBeVisible();
  await expect(header.locator('button[type=submit]')).toBeDisabled();
  await expect.poll(() => page.evaluate(() => window.__searchGate.requests)).toBe(1);
  await page.evaluate(() => window.__searchGate.release(true));
  await expect(page.locator('.search-activity')).toHaveCount(0);
  await expect(page.locator('main')).toContainText('This search scope is currently unavailable.');
  await expect(page.locator('dialog form.search')).toHaveCount(0);
  await page.locator('[data-open-search]').click();
  await page.evaluate(() => {window.__searchGate.enabled=true;});
  await page.locator('dialog input[name=q]').fill('translation:TNP mił');
  await page.locator('dialog input[name=q]').press('Enter');
  await expect(page.locator('.search-activity')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__searchGate.requests)).toBe(2);
  await page.keyboard.press('Escape');
  await page.locator('header a[href$="/Knowledge/"]').click();
  await expect(page).toHaveURL('/en/Knowledge/');
  await page.evaluate(() => window.__searchGate.release());
  await expect(page.locator('.search-activity')).toHaveCount(0);
  await expect(page.locator('main input[name=q]')).toHaveCount(0);
  await expect(page.locator('dialog input[name=q]')).toHaveCount(0);
});

test('Cold direct search URL reports busy state before results', async ({page}) => {
  await installGate(page);
  await page.goto('/en/Search/?' + new URLSearchParams({q:'translation:TNP mił'}));
  await expect(page.locator('.search-activity')).toBeVisible();
  await expect(page.locator('form.search')).toHaveCount(0);
  await page.evaluate(() => window.__searchGate.release());
  await expect(page.locator('main .hits li').first()).toBeVisible({timeout:45000});
  await expect(page.locator('.search-activity')).toHaveCount(0);
});
test('Static search route has an accessible search entry and no duplicate field', async ({browser,baseURL}) => {
  const context=await browser.newContext({javaScriptEnabled:false});
  try {
    const page=await context.newPage();
    await page.goto(baseURL+'/pl/Search/');
    await expect(page.locator('[data-open-search]')).toBeVisible();
    await expect(page.locator('form.search')).toHaveCount(0);
    await expect.poll(()=>page.locator('main noscript').evaluate(node=>node.textContent)).toContain('Wyszukiwanie wymaga JavaScript');
  } finally {await context.close();}
});

for (const locale of ['pl','en']) {
  test('Search stays on one row during idle and active filtering at all widths ('+locale+')', async ({page}) => {
    await page.goto('/'+locale+'/Biblia/TNP/J/3/');
    await page.locator('[data-open-search]').click();
    const form = page.locator('dialog form.search');
    const header = page.locator('#reader > header');
    const row = form.locator('.search-input-row');
    const field = form.locator('input[name=q]');
    const button = form.locator('button[type=submit]');
    const hidden = form.locator('.search-filter-overflow');
    const popup = form.locator('.search-popover');
    await expect(form.locator('.search-filter-chip')).toHaveCount(4);

    const assertAligned = async () => {
      const rowBox = await row.boundingBox();
      const inputBox = await field.boundingBox();
      const buttonBox = await button.boundingBox();
      // In addition to no wrapping, reserve actual space for the whole
      // localized placeholder, including padding and search decorations.
      const {available,required} = await field.evaluate(input => {
        const css = getComputedStyle(input);
        const canvas = document.createElement('canvas').getContext('2d');
        canvas.font = css.font;
        return {
          available: input.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight),
          required: canvas.measureText(input.placeholder).width + 8
        };
      });
      expect(available).toBeGreaterThanOrEqual(required);
      expect(buttonBox.x).toBeGreaterThan(inputBox.x);
      expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width);
      for (const box of [buttonBox, ...await form.locator('.search-input-row > .search-filter-chips > button:visible').evaluateAll(nodes => nodes.map(node => {
        const {x,y,width,height} = node.getBoundingClientRect(); return {x,y,width,height};
      }))]) {
        expect(Math.abs((inputBox.y + inputBox.height/2) - (box.y + box.height/2))).toBeLessThan(3);
      }
    };
    for (const width of [280,320,390,600,800,1280,1920]) {
      await page.setViewportSize({width,height:844});
      await page.locator('.all-search-results').focus();
      await expect(popup).toBeHidden();
      await expect.poll(async () => {
        const visible = await form.locator('.search-filter-chip:visible').count();
        return visible + (await hidden.isVisible() ? Number((await hidden.innerText()).match(/\d+/)?.[0]) : 0);
      }).toBe(4);
      if (width <= 320) {
        await expect(hidden).toBeVisible();
        await expect(hidden).toContainText(/… \+\d/);
      }
      const idleHeight=(await row.boundingBox()).height;
      const headerHeight=(await header.boundingBox()).height;
      await assertAligned();
      if (await hidden.isVisible()) await hidden.click();
      else await field.click();
      await expect(field).toBeFocused();
      await expect(popup).toBeVisible();
      await expect(hidden).toBeHidden();
      await expect(popup.locator('.search-filter-chip:visible')).toHaveCount(4);
      expect((await row.boundingBox()).height).toBeGreaterThan(idleHeight);
      expect((await header.boundingBox()).height).toBeCloseTo(headerHeight,0);
      await assertAligned();
      await page.locator('.all-search-results').focus();
      await expect(popup).toBeHidden();
      await field.click(); // Reopen even when Escape left focus on the input.
      await expect(popup).toBeVisible();
      await field.evaluate(node=>node.blur());
      await expect(popup).toBeHidden();
      expect((await row.boundingBox()).height).toBeCloseTo(idleHeight,0);
      expect((await header.boundingBox()).height).toBeCloseTo(headerHeight,0);
    }
  });
}
