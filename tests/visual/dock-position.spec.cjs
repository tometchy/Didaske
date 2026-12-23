const {test,expect}=require('../../app/node_modules/@playwright/test');

test('Move the selected note to every edge and continue reading in the same tab',async({page,context,baseURL})=>{
  await page.goto('/en/Biblia/TNP/J/3/');
  await page.locator('#v16 sup a').first().click();
  const dialog=page.getByRole('dialog');
  const dock=page.locator('#dock');
  const full=await dock.locator('[data-full]').getAttribute('href');
  await expect(page.locator('.pane-view')).toHaveAttribute('data-edge','bottom');
  await expect(page.locator('#v16')).toBeInViewport();
  for(const edge of ['left','top','bottom','right']){
    await dock.locator('[data-edge-select]').selectOption(edge);
    await expect(page.locator('.pane-view')).toHaveAttribute('data-edge',edge);
    await expect(dock.locator('[data-full]')).toHaveAttribute('href',full);
    const visible=await page.locator('#v16').evaluate(v=>{
      const verse=v.getBoundingClientRect(),reader=document.querySelector('.reading-pane-body').getBoundingClientRect();
      return verse.bottom>reader.top && verse.top<reader.bottom && document.documentElement.scrollWidth<=innerWidth;
    });
    expect(visible).toBe(true);
  }
  const second=await context.newPage();
  await second.goto(baseURL+full);
  await expect(second.locator('#dock')).toHaveCount(0);
  await second.close();
  await page.locator('main .pager a').last().click();
  await expect(page).toHaveURL(/\/J\/4\/$/);
  await expect(dock.locator('[data-full]')).toHaveAttribute('href',full);
  await dock.locator('[data-undock]').click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(dock).toHaveCount(0);
});

test('Opening and closing the default magnifier never changes verse geometry',async({page})=>{
  await page.goto('/en/Biblia/TNP/J/3/');
  const verse=page.locator('#v16');
  await verse.evaluate(el=>el.scrollIntoView({block:'start'}));
  const rect=await verse.boundingBox();
  await verse.locator('sup a').first().click();
  await expect(page.locator('#dock')).toBeVisible();
  expect(await verse.boundingBox()).toEqual(rect);
  await page.locator('#dock [data-close]').click();
  expect(await verse.boundingBox()).toEqual(rect);
});
