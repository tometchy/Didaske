const {test, expect} = require('../../app/node_modules/@playwright/test');

async function installGate(page, query) {
  await page.addInitScript(query => {
    const post = Worker.prototype.postMessage;
    const pending = [];
    const gate = window.__readerGate = {
      enabled: true, requests: 0,
      release(fail = false) {
        this.enabled = false;
        for (const {worker,message,rest} of pending.splice(0)) {
          if (fail) worker.dispatchEvent(new MessageEvent("message", {
            data:{id:message.id,error:"TEST_DATA_UNAVAILABLE"}
          }));
          else post.call(worker,message,...rest);
        }
      }
    };
    Worker.prototype.postMessage = function(message,...rest) {
      if (message?.name === query && gate.enabled) {
        gate.requests++;
        pending.push({worker:this,message,rest});
        return;
      }
      return post.call(this,message,...rest);
    };
  }, query);
}

async function waitForChapterRequest(page) {
  // Unlike the Greek gate, chapter is requested only after the cold SQLite
  // import and the live chapter list. Check the visible state before and
  // after that setup, within the existing overall test deadline.
  await expect.poll(() => page.evaluate(() => window.__readerGate.requests),
    {timeout:45000}).toBeGreaterThan(0);
}

for (const locale of ['pl','en']) {
  test('Greek annotation placeholders keep original words in ' + locale, async ({page},testInfo) => {
    await installGate(page,'greekHomographs');
    await page.goto('/'+locale+'/Biblia/TR/J/1/');
    const verse = page.locator('#v1 .aligned');
    const original = await verse.textContent();
    const count = await verse.locator('.token').count();
    expect(count).toBeGreaterThan(0);
    await page.locator('[data-context-tools]').click();
    const polish = page.locator('[data-layer="polish"]');
    const grammar = page.locator('[data-layer="code"]');
    await polish.check();
    await expect.poll(() => page.evaluate(() => window.__readerGate.requests)).toBeGreaterThan(0);
    await grammar.check();
    await expect(verse.locator('.annotation-placeholder')).toHaveCount(count*2);
    await expect(verse).toHaveAttribute('aria-busy','true');
    expect(await verse.textContent()).toBe(original);
    await page.keyboard.press('Escape');
    await page.screenshot({path:testInfo.outputPath(locale+'-greek-loading.png'),animations:'disabled'});
    await page.locator('[data-context-tools]').click();
    await polish.uncheck();
    await grammar.uncheck();
    await expect(verse.locator('.annotation-placeholder')).toHaveCount(0);
    await expect(verse.locator('.unit')).toHaveCount(0);
    await polish.check();
    await expect(verse.locator('.annotation-placeholder')).toHaveCount(count);
    await page.evaluate(() => window.__readerGate.release());
    await expect(verse.locator('.gloss.polish')).toHaveCount(count,{timeout:45000});
    await expect(verse.locator('.annotation-placeholder')).toHaveCount(0);
    await expect(verse).not.toHaveAttribute('aria-busy','true');
    expect(await verse.textContent()).toBe(original);
  });

  test('Continuous reading shows both chapter boundaries in ' + locale, async ({page},testInfo) => {
    await installGate(page,'chapter');
    await page.goto('/'+locale+'/Biblia/TNP/J/3/');
    const passage = page.locator('.passage[data-chapter="3"]');
    await page.locator('[data-context-tools]').click();
    await page.locator('[data-continuous]').check();
    const before = page.locator('[data-continuous-loading="before"] + .passage[data-chapter="3"]');
    const after = page.locator('.passage[data-chapter="3"] + [data-continuous-loading="after"]');
    await expect(before).toBeAttached();
    await expect(after).toBeAttached();
    await waitForChapterRequest(page);
    await expect(before).toBeAttached();
    await expect(after).toBeAttached();
    await expect(passage.locator('#v16')).toBeAttached();
    await page.screenshot({path:testInfo.outputPath(locale+'-continuous-loading.png'),animations:'disabled'});
    // Keep the controls open while the toolbar's chapter data is refreshed.
    await page.locator('[data-context-tools]').click();
    await expect(page.locator('dialog [data-continuous]')).toBeChecked();
    await page.evaluate(() => window.__readerGate.release());
    await expect(page.locator('.passage[data-chapter="21"]')).toBeAttached({timeout:45000});
    await expect(page.locator('.continuous-placeholder')).toHaveCount(0);
    await expect(page.locator('#v16')).toBeAttached();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-context-tools]')).toBeEnabled();
    await page.locator('[data-context-tools]').click();
    await expect(page.locator('dialog [data-continuous]')).toBeChecked();
  });
}

