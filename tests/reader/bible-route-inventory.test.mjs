import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {comparisonRoutesSql,chapterRoutesSql} from '../../app/scripts/bible-route-inventory.js';

test('Comparison measurement excludes LXX while native chapter measurement includes it',()=>{
  const db=new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE books(book_id TEXT,abbr TEXT);
      CREATE TABLE verses(source_id TEXT,book_id TEXT,chapter INTEGER,verse INTEGER);
      INSERT INTO books VALUES ('John','J'),('Matthew','Mt'),('LXX-GEN','LXX-Rdz');
      INSERT INTO verses VALUES ('TNP','John',1,1),('UBG','John',1,1),
        ('UBG','John',5,1),('TNP','Matthew',1,20),('TNP','Matthew',1,21),
        ('LXX','LXX-GEN',1,1),('LXX','LXX-GEN',1,2);
    `);
    const refs=sample=>db.prepare(comparisonRoutesSql(sample)).all().map(r=>[r.book,r.chapter,r.verse]);
    assert.deepEqual(refs(false),[['J',1,1],['J',5,1],['Mt',1,20],['Mt',1,21]]);
    assert.deepEqual(refs(true),[['J',1,1],['Mt',1,20]]);
    assert.deepEqual(db.prepare(chapterRoutesSql).all().filter(r=>r.source==='LXX').map(r=>[r.book,r.chapter]),[['LXX-Rdz',1]]);
  } finally { db.close(); }
});
