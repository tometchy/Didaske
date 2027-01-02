import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {comparator} = require('../../scripts/capture-paired-visuals.cjs');
const cases = require('../../scripts/paired-visual-cases.cjs');
const {PNG} = require('../../app/node_modules/playwright-core/lib/utilsBundle');
const compare = comparator();
const options = require('../visual/playwright.config.cjs').expect.toHaveScreenshot;
function screenshot(size=0){
  const png = new PNG({width:100,height:100});
  png.data.fill(255);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    png.data.fill(0,(y*100+x)*4,(y*100+x)*4+3);
  }
  return PNG.sync.write(png);
}
test('Paired comparison uses actual pinned screenshot comparator and normal tolerance',()=>{
  const base=screenshot();
  assert.equal(compare(base,base,options),null);
  assert.equal(compare(screenshot(1),base,options),null);
  const changed=compare(screenshot(20),base,options);
  const diff=changed.diff();
  assert.ok(Buffer.isBuffer(diff));
  assert.deepEqual(diff.subarray(0,8),base.subarray(0,8));
});
test('Capture inventory includes first chapter top/bottom and distinct state names',()=>{
  assert.equal(new Set(cases.map(c=>c[0])).size,cases.length);
  for(const name of ['first-chapter-next-top','first-chapter-next-bottom','chapter-idle','septuagint-catalog','septuagint-chapter','search-filters-focused','search-live-preview','search-strong-concordance','footnote-floating','reading-tabs','native-notes-sign-in','native-notes-connected']){
    assert.ok(cases.some(c=>c[0]===name),name);
  }
});
