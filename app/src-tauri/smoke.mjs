// Run under Xvfb with WebKitWebDriver on PATH. Exercise the actual installed WebView.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';

const binary = resolve(process.argv[2]);
const output = resolve(process.argv[3]);
const profile = await mkdtemp(join(tmpdir(), 'didaske-smoke-'));
const url = 'http://127.0.0.1:4459';
const driver = spawn('WebKitWebDriver', ['--host=127.0.0.1', '--port=4459'], {
  env: { ...process.env, TAURI_WEBVIEW_AUTOMATION: 'true', XDG_CONFIG_HOME: profile,
    XDG_DATA_HOME: join(profile, 'data'), XDG_CACHE_HOME: join(profile, 'cache') },
  stdio: ['ignore', 'inherit', 'inherit']
});
const stopped = once(driver, 'exit');
let session;
async function request(path, body, method = 'POST') {
  const response = await fetch(url + path, { method, signal: AbortSignal.timeout(125000),
    headers: { 'Content-Type':'application/json' }, body:body && JSON.stringify(body) });
  const { value } = await response.json();
  if (!response.ok || value?.error) {
    throw Object.assign(new Error(value?.message ?? JSON.stringify(value)), {code: value?.error});
  }
  return value;
}
async function execute(script, args = []) {
  return request('/session/' + session + '/execute/sync', { script, args });
}
async function until(read) {
  for (let attempt = 0; attempt < 240; attempt++) {
    if (await read()) return;
    await delay(250);
  }
  throw new Error('Timed out waiting for the native reader: ' + (session ? await execute('return document.documentElement.outerHTML.slice(0,3500)') : 'no session'));
}
async function waitForReader(paths, selector) {
  try {
    await until(async () => {
      try {
        return await execute(`
          const [paths, selector] = arguments;
          return paths.includes(location.pathname)
            && document.documentElement.lang === location.pathname.split('/')[1]
            && !!document.querySelector(selector);
        `, [paths, selector]);
      } catch (error) {
        // WebKit can discard the previous document while handling a navigation.
        if (error.code === 'no such frame' && /unload/i.test(error.message)) return false;
        throw error;
      }
    });
  } catch (error) {
    throw new Error('Expected reader path ' + paths.join(' or ') + ' and selector ' + selector + ': ' + error.message, {cause:error});
  }
}
async function follow(currentPath, targetPath) {
  const selector = '[data-pane=main] a[href="' + targetPath + '"]';
  await waitForReader([currentPath], selector);
  await execute('document.querySelector(arguments[0]).click()', [selector]);
}

async function checkReadingPanes(path) {
  await waitForReader([path], '#app [data-new-tab]');
  await execute("document.querySelector('[data-new-tab]').click()");
  await waitForReader([path], '[data-pane=main] #v16');
  const ubg = path.replace('/TNP/', '/UBG/');
  await execute(`document.querySelector('[data-pane=main] .edition-switcher a[href*="/UBG/"]').click()`);
  await waitForReader([ubg], '[data-pane=main] .edition-switcher summary');
  await execute("document.querySelector('[data-history=\"-1\"]').click()");
  await waitForReader([path], '#v16');
  await execute("document.querySelector('[data-history=\"1\"]').click()");
  await waitForReader([ubg], '[data-pane=main] .edition-switcher summary');
  await execute("document.querySelector('[data-tab=\"0\"]').click()");
  await waitForReader([path], '#v16 sup a');
  await execute("document.querySelector('#v16 sup a').click()");
  await waitForReader([path], '.pane-view[data-edge=bottom] #dock [data-full]');
  assert.equal(await execute("return document.querySelectorAll('.reading-pane').length"), 2);
  assert.equal(await execute("return [...document.querySelectorAll('.reading-pane')].every(p=>p.getBoundingClientRect().width>0)"),true);
  await execute(`document.querySelector('#dock [data-detail-size="1"]').click()`);
  await execute("document.querySelector('[data-tab=\"1\"]').click()");
  await waitForReader([ubg], '[data-pane=main] .edition-switcher summary');
  await until(() => execute("return !document.querySelector('[data-pane=main] .magnifier') && document.querySelectorAll('.magnifier').length === 1"));
  await execute("document.querySelector('[data-close-tab]').click()");
  await waitForReader([path], '#dock [data-close]');
  await execute(`
    document.querySelector('#dock [data-close]').click();
    document.querySelector('#v16 .verse-number').click();
    document.querySelector('[data-pane=main] [data-context-tools]').click();
    document.querySelector('dialog [data-continuous]').click();
  `);
  await waitForReader([path], '.passage[data-chapter="21"]');
  assert.equal(await execute("return document.querySelector('#v16 .verse-number').getAttribute('aria-pressed')"), "true");
  await execute("document.querySelector('[data-new-tab]').click()");
  await waitForReader([path], '[data-pane=main] #v16');
  assert.equal(await execute("return document.querySelector('[data-pane=main] [data-continuous]').checked"),false);
  await execute("document.querySelector('[data-close-tab]').click()");
  await waitForReader([path], '.passage[data-chapter="21"]');
  await execute(`
    document.querySelector('[data-clear-verses]').click();
    // Read into the next chapter before switching back to chapter mode.
    document.querySelector('#c4-v16').scrollIntoView({block:'center'});
    document.querySelector('[data-pane=main] [data-context-tools]').click();
    document.querySelector('dialog [data-continuous]').click();
  `);
  await waitForReader([path.replace(/3\/$/, '4/')], 'main .pager');
  assert.equal(await execute("return document.querySelectorAll('.passage').length"), 1);
  assert.equal(await execute("return document.querySelector('.passage').dataset.chapter"), '4');
}

