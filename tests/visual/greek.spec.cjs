const { test, expect } = require('../../app/node_modules/@playwright/test');

const layers = ['polish', 'morphology', 'english', 'code', 'pronunciation'];

async function showLayers(page) {
  const selector = page.locator('.layer-selector summary');
  await selector.click();
  for (const layer of layers) await page.locator('[data-layer="' + layer + '"]').check();
  // Wait for the selected layers to replace their placeholders before counting glosses.
  await expect(page.locator('.aligned').first()).not.toHaveAttribute('aria-busy','true',{timeout:45000});
  await expect(page.locator('.unit').first().locator('.gloss')).toHaveCount(layers.length);
  await selector.click();
}

for (const locale of ['pl', 'en']) {
  test('Greek layers and credits on the comparison page in ' + locale, async ({ page }) => {
    await page.goto('/' + locale + '/Biblia/Werset/J/1/1/');
    // Both editions are independently aligned, without borrowing TR positions.
    const passage = page.locator('.comparison p.aligned[lang="grc"]:not([data-greek-source])');
    const familyGreek = page.locator('.comparison').filter({ has: page.locator('h2 a[href*="/Biblia/F35-GRC/"]') });
    const familyEnglish = page.locator('.comparison').filter({ has: page.locator('h2 a[href*="/Biblia/F35-ENG/"]') });
    await expect(page.locator('.comparison p[lang="grc"]')).toHaveCount(2);
    await expect(familyGreek.locator('p[lang="grc"]')).toBeVisible();
    await expect(familyEnglish.locator('p[lang="en"]')).toBeVisible();
    await expect(familyGreek.locator('.aligned[data-greek-source="F35-GRC"]')).toBeVisible();
    const familyOriginal = await familyGreek.locator('p').textContent();
    const original = await passage.textContent();
    await showLayers(page);
    await expect(familyGreek.locator('.unit')).toHaveCount(17);
    await expect(familyGreek.locator('.gloss')).toHaveCount(17*layers.length);
    const firstEnglish = familyGreek.locator('.unit').first().locator('.gloss.english');
    await expect(firstEnglish).toHaveAttribute('title', /in \/ among/i);
    await expect(firstEnglish).toHaveAttribute('data-value', /…$/);
    expect(await familyGreek.locator('.gloss').evaluateAll(elements =>
      elements.every(element => Array.from(element.dataset.value).length <= 28))).toBe(true);
    const logos = familyGreek.locator('.unit').nth(4);
    await expect(logos.locator('.gloss')).toHaveCount(layers.length);
    for (const layer of layers) {
      await expect(logos.locator('.gloss.' + layer)).not.toHaveAttribute('data-value', '—');
    }
    await expect(logos.locator('.gloss.code')).toHaveAttribute('title', /G3056/);
    await expect(familyEnglish.locator('.unit')).toHaveCount(0);
    const credit = page.locator('main [data-body] > .pager + .credit');
    await expect(credit).toContainText('TNP');
    await expect(credit).toContainText('UBG');
    await expect(page.locator('.comparison .credit')).toHaveCount(0);
    expect(await passage.textContent()).toBe(original);
    expect(await familyGreek.locator('p').textContent()).toBe(familyOriginal);
    await expect(credit).toContainText('CC BY-NC-ND 4.0');
    await expect(credit).toContainText('CC BY-SA 4.0');
    await page.evaluate(() => document.querySelector(".reading-pane-body").scrollTo(0, 0));
    // Continue the independent link assertions even if the image needs review.
    await expect.soft(page).toHaveScreenshot(locale + '-greek-comparison.png', { fullPage: true, stylePath:require("node:path").join(__dirname,"full-workspace.css") });
    const trigger = passage.locator('a.token').nth(1);
    const target = await trigger.getAttribute('href');
    await trigger.press('Enter');
    await expect(page.locator('#dock [data-full]')).toHaveAttribute('href', target);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    const familyLink = logos.locator('a.token');
    await expect(familyLink).toHaveAttribute('href', /\/Dictionary\//);
    await familyLink.click();
    await expect(page.locator('#dock [data-full]')).toHaveAttribute('href', await familyLink.getAttribute('href'));
    // The F35 token opens the dictionary. Its TR example is a different
    // passage and must be identified by lemma, never by the F35 position.
    const example = page.locator('#dock .family-forms a');
    await expect(example).toHaveAttribute('href', '/' + locale + '/Biblia/Werset/Mt/5/32/#word-13');
    await example.click();
    await expect(page.locator('#dock .word-parts a[href$="/family/leg/"]')).toBeVisible();
    await page.locator('#dock [data-family-back]').click();
    await expect(example).toBeVisible();
  });
}

test('Drag and copy only the original Matthew 1:1 across annotated words', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/pl/Biblia/TR/Mt/');
  await page.locator('a[href="/pl/Biblia/TR/Mt/1/"]').click();
  const verse = page.locator('#v1 .aligned');
  const original = await verse.textContent();
  await showLayers(page);
  await expect(verse.locator('.unit')).toHaveCount(8);
  await expect(verse.locator('.gloss.polish').first()).toHaveAttribute('data-value', 'Zwój');
  await expect(verse.locator('.gloss.morphology').nth(1)).toHaveAttribute('title', /narodzenia \/ naturalne/);
  await verse.scrollIntoViewIfNeeded();
  const first = await verse.locator('a').first().boundingBox();
  const last = await verse.locator('a').last().boundingBox();
  await page.mouse.move(first.x + 1, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(last.x + last.width - 1, last.y + last.height / 2, { steps: 30 });
  await page.mouse.up();
  expect(await page.evaluate(() => getSelection().toString())).toBe(original);
  await page.keyboard.press('ControlOrMeta+c');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(original);
  await expect(page.locator('#dock')).toHaveCount(0);
  await page.locator('#v1 .verse-compare').click();
  const dock = page.locator('#dock');
  await expect(dock.locator('.comparison .aligned:not([data-greek-source]) .unit')).toHaveCount(8);
  await expect(dock.locator('.panel-content > .credit')).toContainText('UBG');
});

for (const locale of ['pl', 'en']) {
  test('Family 35 notes retain edition-qualified deep links in ' + locale, async ({ page }) => {
    // Matthew 1:1 has notes in both editions, including two in the Greek.
    await page.goto('/' + locale + '/Biblia/F35-GRC/Mt/');
    await page.locator('a[href="/' + locale + '/Biblia/F35-GRC/Mt/1/"]').click();
    const greek = page.locator('#v1 sup a[data-detail]');
    await expect(greek).toHaveCount(2);
    const verse = page.locator('#v1 .aligned');
    const original = await verse.textContent();
    await showLayers(page);
    await expect(verse.locator('.unit .gloss.code').first()).toBeVisible();
    expect(await verse.textContent()).toBe(original);
    await expect(greek).toHaveCount(2);
    const greekTarget = await greek.first().getAttribute('href');
    expect(greekTarget).toContain('#note-F35-GRC-1');
    await greek.first().click();
    await expect(page.locator('#dock [data-full]')).toHaveAttribute('href', greekTarget);
    await expect(page.locator('#dock')).toContainText('F35-GRC');
    await page.goto('/' + locale + '/Biblia/F35-ENG/Mt/');
    await page.locator('a[href="/' + locale + '/Biblia/F35-ENG/Mt/1/"]').click();
    const english = page.locator('#v1 sup a[data-detail]');
    await expect(english).toHaveCount(1);
    const englishTarget = await english.first().getAttribute('href');
    expect(englishTarget).toContain('#note-F35-ENG-1');
    await english.first().click();
    await expect(page.locator('#dock [data-full]')).toHaveAttribute('href', englishTarget);
    await expect(page.locator('#dock')).toContainText('There is no definite article.');
  });
}

