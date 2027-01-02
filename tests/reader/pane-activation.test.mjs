import test from 'node:test';
import assert from 'node:assert/strict';
import { bindPaneActivation } from '../../app/src/pane-activation.js';

function fixture() {
  const events=()=>{
    const listeners=new Map();
    return {
      addEventListener(type,callback) {listeners.set(type,callback);},
      dispatch(type,event) {listeners.get(type)?.(event);}
    };
  };
  const left={},right={},outside={};
  const document=events(),row={...events(),contains:target=>target===left||target===right};
  let active=left;
  const changes=[];
  bindPaneActivation(row,document,target=>{
    if(active!==target){active=target;changes.push(target);}
  });
  const pointer=target=>{
    document.dispatch('pointerdown',{target});
    row.dispatch('pointerdown',{target});
  };
  const focus=target=>document.dispatch('focusin',{target,isTrusted:true});
  const tab=()=>document.dispatch('keydown',{key:'Tab',isTrusted:true});
  return {left,right,outside,row,document,changes,pointer,focus,tab};
}

test('Focus restoration cannot switch split panes after a touch or mouse action',()=>{
  const {left,right,changes,pointer,focus}=fixture();
  pointer(right);
  for(let i=0;i<20;i++){focus(left);focus(right);}
  assert.deepEqual(changes,[right]);
  pointer(left);
  for(let i=0;i<20;i++){focus(right);focus(left);}
  assert.deepEqual(changes,[right,left]);
});

test('Keyboard traversal activates the focused pane once; keyboard and assistive clicks remain usable',()=>{
  const {left,right,changes,focus,tab,row}=fixture();
  tab();focus(right);focus(left);focus(right);
  assert.deepEqual(changes,[right]);
  row.dispatch('keydown',{target:left,key:'Enter',isTrusted:true});
  row.dispatch('click',{target:right});
  assert.deepEqual(changes,[right,left,right]);
});

test('A Tab gesture is consumed outside the panes, expired, or cancelled by pointer input',async()=>{
  const {left,right,outside,changes,focus,tab,pointer,document}=fixture();
  tab();focus(outside);focus(right);
  tab();await new Promise(resolve=>setTimeout(resolve,0));focus(right);
  tab();pointer(left);focus(right);
  document.dispatch('keydown',{key:'Tab',isTrusted:false});focus(right);
  assert.deepEqual(changes,[]);
  tab();focus(right);
  assert.deepEqual(changes,[right]);
});
