const {test, expect} = require('../../app/node_modules/@playwright/test');
const path = require('node:path');
const {app: {security: {csp}}} = require('../../app/src-tauri/tauri.conf.json');

test('Startup shell shows only the centered Didaske logo before the reader loads', async ({page}, testInfo) => {
  // The static site replaces index.html with a locale redirect. Serve the
  // actual native/dev entry HTML instead, with its native CSP and the
  // public assets from the fresh Vite build. Hold the reader module back.
  await page.route('**/startup-shell-test.html', route => route.fulfill({
    path: path.resolve(__dirname, '../../app/index.html'),
    contentType: 'text/html',
    headers: {'Content-Security-Policy': csp}
  }));
  await page.route('**/src/main.js', route => route.fulfill({
    contentType: 'text/javascript',
    body: ''
  }));

  await page.goto('/startup-shell-test.html');
  const splash = page.locator('#app > main');
  const logo = splash.getByRole('img', {name: 'Didaske'});
  await expect(splash).toHaveText('');
  await expect(splash.locator(':scope > *')).toHaveCount(1);
  await expect(logo).toBeVisible();
  await expect(logo).toHaveAttribute('src', '/favicon.svg');
  await expect.poll(() => logo.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  const viewport = page.viewportSize();
  const box = await logo.boundingBox();
  expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(1);
  expect(Math.abs(box.y + box.height / 2 - viewport.height / 2)).toBeLessThan(1);
  expect(box.width).toBeCloseTo(box.height);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(viewport.height);
  await page.screenshot({path: testInfo.outputPath('startup-logo-only.png'), animations: 'disabled'});

  // The real reader prepends an error and retry button if startup fails.
  await page.evaluate(() => {
    const error = document.createElement('div');
    error.id = 'reading-error';
    error.setAttribute('role', 'alert');
    const retry = document.createElement('button');
    retry.dataset.retry = '';
    retry.textContent = 'Retry';
    error.append(retry);
    document.getElementById('app').prepend(error);
  });
  await expect(splash).toBeHidden();
  await expect(page.getByRole('button', {name: 'Retry'})).toBeVisible();
});