async function checkLiterature(origin, locale) {
  const catalog = '/' + locale + '/Teksty/';
  const ignatius = catalog + 'ignatius/';
  const ephesians = '/' + locale + '/Ojcowie/Ignatius/Ef/';
  const home = '/' + locale + '/';
  const bible = home + 'Biblia/';
  const knowledge = home + 'Knowledge/';
  const menuSelector = 'header nav a[href="' + knowledge + '"]';
  await request('/session/' + session + '/url', {url: origin + home});
  // checkReadingPanes deliberately selects UBG, which is remembered across
  // languages. Polish defaults to UBG; English redirects from KJV to UBG.
  const books = locale === 'pl' ? home : bible + 'UBG/';
  const book = bible + 'UBG/J/';
  const john = book + '3/';
  await follow(books, book);
  await follow(book, john);
  await waitForReader([john], '#v16');
  const tnp = bible + 'TNP/J/3/';
  if (john !== tnp) {
    await execute("document.querySelector('.edition-switcher summary').click()");
    await follow(john, tnp);
  }
  await waitForReader([tnp], '#v16 sup a[data-detail][href*="#note-"]');
  await request('/session/' + session + '/url', {url: origin + home});
  await waitForReader([bible + 'TNP/'], menuSelector);
  const menuLabel = await execute('return document.querySelector(arguments[0]).textContent.trim()', [menuSelector]);
  assert.equal(menuLabel, locale === 'pl' ? 'Wiedza' : 'Knowledge');
  await execute('document.querySelector(arguments[0]).click()', [menuSelector]);
  await follow(knowledge, catalog);
  await waitForReader([catalog], '#main-content a[href="' + ignatius + '"]');
  assert.equal(await execute('return !!document.querySelector(arguments[0])', ['#main-content a[href="' + catalog + 'philo/"]']), true);
  const catalogImage = await request('/session/' + session + '/screenshot', undefined, 'GET');
  await writeFile(join(output, locale + '-literature.png'), Buffer.from(catalogImage, 'base64'));
  await follow(catalog, ignatius);
  await follow(ignatius, ephesians);
  const english = ignatius + 'Ef/perseus-eng1/';
  const lake = english + '0/';
  if (locale === 'pl') {
    await follow(ephesians, ephesians + '0/');
    await waitForReader([ephesians + '0/'], '#v1');
    assert.match(await execute("return document.querySelector('#v1').textContent"), /Θεοφόρος/);
    await execute("document.querySelector('.edition-switcher summary').click()");
    await follow(ephesians + '0/', lake);
  } else {
    await follow(english, lake);
  }
  await waitForReader([lake], '#s-1 [lang=en]');
  assert.match(await execute("return document.querySelector('#s-1').textContent"), /Theophorus/);

  await request('/session/' + session + '/url', {url: origin + catalog});
  const filter = catalog + 'filters/non-christian/';
  const philo = catalog + 'philo/';
  const creation = philo + 'tlg001/';
  await follow(catalog, filter);
  await follow(filter, philo);
  await follow(philo, creation);
  const greek = creation + '1st1K-grc1/1-25/';
  const division = locale === 'pl' ? greek : creation + '1st1K-eng1/1-25/';
  await follow(creation, greek);
  if (division !== greek) {
    await waitForReader([greek], '#s-24');
    await execute("document.querySelector('.edition-switcher summary').click()");
    await follow(greek, division);
  }
  await waitForReader([division], '#s-24');
  const section = await execute("return document.querySelector('#s-24 span[lang]').textContent");
  assert.match(section, locale === 'pl' ? /γυμνοτέροις/ : /more undisguised terms/);
}

