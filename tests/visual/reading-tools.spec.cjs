const {test, expect} = require('../../app/node_modules/@playwright/test');

test('Replace a Greek word with another word and a comparison in the same bottom panel', async ({page}) => {
  await page.goto('/en/Biblia/TR/J/1/');
  const words = page.locator('#v1 .token');
  await words.first().click();
  const panel = page.locator('#dock');
  await expect(panel.locator('[data-full]')).toHaveAttribute('href', await words.first().getAttribute('href'));
  await expect(panel.locator('..')).toHaveAttribute('data-edge', 'bottom');
  const box = await panel.boundingBox();
  await words.nth(1).click();
  await expect(panel.locator('[data-full]')).toHaveAttribute('href', await words.nth(1).getAttribute('href'));
  await page.locator('#v1 .verse-compare').click();
  await expect(panel.locator('[data-full]')).toHaveAttribute('href', '/en/Biblia/Werset/J/1/1/');
  expect(await panel.boundingBox()).toEqual(box);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await panel.getByRole('link', {name:'Next',exact:true}).click();
  await expect(panel.locator('[data-full]')).toHaveAttribute('href', '/en/Biblia/Werset/J/1/2/');
  await expect(page).toHaveURL('/en/Biblia/TR/J/1/');
  await panel.locator('[data-undock]').click();
  const modal = page.getByRole('dialog');
  const word = modal.locator('.token').first();
  const href = await word.getAttribute('href');
  await word.click();
  await expect(modal.locator('[data-full]')).toHaveAttribute('href',href);
  await expect(panel).toHaveCount(0);
});

test('Tabs remember continuous reading and a detached magnifier independently', async ({page}) => {
  await page.goto('/en/Biblia/TNP/J/3/');
  const continuous=page.locator('[data-pane=main] [data-continuous],dialog [data-continuous]');
  await page.locator('[data-pane=main] [data-context-tools]').click();
  await continuous.check();
  const chapter = n => page.locator('[data-pane=main] .passage[data-chapter="' + n + '"]');
  await expect(chapter(21)).toBeAttached({timeout:45000});
  await expect(chapter(1)).toBeAttached();
  await expect(page.locator('[data-pane=main] main .pager')).toHaveCount(0);
  await expect(chapter(1).locator('strong').first()).toBeAttached();
  await expect(page.locator('#v16 sup a')).toHaveCount(2);
  await page.locator('#v16 sup a').last().click();
  await page.locator('#dock [data-undock]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-full]')).toHaveAttribute('href',/16\/#note-2$/);
  await page.mouse.click(4,4);
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button',{name:'New tab'}).click();
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveCount(2);
  await expect(continuous).not.toBeChecked();
  await expect(chapter(1)).toHaveCount(0);
  await page.locator('#v16 .verse-compare').click();
  await expect(page.locator('[data-pane=main] .pane-view')).toHaveAttribute('data-edge','bottom');
  await page.locator('#dock [data-edge-select]').selectOption('left');
  await expect(page.locator('[data-pane=main] .pane-view')).toHaveAttribute('data-edge','left');
  await tabs.first().click();
  await expect(continuous).toBeChecked();
  await expect(chapter(21)).toBeAttached();
  await expect(page.locator('#dock')).toHaveCount(0);
  await page.locator('#v16 .verse-number').click();
  await page.locator('#v17 .verse-number').click();
  await page.locator('#v16').evaluate(v=>v.scrollIntoView({block:'center'}));
  await expect.soft(page).toHaveScreenshot('en-continuous-selection.png');
  await chapter(2).locator('.verse-compare').first().click();
  await expect(dialog.locator('[data-full]')).toHaveAttribute('href','/en/Biblia/Werset/J/2/1/');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(continuous).toBeChecked({timeout:45000});
  await page.locator('#v16 sup a').first().click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await tabs.last().click();
  await expect(page.locator('[data-pane=main] .pane-view')).toHaveAttribute('data-edge','left');
  await expect(page.locator('#dock [data-full]')).toHaveAttribute('href','/en/Biblia/Werset/J/3/16/');
  await page.getByRole('button',{name:'Close tab'}).click();
  await expect(tabs).toHaveCount(1);
  await expect(continuous).toBeChecked();
  await page.locator("[data-pane=main] [data-context-tools]").click();
  await continuous.uncheck();
  await expect(page.locator('[data-pane=main] .passage')).toHaveCount(1);
  await expect(page.locator('[data-pane=main] main .pager')).toHaveCount(2);
  await expect(page.locator('[data-pane=main] main .pager').first()).toBeHidden();
  await expect(page.locator('[data-pane=main] [data-content-next]')).toBeVisible();
  await expect(page.locator('[data-pane=main] main .pager').last()).toBeVisible();
});

