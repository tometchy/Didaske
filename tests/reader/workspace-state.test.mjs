import test from 'node:test';
import assert from 'node:assert/strict';
import { readWorkspace, writeWorkspace, workspaceKey, legacyKey } from '../../app/src/workspace-state.js';

const storage = () => {
  const values = new Map();
  return {getItem:key=>values.get(key) ?? null,setItem:(key,value)=>values.set(key,value)};
};
const chapter = '/pl/Biblia/TNP/J/3/';
const note = '/pl/Biblia/Werset/J/3/16/#note-1';

test('Cold workspace restore retains the active tab, URLs, position and each magnifier', () => {
  const local = storage();
  const tabs = [
    {id:'first',url:chapter,edge:'bottom',detail:note,continuous:true,anchor:{id:'v16',pixels:900,offset:10},scroll:900,sizes:{vertical:45}},
    {id:'second',url:'/en/Dictionary/',edge:'right',sizes:{horizontal:30}},
    {id:'third',url:'/pl/Biblia/TR/J/1/',edge:'floating',sizes:{floating:{width:65,height:40}},detail:'/pl/Biblia/Werset/J/1/1/#word-1'}
  ];
  writeWorkspace(local,{tabs,index:2});
  assert.deepEqual(readWorkspace(local),{tabs,index:2});
});
test('Legacy split panes become ordered tabs without losing the primary selection', () => {
  const session=storage();
  session.setItem(legacyKey,JSON.stringify([[{id:'main',index:1,tabs:[
    {id:'a',url:chapter},{id:'b',url:chapter,edge:'right',detail:note}
  ]},{id:'side',index:0,tabs:[{id:'c',url:'/pl/Teksty/'}]}]]));
  const result=readWorkspace(storage(),session);
  assert.equal(result.index,1);
  assert.deepEqual(result.tabs.map(tab=>tab.id),['a','b','c']);
  assert.equal(result.tabs[1].detail,note);
});
test('Corrupt state and external routes do not prevent startup', () => {
  const local=storage();
  local.setItem(workspaceKey,'{');
  assert.equal(readWorkspace(local).tabs.length,1);
  local.setItem(workspaceKey,JSON.stringify({tabs:[{id:'unsafe',url:'//elsewhere.invalid/pl/'},{id:'safe',url:chapter,detail:'bad'}]}));
  const {tabs,index}=readWorkspace(local);
  assert.equal(index,0);
  assert.deepEqual(tabs,[{id:'safe',url:chapter}]);
});