try {
  await mkdir(output, {recursive:true});
  await until(() => fetch(url + '/status').then(r => r.ok, () => false));
  ({sessionId: session} = await request('/session', {capabilities:{alwaysMatch:{
    'webkitgtk:browserOptions':{binary}
  }}}));
  await waitForReader(['/pl/', '/en/'], '.testament .books a');
  assert.equal(await execute("return typeof window.__TAURI__?.core.invoke"), 'function');
  await request('/session/' + session + '/timeouts', { script:120000 });
  const auth = await request('/session/' + session + '/execute/async', {
    script: "const done=arguments[0]; window.__TAURI__.core.invoke('github_status').then(done,e=>done({error:String(e)}))", args:[]
  });
  assert.equal(typeof auth.configured, 'boolean');
  assert.equal(auth.user, null);
  const origin = await execute('return location.origin');
  for (const [locale, label] of [['pl','Otwórz pełną stronę'],['en','Open full page']]) {
    const path = '/' + locale + '/Biblia/TNP/J/3/';
    const selector = '#v16 a[data-detail][href^="/' + locale + '/Biblia/Werset/J/3/16/#note-"]';
    await request('/session/' + session + '/url', {url: origin + path});
    await waitForReader([path], selector);
    const diagnostics = await request('/session/' + session + '/execute/async', {
      script: "const done=arguments[0]; window.__TAURI__.core.invoke('read_public',{name:'translations',params:[]}).then(rows=>done(rows.map(row=>row.source_id)),e=>done({error:String(e)}))", args:[]
    });
    for (const id of ['TNP', 'UBG', 'KJV', 'TR']) assert.ok(diagnostics.includes(id), JSON.stringify(diagnostics));
    await execute('document.querySelector(arguments[0]).click()', [selector]);
    await until(() => execute("return !!document.querySelector('#dock a[data-full]')"));
    assert.equal(await execute("return document.querySelector('#dock a[data-full]').getAttribute('aria-label')"), label);
    const screenshot = await request('/session/' + session + '/screenshot', undefined, 'GET');
    await writeFile(join(output, locale + '-footnote.png'), Buffer.from(screenshot, 'base64'));
    await execute("document.querySelector('#dock [data-undock]').click()");
    await waitForReader([path], '#detail-modal[open] [data-close]');
    await execute("document.querySelector('#detail-modal [data-edge-select]').value='bottom'; document.querySelector('#detail-modal [data-edge-select]').dispatchEvent(new Event('change',{bubbles:true}))");
    await waitForReader([path], '#dock [data-close]');
    await execute("document.querySelector('#dock [data-close]').click()");
    await until(() => execute("return !document.querySelector('#detail-modal')"));
    await checkReadingPanes(path);
    await checkLiterature(origin, locale);
    const showSuggestions = await execute(`
      document.querySelector('[data-open-search]').click();
      const input = document.querySelector('dialog input[name=q]');
      const suggestions = input.form.querySelector('.search-suggestions');
      const chips = input.form.querySelectorAll('.search-filter-chip');
      const row = input.closest('.search-input-row');
      if (document.activeElement!==input || !chips.length || !suggestions?.getClientRects().length ||
          !Array.from(chips).every(chip=>row.contains(chip) && chip.getClientRects().length)) return false;
      const before = row.getBoundingClientRect().height;
      document.querySelector('dialog .all-search-results').focus();
      return suggestions.getClientRects().length>0 && row.getBoundingClientRect().height===before &&
        Array.from(chips).every(chip=>row.contains(chip) && chip.getClientRects().length);
    `);
    assert.equal(showSuggestions, true);
    await execute(`
      const form = document.querySelector('dialog form.search');
      form.elements.q.value = 'translation:TR book:J lang:grc λόγος AND θεός';
      form.requestSubmit();
    `);
    await waitForReader(['/' + locale + '/Search/'], '.hits a[href*="/Biblia/TR/J/"]');
    assert.equal(await execute(`
      const form = document.querySelector('main form.search');
      return form?.elements.q.value==='λόγος AND θεός' &&
        ['translation','book','lang'].every(key=>!!form.querySelector('.search-input-row [data-filter="'+key+'"]'));
    `), true);
    const greek = '/' + locale + '/Biblia/TR/J/1/';
    await request('/session/' + session + '/url', {url:origin + greek});
    await waitForReader([greek], '#v5 .token');
    await execute("document.querySelector('#v5 .token:last-of-type').click()");
    const root = '#dock a[href="/' + locale + '/Dictionary/family/lab/"][data-detail]';
    await waitForReader([greek], root);
    await execute('document.querySelector(arguments[0]).click()', [root]);
    await waitForReader([greek], '#dock .family-list a[href*="/Werset/Mt/1/20/#word-18"]');
    await execute("document.querySelector('#dock [data-close]').click()");
  }
  const last = '/en/Biblia/TNP/J/3/';
  await request('/session/' + session + '/url', {url:origin + last});
  await waitForReader([last], '#v16 sup a');
  await execute("document.querySelector('[data-new-tab]').click()");
  await waitForReader([last], '[data-close-tab]');
  await execute("document.querySelector('#v16 sup a').click()");
  await waitForReader([last], '#dock [data-full]');
  await execute(`document.querySelector('#dock [data-edge-select]').value='right';
    document.querySelector('#dock [data-edge-select]').dispatchEvent(new Event('change',{bubbles:true}));`);
  await waitForReader([last], '.pane-view[data-edge=right] #dock [data-full]');
  await execute("document.querySelector('#v16').scrollIntoView({block:'center'})");
  await until(() => execute(`
    const state = JSON.parse(localStorage.getItem('didaske-workspace-v1'));
    const active = state?.tabs.find(tab=>tab.id===state.active);
    const region = document.querySelector('[data-pane=main] .reading-pane-body');
    return state?.tabs.length === 2 && active?.edge === 'right' &&
      active.anchor?.pixels > 0 && Math.abs(region.scrollTop - active.anchor.pixels) < 3;
  `));
  const savedPosition = await execute(`
    const region = document.querySelector('[data-pane=main] .reading-pane-body');
    return document.querySelector('#v16').getBoundingClientRect().top - region.getBoundingClientRect().top;
  `);
  // Close the installed application, then create a fresh session in the
  // same isolated WebKit profile. No history or sessionStorage is reused.
  await request('/session/' + session, undefined, 'DELETE');
  session = undefined;
  ({sessionId: session} = await request('/session', {capabilities:{alwaysMatch:{
    'webkitgtk:browserOptions':{binary}
  }}}));
  await waitForReader([last], '.pane-view[data-edge=right] #dock [data-full]');
  assert.equal(await execute("return document.querySelectorAll('[role=tab]').length"),2);
  assert.equal(await execute("return document.querySelector('[data-tab=\"1\"]').getAttribute('aria-selected')"),"true");
  assert.equal(await execute(`
    const verse = document.querySelector('#v16').getBoundingClientRect();
    const region = document.querySelector('[data-pane=main] .reading-pane-body').getBoundingClientRect();
    return verse.bottom > region.top && verse.top < region.bottom;
  `),true);
  assert.ok(Math.abs((await execute(`
    const region = document.querySelector('[data-pane=main] .reading-pane-body');
    return document.querySelector('#v16').getBoundingClientRect().top - region.getBoundingClientRect().top;
  `))-savedPosition) < 12, 'Restored reading position after a fresh WebKit session');
  console.log('Verified offline Bible startup, chapter and footnote, Greek word families, independent reading tabs, Ignatius and Philo readings, and scoped Greek search in PL and EN.');
} finally {
  if (session) await request('/session/' + session, undefined, 'DELETE').catch(() => {});
  driver.kill();
  await stopped;
  // The WebKit GPU process can finish writing Mesa's cache after the driver exits.
  await rm(profile, {recursive:true, force:true, maxRetries:5, retryDelay:200});
}