test('Selected verses are shareable and do not leak to a different passage', async ({page,context}) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.goto('/pl/Biblia/TNP/J/3/');
  const share=page.locator('.share-verses summary');
  const select=n=>page.locator('#v'+n+' .verse-number').click();
  await select(16);await select(15);await select(18);
  await expect(share).toHaveText('Udostępnij (3)');
  expect(new URL(page.url()).searchParams.get('sel')).toContain('["TNP","J",3,16]');
  await share.click();
  await page.locator('[data-copy-link]').click();
  const link=await page.evaluate(()=>navigator.clipboard.readText());
  const recipient=await context.newPage();
  const url=new URL(link);
  await recipient.goto(new URL(url.pathname+url.search+url.hash,page.url()).href);
  await expect(recipient.locator('#v16 .verse-number')).toHaveAttribute('aria-pressed','true');
  await expect(recipient.locator('#v15 .verse-number')).toHaveAttribute('aria-pressed','true');
  await expect(recipient.locator('#v17 .verse-number')).toHaveAttribute('aria-pressed','false');
  await recipient.close();
  await page.locator('[data-copy-verses]').click();
  const value=await page.evaluate(()=>navigator.clipboard.readText());
  expect(value).toContain('### [Ewangelia Jana 3:15–16](https://didaske.com/pl/Biblia/TNP/J/3/#v15)');
  expect(value).not.toContain('> 17.');
  await page.locator('[data-pane=main] main .pager a').last().click();
  await expect(share).toBeHidden();
  await select(1);
  await share.click();
  await page.locator('[data-copy-verses]').click();
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain('### [Ewangelia Jana 4:1]');
  expect(await page.evaluate(()=>navigator.clipboard.readText())).not.toContain('3:15–16');
});

for (const locale of ['pl','en']) {
  test(`Navigate from both ends of a single chapter in ${locale}`, async ({page},testInfo) => {
    const base = '/' + locale + '/Biblia/TNP/J/';
    const before = page.locator('main .pager:has(+ .passage)');
    const after = page.locator('main .passage + .pager');
    const verify = async (neighbors) => {
      await expect(page.locator('main .passage')).toHaveCount(1);
      await expect(before).toHaveCount(1);
      await expect(after).toHaveCount(1);
      for (const pager of [before,after]) {
        await expect(pager.locator('a')).toHaveCount(neighbors.length);
        for (const [i,n] of neighbors.entries()) {
          await expect(pager.locator('a').nth(i)).toHaveAttribute('href',base+n+'/');
        }
      }
    };
    await page.goto(base+'3/');
    await expect(page.locator('[data-continuous]')).not.toBeChecked();
    await verify([2,4]);
    await page.locator('[data-pane=main] .content-navigation').scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath(locale+'-chapter-top.png'),animations:'disabled'});
    await after.scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath(locale+'-chapter-bottom.png'),animations:'disabled'});
    await after.locator('a').last().click();
    await expect(page).toHaveURL(base+'4/');
    await verify([3,5]);
    await page.locator('[data-pane=main] [data-content-previous]').click();
    await expect(page).toHaveURL(base+'3/');
    await verify([2,4]);
    await page.goto(base+'1/');
    await verify([2]);
    // The sample static build only emits John 1–4; use the live reader for other chapters.
    await page.goto(base);
    await expect(page.getByRole('tab')).toBeVisible();
    await page.locator('main [data-body] a[href="'+base+'21/"]').click();
    await expect(page).toHaveURL(base+'21/');
    await verify([20]);
    const single = '/'+locale+'/Biblia/TR/Flm/';
    await page.goto(single);
    await expect(page.getByRole('tab')).toBeVisible();
    await page.locator('main [data-body] a[href="'+single+'1/"]').click();
    await expect(page).toHaveURL(single+'1/');
    await expect(page.locator('main .passage[data-chapter="1"]')).toHaveCount(1);
    await expect(page.locator('[data-pane=main] main .pager')).toHaveCount(0);
  });
}

