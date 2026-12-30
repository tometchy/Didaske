const {test,expect}=require('../../app/node_modules/@playwright/test');
for(const lang of ['pl','en']) {
  test('Compact navigation and isolated history at phone, tablet and desktop widths '+lang,async ({page})=>{
    const route='/'+lang+'/Biblia/TR/J/';
    await page.goto(route+'1/');
    await expect(page.locator('[data-pane=main] .content-navigation')).toBeVisible();
    const nav=page.locator('.compact-nav');
    const links=nav.locator('.nav-icon');
    const labels=lang==='pl' ? ['Biblia','Wiedza','Notatki','Szukaj','Ustawienia'] : ['Bible','Knowledge','Notes','Search','Settings'];
    await expect(links).toHaveText(labels);
    await expect(nav.getByRole('link',{name:labels[3],exact:true})).toHaveAttribute('data-open-search','');
    await expect(nav.getByRole('link',{name:labels[4],exact:true})).toHaveAttribute('data-open-settings','');
    const brand=nav.locator('.brand');
    await expect(brand).toHaveText('Didaske');
    await expect(nav.getByRole('link',{name:'Didaske',exact:true})).toHaveCount(0);
    await expect(brand).toHaveJSProperty('tabIndex',-1);
    await brand.click();
    await expect(page).toHaveURL(route+'1/');
    await expect(page.locator('[data-history="-1"]')).toBeDisabled();
    for(const width of [320,360,390,640,768,1280,1920,2560]){
      await page.setViewportSize({width,height:844});
      await expect(nav).toBeVisible();
      const bounds=await nav.locator(':scope > *').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return [r.top,r.right,r.left];}));
      expect(Math.max(...bounds.map(r=>r[0]))-Math.min(...bounds.map(r=>r[0]))).toBeLessThan(3);
      expect(Math.max(...bounds.map(r=>r[1]))).toBeLessThanOrEqual(width);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const gaps=bounds.slice(1).map((r,i)=>r[2]-bounds[i][1]);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0);
      // Each visible label must stay below its icon and inside its own link.
      const labelBounds=await links.evaluateAll(nodes=>nodes.map(el=>{
        const text=Array.from(el.childNodes).find(node=>node.nodeType===Node.TEXT_NODE && node.textContent.trim());
        const range=document.createRange();
        range.selectNodeContents(text);
        const label=range.getBoundingClientRect();
        const icon=el.querySelector('.ui-icon').getBoundingClientRect();
        const link=el.getBoundingClientRect();
        return { below:label.top>=icon.bottom-1, inside:label.left>=link.left-1 && label.right<=link.right+1 && label.bottom<=link.bottom+1, iconWidth:icon.width, iconHeight:icon.height };
      }));
      for(const label of labelBounds) expect(label).toEqual({below:true,inside:true,iconWidth:20,iconHeight:20});
      if(width>=640) {
        expect(Math.max(...gaps)).toBeLessThanOrEqual(16);
        // Keep the complete group aligned to the left inset of the header,
        // even on displays wider than the former centered max-width.
        const left=await nav.evaluate(el=>el.parentElement.getBoundingClientRect().left+parseFloat(getComputedStyle(el).paddingLeft));
        expect(Math.abs(bounds[0][2]-left)).toBeLessThan(2);
      }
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
test('Notes select and move between real local notes without changing the route',async ({page})=>{
  await page.goto('/en/Notes/');
  const panel=page.locator('.private-notes');
  const newNote=panel.getByRole('button',{name:'New note'});
  await newNote.waitFor();
  // The freshly seeded example is the first local note; add a second.
  await newNote.click();
  const text=panel.locator('textarea');
  await text.fill('# Second note\nTest');
  await panel.getByRole('button',{name:'Save on this device',exact:true}).click();
  await panel.getByRole('button',{name:'Second note',exact:true}).click();
  const toolbar=page.locator('[data-pane=main] .content-navigation');
  await expect(toolbar).toBeVisible();
  await toolbar.locator('[data-choose-place]').click();
  await expect(page.locator('dialog .location-options button')).toHaveCount(2);
  await page.keyboard.press('Escape');
  const earlier=toolbar.locator('[data-content-previous]');
  const later=toolbar.locator('[data-content-next]');
  const adjacent=await earlier.isEnabled()?earlier:later;
  await adjacent.click();
  await expect(text).not.toHaveValue('# Second note\nTest');
  await expect(page).toHaveURL('/en/Notes/');
});
test('A delayed preview cannot overwrite the latest query',async ({page})=>{
  await page.addInitScript(()=>{
    const post=Worker.prototype.postMessage;
    let pending;
    window.__previewGate={requests:0,release(){if(pending){post.call(pending.worker,pending.msg,...pending.rest);pending=null;}}};
    Worker.prototype.postMessage=function(msg,...rest){
      if(msg?.name==="searchPage" && window.__previewGate.requests++===0){pending={worker:this,msg,rest};return;}
      return post.call(this,msg,...rest);
    };
  });
  await page.goto('/en/Knowledge/');
  await page.locator('[data-open-search]').click();
  const field=page.locator('dialog input[name=q]');
  await field.fill('agape');
  await expect.poll(()=>page.evaluate(()=>window.__previewGate.requests)).toBeGreaterThan(0);
  await field.fill('zzzzzzzzzzzzzzzz');
  await page.evaluate(()=>window.__previewGate.release());
  await expect(page.locator('.search-preview')).toContainText('No passages found',{timeout:45000});
  await expect(page.locator('.search-preview .hits a')).toHaveCount(0);
  await expect(field).toHaveValue('zzzzzzzzzzzzzzzz');
});
test('Place and edition pickers navigate independently',async ({page})=>{
  await page.goto('/en/Biblia/TR/J/1/');
  const toolbar=page.locator('[data-pane=main] .content-navigation');
  await toolbar.locator('[data-choose-place]').click();
  await page.locator('dialog .location-options a[href="/en/Biblia/TR/J/"]').click();
  await page.locator('dialog .location-options a[href="/en/Biblia/TR/J/3/"]').click();
  await expect(page).toHaveURL('/en/Biblia/TR/J/3/');
  await toolbar.locator('.edition-switcher summary').click();
  await toolbar.locator('.edition-switcher a[href="/en/Biblia/TNP/J/3/"]').click();
  await expect(page).toHaveURL('/en/Biblia/TNP/J/3/');
});
test('Contextual tools and adjacent literature and dictionary content',async ({page})=>{
  await page.goto('/en/Biblia/TR/J/1/');
  const toolbar=page.locator('[data-pane=main] .content-navigation');
  await expect(page.locator('main [data-layer]').first()).toBeHidden();
  await toolbar.locator('[data-context-tools]').click();
  await expect(page.locator('dialog [data-continuous]')).toBeVisible();
  await expect(page.locator('dialog [data-layer]').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('main [data-layer]').first()).toBeHidden();
  await page.goto('/en/Ojcowie/Ignatius/Ef/1/');
  await toolbar.locator('[data-content-next]').click();
  await expect(page).toHaveURL('/en/Ojcowie/Ignatius/Ef/2/');
  await page.goto('/en/Dictionary/');
  await page.locator('main .grid a').first().click();
  await toolbar.locator('[data-choose-place]').click();
  await page.locator('dialog .location-options a').first().click();
  await page.locator('dialog .location-options a').first().click();
  await expect(toolbar.locator('[data-content-next]')).toBeEnabled();
  const initial=page.url();
  await toolbar.locator('[data-content-next]').click();
  await expect.poll(()=>page.url()).not.toBe(initial);
  await expect(page).toHaveURL(/\/Dictionary\//);
});

for(const locale of ['pl','en']){
  test('Bible catalog has the same always-visible edition and location toolbar '+locale,async({page})=>{
    await page.goto('/'+locale+'/Biblia/');
    const toolbar=page.locator('[data-pane=main] .content-navigation');
    await expect(toolbar).toBeVisible();
    await expect(toolbar.locator('.edition-switcher summary')).toBeVisible();
    await expect(page.locator('main > .page > [data-body] > .edition-switcher')).toHaveCount(0);
    await expect(toolbar.locator('[data-content-next]')).toBeDisabled();
    await toolbar.locator('[data-choose-place]').click();
    await expect(page.locator('dialog .location-options a[href*="/J/"]')).toBeVisible();
  });
}
test('Notes import control and editor do not overflow even at 320 pixels',async({page})=>{
  await page.setViewportSize({width:320,height:740});
  await page.goto('/en/Notes/');
  const panel=page.locator('.private-notes');
  await panel.getByRole('button',{name:'My first note'}).click();
  await panel.locator('textarea').fill('x'.repeat(2000));
  const region=page.locator('[data-pane=main] .reading-pane-body');
  await expect.poll(()=>region.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
});

for (const lang of ['pl','en']) {
  test('Bible word fragments match while focused and on full results '+lang,async ({page})=>{
    await page.goto('/'+lang+'/Biblia/TNP/');
    await page.locator('[data-open-search]').click();
    const field=page.locator('dialog input[name=q]');
    await expect(field).toBeFocused();
    await field.fill('wyczaju');
    const hit=page.locator('.search-preview .hits li').filter({hasText:/zwyczaju/i}).first();
    await expect(hit).toBeVisible({timeout:45000});
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('wyczaju');
    await field.press('Home');
    await field.press('z');
    await expect(field).toHaveValue('zwyczaju');
    await expect(hit).toBeVisible({timeout:45000});
    await field.fill('wyczaju');
    await expect(hit).toBeVisible({timeout:45000});
    await field.press('Enter');
    await expect(page.locator('main .hits li').filter({hasText:/zwyczaju/i}).first()).toBeVisible({timeout:45000});
    await expect(page).toHaveURL(/q=.*wyczaju/);
    await expect(page.locator('.search-dialog')).toHaveCount(0);
  });
}
