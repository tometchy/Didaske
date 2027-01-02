// Read-only CI capture. No baseline is written and intended differences do not
// fail this job. An incomplete/unstable capture or comparator error does.
const fs = require('node:fs/promises');
const path = require('node:path');
const cases = require('./paired-visual-cases.cjs');

const config = () => require('../tests/visual/playwright.config.cjs');
function comparator(core = require('../app/node_modules/playwright-core/lib/coreBundle').utils) {
  // Playwright 1.66.1 exports the exact matcher comparator in coreBundle.utils
  // (not the older lib/utils module); its diff is now encoded lazily.
  // Fail closed on incompatible upgrades, never substitute another algorithm.
  return core.getComparator('image/png');
}
async function stableScreenshot(page, compare) {
  await page.evaluate(() => document.fonts.ready);
  let previous;
  for (let i=0; i<10; i++) {
    const next = await page.screenshot({animations:'disabled', caret:'hide', scale:'css', timeout:15000});
    if (previous && !compare(next,previous,{maxDiffPixelRatio:0})) return next;
    previous=next;
    await page.waitForTimeout(150);
  }
  throw new Error('View did not settle into a stable screenshot');
}
async function capture(browser, origin, project, locale, scenario, compare, side) {
  const {viewport,isMobile=false,hasTouch=false} = project.use;
  const context = await browser.newContext({viewport,isMobile,hasTouch,locale:'en-US',reducedMotion:'reduce',deviceScaleFactor:1,serviceWorkers:'block'});
  try {
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === origin || ['blob:','data:'].includes(url.protocol) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    const [name,route,prepare,initialize] = scenario;
    if (initialize) await initialize(page);
    const response = await page.goto(origin+'/'+locale+route,{waitUntil:'domcontentloaded'});
    if (!response?.ok()) throw Error('Route unavailable: '+name+' '+response?.status());
    await page.locator('.reading-pane-body #main-content').waitFor({state:'visible',timeout:45000});
    if (prepare) await prepare(page, {side});
    await page.locator('#reading-error').waitFor({state:'hidden',timeout:15000});
    return await stableScreenshot(page,compare);
  } finally { await context.close(); }
}
async function run() {
  const {chromium} = require('../app/node_modules/playwright');
  const compare = comparator();
  const cfg = config();
  const options = cfg.expect.toHaveScreenshot;
  // Same maximum ratio, pixel threshold and comparator as the normal suite.
  if (!Number.isFinite(options.maxDiffPixelRatio)) throw Error('Missing shared visual tolerance');
  const base = process.env.PAIRED_BASE_URL, head=process.env.PAIRED_HEAD_URL;
  for (const url of [base,head]) {
    if (!/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(url)) throw Error('Only isolated loopback builds are permitted');
  }
  const output = path.resolve(process.argv[2]);
  await fs.mkdir(output,{recursive:true});
  const manifest={version:1,base:process.env.PAIRED_BASE_SHA,head:process.env.PAIRED_HEAD_SHA,
    integrated:process.env.PAIRED_INTEGRATED_SHA,run:Number(process.env.GITHUB_RUN_ID),attempt:Number(process.env.GITHUB_RUN_ATTEMPT),
    tolerance:options.maxDiffPixelRatio,cases:[]};
  const browser=await chromium.launch();
  try {
    for (const project of cfg.projects) for (const locale of ['pl','en']) for (const scenario of cases) {
      const name=locale+'-'+scenario[0];
      console.log(project.name,name);
      const before=await capture(browser,base,project,locale,scenario,compare,'base');
      const after=await capture(browser,head,project,locale,scenario,compare,'head');
      const result=compare(after,before,options);
      manifest.cases.push({project:project.name,name,changed:!!result});
      if (!result) continue;
      const diff = result.diff?.();
      if (!Buffer.isBuffer(diff)) throw Error('Missing original Playwright diff: '+name);
      const folder=path.join(output,'pairs',project.name,name);
      await fs.mkdir(folder,{recursive:true});
      await Promise.all([['before',before],['after',after],['diff',diff]].map(([key,data])=>fs.writeFile(path.join(folder,key+'.png'),data)));
    }
  } finally { await browser.close(); }
  // Manifest written only after every scenario has completed, including zero diffs.
  await fs.writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log(`Captured ${manifest.cases.length} pairs; ${manifest.cases.filter(c=>c.changed).length} above tolerance.`);
}
module.exports={comparator};
if(require.main===module) run().catch(error=>{console.error(error);process.exitCode=1;});