test('WhatsApp preserves Markdown verse text and clears the selection on chapter change', async ({page,context}) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.goto('/pl/Biblia/TNP/J/3/');
  const share = page.locator('.share-verses summary');
  const select = n => page.locator('#v'+n+' .verse-number').click();
  const readClipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const markdown = page.locator('[data-copy-verses]');
  const whatsapp = page.locator('[data-copy-whatsapp]');
  await select(16);
  await select(15);
  await select(18);
  await share.click();
  await markdown.click();
  const firstMarkdown = await readClipboard();
  await whatsapp.click();
  await expect(whatsapp).toHaveText('Skopiowano');
  const message = await readClipboard();
  const verses = firstMarkdown.split(/\r?\n/).filter(line => /^> \d+\. /.test(line)).map(line => line.slice(2));
  expect(verses).toEqual([
    expect.stringMatching(/^15\. \S/),
    expect.stringMatching(/^16\. \S/),
    expect.stringMatching(/^18\. \S/)
  ]);
  expect(message.split(/\r?\n/)).toEqual([
    '*Ewangelia Jana 3:15–16 (TNP)*',
    verses[0],
    verses[1],
    'https://didaske.com/pl/Biblia/TNP/J/3/#v15',
    '',
    '*Ewangelia Jana 3:18 (TNP)*',
    verses[2],
    'https://didaske.com/pl/Biblia/TNP/J/3/#v18'
  ]);
  await markdown.click();
  await expect.poll(readClipboard).toBe(firstMarkdown);
  await page.locator('[data-pane=main] main .pager a').last().click();
  await expect(page).toHaveURL('/pl/Biblia/TNP/J/4/');
  await expect(share).toBeHidden();
  await select(1);
  await expect(share).toHaveText('Udostępnij (1)');
  await share.click();
  await whatsapp.click();
  await expect(whatsapp).toHaveText('Skopiowano');
  const nextMessage = await readClipboard();
  expect(nextMessage.split(/\r?\n/)).toEqual([
    '*Ewangelia Jana 4:1 (TNP)*',
    expect.stringMatching(/^1\. \S/),
    'https://didaske.com/pl/Biblia/TNP/J/4/#v1'
  ]);
  for (const verse of verses) {
    expect(nextMessage).not.toContain(verse.slice(4));
  }
});

for (const locale of ['pl','en']) {
  test(`Share verse 16 using the keyboard in ${locale}`, async ({page,context}) => {
    const path = '/' + locale + '/Biblia/TNP/J/3/';
    const names = locale === 'pl'
      ? ['Kopiuj link','Kopiuj Markdown','Kopiuj do WhatsApp']
      : ['Copy link','Copy Markdown','Copy for WhatsApp'];
    await page.goto(path);
    await page.locator('#v16 .verse-number').click();
    const share = page.locator('.share-verses');
    const summary = share.locator('summary');
    await summary.focus();
    await page.keyboard.press('Enter');

    const buttons = share.getByRole('button');
    await expect(buttons).toHaveCount(3);
    const viewport = page.viewportSize();
    for (const [i,name] of names.entries()) {
      const button = buttons.nth(i);
      await expect(button).toBeVisible();
      await expect(button).toHaveAccessibleName(name);
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    }

    for (const button of await buttons.all()) {
      await page.keyboard.press('Tab');
      await expect(button).toBeFocused();
    }
    await context.grantPermissions(['clipboard-read','clipboard-write']);
    await page.keyboard.press('Enter');
    await expect(share.locator('[data-copy-whatsapp]')).toHaveText(locale === 'pl' ? 'Skopiowano' : 'Copied');
    const message = await page.evaluate(() => navigator.clipboard.readText());
    expect(message.trimEnd().split(/\r?\n/).pop()).toBe('https://didaske.com' + path + '#v16');
  });
}

test('WhatsApp offers the entire message for manual copying when clipboard access is denied', async ({page,context}) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.goto('/pl/Biblia/TNP/J/3/');
  await page.locator('#v16 .verse-number').click();
  await page.locator('.share-verses summary').click();
  const whatsapp = page.locator('[data-copy-whatsapp]');
  await whatsapp.click();
  await expect(whatsapp).toHaveText('Skopiowano');
  const message = await page.evaluate(() => navigator.clipboard.readText());
  expect(message).toContain('Ewangelia Jana 3:16');

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('Clipboard access denied','NotAllowedError'));
  });
  await whatsapp.click();
  const dialog = page.locator('dialog.detail-panel');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/(?:nie udało się|nie można|nie można było) skopiować|(?:odmówiono|brak|zablokowano) dostępu do schowka|kopiowanie (?:nie powiodło się|zostało zablokowane)/i);
  const textarea = dialog.locator('textarea');
  await expect(textarea).toHaveAttribute('readonly',/.*/);
  await expect(textarea).toHaveValue(message);
  await expect.poll(() => textarea.evaluate(field => [field.selectionStart,field.selectionEnd])).toEqual([0,message.length]);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
