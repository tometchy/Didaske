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
    await expect(page.locator('main form.search')).toHaveCount(1);
    await expect(form).toHaveCount(1);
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
    const inline=page.locator('main form.search');
    await expect(inline.locator('input[name=q]')).toHaveValue('mił');
    await expect(inline.locator('.search-input-row [data-filter=translation]')).toHaveAttribute('data-value','TNP');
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
    await expect(inline.locator('input[name=q]')).toHaveValue('mił');
    await expect(inline.locator('.search-input-row [data-filter=translation]')).toHaveAttribute('data-value','TNP');
    await page.locator('[data-open-search]').click();
    await expect(field).toHaveValue('mił');
    await expect(form.locator('[data-filter=translation]')).toHaveAttribute('data-value','TNP');
    await page.keyboard.press('Escape');

    await page.goBack();
    await expect(activity).toHaveCount(0,{timeout:60000});
    await page.locator('[data-open-search]').click();
    await expect(field).toHaveValue('mił');
    await expect(form.locator('[data-filter=translation]')).toHaveAttribute('data-value','TNP');
    await page.keyboard.press("Escape");
    await expect.poll(() => results.evaluateAll(links => links.map(a=>a.href))).toEqual(first);
    await page.evaluate(() => {window.__searchGate.enabled=false;});
    await page.locator('[data-search-page]').last().click();
    await expect(page).toHaveURL(/[?&]page=2(?:&|$)/);
    await inline.locator('.search-suggestions button').filter({hasText:'concordance:only'}).click();
    const inlineField=inline.locator('input[name=q]');
    await inlineField.fill('translation:TR G4983');
    await expect(inline.locator('.search-input-row [data-filter=translation]')).toHaveAttribute('data-value','TR');
    await inlineField.press('Enter');
    await expect.poll(()=>new URL(page.url()).searchParams.get('q')).toContain('G4983');
    await expect.poll(()=>new URL(page.url()).searchParams.get('page')).not.toBe('2');
    await expect(inlineField).toHaveValue('G4983');
    await expect(inline.locator('.search-input-row [data-filter=concordance]')).toHaveAttribute('data-value','only');
    await expect(rows.first()).toBeVisible();
    for(const result of await results.all()) await expect(result).toHaveAttribute('href',/\/Biblia\/TR\//);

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
  test('All filters stay inside the field and the layout survives blur at all widths ('+locale+')', async ({page}) => {
    await page.goto('/'+locale+'/Biblia/TNP/J/3/');
    await page.locator('[data-open-search]').click();
    const form = page.locator('dialog form.search');
    const header = page.locator('#reader > header');
    const row = form.locator('.search-input-row');
    const field = form.locator('input[name=q]');
    const button = form.locator('button[type=submit]');
    const chips = row.locator('.search-filter-chip');
    const popup = form.locator('.search-popover');
    await expect(chips).toHaveCount(4);
    for (const width of [280,320,390,600,800,1280,1920]) {
      await page.setViewportSize({width,height:844});
      await field.focus();
      await expect(popup).toBeVisible();
      await expect(row.locator('.search-filter-chip:visible')).toHaveCount(4);
      await expect(form.locator('.search-filter-overflow')).toHaveCount(0);
      await expect(popup.locator('.search-filter-chip')).toHaveCount(0);
      const rowBox = await row.boundingBox(), inputBox = await field.boundingBox(), buttonBox = await button.boundingBox();
      const popupBox=await popup.boundingBox(),headerHeight=(await header.boundingBox()).height;
      const {available,required} = await field.evaluate(input => {
        const css = getComputedStyle(input);
        const canvas = document.createElement('canvas').getContext('2d');
        canvas.font = css.font;
        return {available:input.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight),
          required:canvas.measureText(input.placeholder).width+8};
      });
      expect(available).toBeGreaterThanOrEqual(required);
      expect(Math.abs((inputBox.y+inputBox.height/2)-(buttonBox.y+buttonBox.height/2))).toBeLessThan(3);
      for(const box of [buttonBox,inputBox,...await chips.evaluateAll(nodes=>nodes.map(node=>{
        const {x,y,width,height}=node.getBoundingClientRect();return {x,y,width,height};
      }))]){
        expect(box.x).toBeGreaterThanOrEqual(rowBox.x);
        expect(box.x+box.width).toBeLessThanOrEqual(rowBox.x+rowBox.width+1);
        expect(box.y).toBeGreaterThanOrEqual(rowBox.y);
        expect(box.y+box.height).toBeLessThanOrEqual(rowBox.y+rowBox.height+1);
      }
      await page.locator('.all-search-results').focus();
      await expect(popup).toBeVisible();
      await expect(row.locator('.search-filter-chip:visible')).toHaveCount(4);
      expect((await row.boundingBox()).height).toBeCloseTo(rowBox.height,0);
      expect((await popup.boundingBox()).height).toBeCloseTo(popupBox.height,0);
      expect((await header.boundingBox()).height).toBeCloseTo(headerHeight,0);
      await field.focus();
      await field.evaluate(node=>node.blur());
      await expect(popup).toBeVisible();
      expect((await row.boundingBox()).height).toBeCloseTo(rowBox.height,0);
    }
    await popup.locator('button').filter({hasText:'translation:'}).click();
    await expect(popup.locator('.search-option-list')).toBeVisible();
    await page.locator('.all-search-results').focus();
    await expect(popup.locator('.search-option-list')).toBeVisible();
  });
}
