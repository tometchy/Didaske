import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const cases=require('../../scripts/paired-visual-cases.cjs');

for (const name of ['septuagint-catalog','septuagint-chapter']) {
  test(name+' permits a missing LXX option only on base',async()=>{
    const page={locator(selector) {
      return {
        click: async()=>assert.equal(selector,'.edition-switcher summary'),
        count: async()=>0,
        waitFor: async()=>{throw Error('Missing LXX option');}
      };
    }};
    const prepare=cases.find(c=>c[0]===name)[2];
    await prepare(page,{side:'base'});
    await assert.rejects(prepare(page,{side:'head'}),/Missing LXX option/);
  });
}
