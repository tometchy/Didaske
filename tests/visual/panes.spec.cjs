const {test, expect} = require('../../app/node_modules/@playwright/test');

for (const locale of ['pl','en']) {
  test('One independent resizable magnifier per tab in '+locale, async ({page}) => {
    const chapter = '/'+locale+'/Biblia/TNP/J/3/';
    await page.goto(chapter);
    // An open modal makes background tabs inaccessible to role queries. Check
    // the restored DOM independently, then exercise tabs after closing it.
    const tabs = page.locator('[role=tab]');
    const dock = page.locator('#dock');
    const modal = page.locator('#detail-modal');
    const note = page.locator('#v16 sup a');
    await expect(tabs).toHaveCount(1);
    await expect(page.locator('[data-panel-menu]')).toHaveCount(0);
    await note.first().click();
    const first = await dock.locator('[data-full]').getAttribute('href');
    await expect(page.locator('[data-pane=main] .pane-view')).toHaveAttribute('data-edge','bottom');
    const oldHeight = (await dock.boundingBox()).height;
    await dock.locator('[data-detail-size="1"]').click();
    await expect.poll(async ()=>(await dock.boundingBox()).height).toBeGreaterThan(oldHeight);
    const largerHeight = (await dock.boundingBox()).height;
    await note.last().click();
    const last = await note.last().getAttribute('href');
    await expect(dock.locator('[data-full]')).toHaveAttribute('href',last);
    await expect(page.locator('[data-pane=main] .magnifier')).toHaveCount(1);
    expect((await dock.boundingBox()).height).toBeCloseTo(largerHeight,0);

    await page.locator('[data-new-tab]').click();
    await expect(tabs).toHaveCount(2);
    await expect(dock).toHaveCount(0);
    await note.first().click();
    await dock.locator('[data-edge-select]').selectOption('right');
    await expect(page.locator('[data-pane=main] .pane-view')).toHaveAttribute('data-edge','right');
    const narrow = (await page.locator('[data-pane=main]').boundingBox()).width <= 240;
    const dimension = narrow ? "height" : "width";
    const oldSize = (await dock.boundingBox())[dimension];
    await dock.locator('[data-detail-size="-1"]').click();
    await expect.poll(async ()=>(await dock.boundingBox())[dimension]).toBeLessThan(oldSize);
    const width = (await dock.boundingBox()).width;

    await page.locator('[data-new-tab]').click();
    await expect(tabs).toHaveCount(3);
    await note.first().click();
    await dock.locator('[data-undock]').click();
    await expect(modal.locator('[data-full]')).toHaveAttribute('href',first);
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await note.last().click();
    await expect(modal.locator('[data-full]')).toHaveAttribute('href',last);
    await page.reload();
    await expect(tabs).toHaveCount(3);
    await expect(tabs.last()).toHaveAttribute('aria-selected','true');
    await expect(modal.locator('[data-full]')).toHaveAttribute('href',last);
    await page.keyboard.press('Escape');
    await tabs.nth(1).click();
    await expect(page.locator('[data-pane=main] .pane-view')).toHaveAttribute('data-edge','right');
    await expect(dock.locator('[data-full]')).toHaveAttribute('href',first);
    const pane = await page.locator('[data-pane=main]').boundingBox();
    if(pane.width>240 || narrow) expect((await dock.boundingBox()).width).toBeLessThan(width);
    if(pane.width<=240) expect((await dock.boundingBox()).width).toBeCloseTo(pane.width-1,0);
    await tabs.first().click();
    await expect(page.locator('[data-pane=main] .pane-view')).toHaveAttribute('data-edge','bottom');
    await expect(dock.locator('[data-full]')).toHaveAttribute('href',last);
    expect((await dock.boundingBox()).height).toBeCloseTo(largerHeight,0);
    await expect(page.locator('.reading-pane')).toHaveCount(3);
    const widths=await page.locator('.reading-pane').evaluateAll(panes=>panes.map(p=>p.getBoundingClientRect().width));
    expect(Math.max(...widths)-Math.min(...widths)).toBeLessThan(2);
    await page.locator('#v16').scrollIntoViewIfNeeded();
    await expect.soft(page).toHaveScreenshot(locale+'-reading-panels.png');
  });
}

test('The workspace scrolls independently and restores the reading position on reload',async ({page,context})=>{
  const chapter='/en/Biblia/TNP/J/3/';
  await page.goto(chapter);
  const reader=page.locator('.reading-pane-body');
  await expect(reader).toBeVisible();
  const header=page.locator('#reader > header');
  const before=await header.boundingBox();
  await page.locator('#v25').evaluate(node=>node.scrollIntoView({block:'center'}));
  await expect.poll(()=>reader.evaluate(node=>node.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(()=>window.scrollY)).toBe(0);
  expect(await header.boundingBox()).toEqual(before);
  const offset=await page.locator('#v25').evaluate(node=>node.getBoundingClientRect().top);
  await page.reload();
  await expect.poll(()=>page.locator('#v25').evaluate((node,offset)=>Math.abs(node.getBoundingClientRect().top - offset), offset)).toBeLessThan(12);
  await page.locator('[data-new-tab]').click();
  await expect(page.getByRole('tab')).toHaveCount(2);
  const another=await context.newPage();
  await another.goto(chapter);
  await expect(another.getByRole('tab')).toHaveCount(1);
  await another.close();
});


test('Split-pane selection follows user input, not repeated automatic focus restoration', async ({page, hasTouch}) => {
  await page.goto('/en/Biblia/TNP/J/3/');
  const panes = page.locator('.reading-row > .reading-pane');
  const tabs = page.locator('[role=tab]');
  await expect(panes.first().locator('h1')).toBeVisible();
  await page.locator('[data-new-tab]').click();
  await expect(panes).toHaveCount(2);
  await expect(panes.last().locator('h1')).toBeVisible();
  await expect(tabs.last()).toHaveAttribute('aria-selected','true');

  for (const index of [0,1,0]) {
    const heading=panes.nth(index).locator('h1');
    if(hasTouch) await heading.tap(); else await heading.click();
    await expect(tabs.nth(index)).toHaveAttribute('aria-selected','true');
    const before=await page.evaluate(()=>({length:history.length,tab:history.state.didaske.tab,url:location.href}));
    // A mobile WebView can move DOM focus repeatedly as the chrome and
    // pane identifiers change. This must not change logical selection.
    await page.evaluate(async ()=>{
      const bodies=[...document.querySelectorAll('.reading-pane-body')];
      for(let i=0;i<8;i++){
        bodies[i%2].focus({preventScroll:true});
        await new Promise(resolve=>requestAnimationFrame(resolve));
      }
    });
    await expect(tabs.nth(index)).toHaveAttribute('aria-selected','true');
    await expect(panes.nth(index)).toHaveAttribute('data-pane','main');
    expect(await page.evaluate(()=>({length:history.length,tab:history.state.didaske.tab,url:location.href}))).toEqual(before);
  }

  // Put focus at the end of the left pane and traverse with the actual
  // keyboard. Keyboard users must still be able to select the right pane.
  await panes.first().locator('.reading-pane-body').evaluate(body=>{
    const button=document.createElement('button');
    button.textContent='Keyboard traversal sentinel';
    body.append(button);
    button.focus({preventScroll:true});
  });
  await page.keyboard.press('Tab');
  await expect(tabs.last()).toHaveAttribute('aria-selected','true');
  await expect(panes.last()).toHaveAttribute('data-pane','main');
  await expect(panes.last().locator(':focus')).toHaveCount(1);
});