test('Continuous reading at the first chapter cleans up on failure', async ({page}) => {
  await installGate(page,'chapter');
  await page.goto('/en/Biblia/TNP/J/1/');
  await page.locator('[data-context-tools]').click();
    await page.locator('[data-continuous]').check();
  await expect(page.locator('[data-continuous-loading="after"]')).toBeAttached();
  await expect(page.locator('[data-continuous-loading="before"]')).toHaveCount(0);
  await waitForChapterRequest(page);
  await expect(page.locator('[data-continuous-loading="before"]')).toHaveCount(0);
  await expect(page.locator('[data-continuous-loading="after"]')).toBeAttached();
  await page.evaluate(() => window.__readerGate.release(true));
  await expect(page.locator('#reading-error')).toBeVisible();
  await expect(page.locator('.continuous-placeholder')).toHaveCount(0);
  await expect(page.locator('.passage[data-chapter="1"]')).toBeAttached();
});

test('Failed Greek requests clear waiting markers without changing the source text', async ({page}) => {
  await installGate(page,'greekHomographs');
  await page.goto('/en/Biblia/TR/J/1/');
  const verse = page.locator('#v1 .aligned');
  const original = await verse.textContent();
  await page.locator('[data-context-tools]').click();
  await page.locator('[data-layer="polish"]').check();
  await expect(verse.locator('.annotation-placeholder').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__readerGate.requests)).toBeGreaterThan(0);
  await page.evaluate(() => window.__readerGate.release(true));
  await expect(page.locator('#reading-error')).toBeVisible();
  await expect(page.locator('.annotation-placeholder')).toHaveCount(0);
  expect(await verse.textContent()).toBe(original);
});

test('Continuous reading jumps to an already-mounted chapter without replacing chapter nodes',async({page})=>{
  await page.goto('/en/Biblia/TNP/J/3/');
  await page.locator('[data-context-tools]').click();
  await page.locator('[data-continuous]').check();
  await expect(page.locator('.passage[data-chapter="21"]')).toBeAttached({timeout:45000});
  const chapter=page.locator('.passage[data-chapter="3"]');
  await chapter.evaluate(el=>el.dataset.keepNode="yes");
  await page.locator('[data-content-next]').click();
  await expect(page).toHaveURL(/\/J\/4\/\?continuous=1/);
  await expect(chapter).toHaveAttribute('data-keep-node','yes');
  await expect(page.locator('.passage[data-chapter="4"] #v1')).toBeAttached();
  await page.locator('[data-content-previous]').click();
  await expect(page).toHaveURL(/\/J\/3\/\?continuous=1/);
  await expect(chapter).toHaveAttribute('data-keep-node','yes');
  await expect(chapter.locator('#v1')).toBeAttached();
});

test('Continuous reading restores a saved anchor in an initially unloaded chapter',async({page})=>{
  await page.addInitScript(()=>{
    history.replaceState({didaske:{anchor:{id:"c4-v20",offset:12,pixels:0}}},"");
    const post=Worker.prototype.postMessage,pending=[];
    window.__surroundingGate={requests:0,release(){
      this.released=true;
      for(const [worker,message,rest] of pending.splice(0))post.call(worker,message,...rest);
    }};
    Worker.prototype.postMessage=function(message,...rest){
      if(message?.name==="chapter" && message.params?.[2]!==3 && !window.__surroundingGate.released){
        window.__surroundingGate.requests++;pending.push([this,message,rest]);return;
      }
      return post.call(this,message,...rest);
    };
  });
  await page.goto('/en/Biblia/TNP/J/3/?continuous=1');
  await expect(page.locator('.passage[data-chapter="3"]')).toBeAttached();
  await expect.poll(()=>page.evaluate(()=>window.__surroundingGate.requests),{timeout:45000}).toBeGreaterThan(0);
  await expect(page.locator('#c4-v20')).toHaveCount(0);
  await page.evaluate(()=>window.__surroundingGate.release());
  await expect(page.locator('#c4-v20')).toBeInViewport({timeout:45000});
});

test('Returning from a magnifier reopens the detail after a continuous chapter jump',async({page})=>{
  const chapter='/en/Biblia/TNP/J/3/';
  await page.goto(chapter);
  await page.locator('[data-context-tools]').click();
  await page.locator('[data-continuous]').check();
  await expect(page.locator('.passage[data-chapter="21"]')).toBeAttached({timeout:45000});
  const markers=page.locator('#v16 sup a');
  await markers.nth(1).click();
  await page.locator('#dock [data-undock]').click();
  const dialog=page.locator('#detail-modal');
  await dialog.locator('a[href="'+chapter+'#v16"]').press('Enter');
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(url=>url.pathname===chapter && url.searchParams.has('continuous') && url.hash==='#v16');
  await page.goBack();
  await expect(dialog.locator('[data-full]')).toHaveAttribute('href','/en/Biblia/Werset/J/3/16/#note-2');
});
