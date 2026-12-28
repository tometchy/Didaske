// URLs are public reader locations only. A tab's navigation stack is independent
// of the browser's global history and retains its own scroll anchor.
const limit=100;
export function currentHistory(tab) {
  return tab.history?.[tab.historyIndex];
}
export function visitHistory(tab, snapshot, mode="push") {
  const prior=currentHistory(tab);
  if (!prior || mode==="push" && prior.url!==snapshot.url) {
    tab.history=(tab.history ?? []).slice(0,(tab.historyIndex ?? -1)+1);
    tab.history.push({...snapshot});
    if(tab.history.length>limit)tab.history.shift();
    tab.historyIndex=tab.history.length-1;
  } else {
    tab.history[tab.historyIndex]={...prior,...snapshot};
  }
}
export function historyTarget(tab,delta) {
  return tab.history?.[tab.historyIndex+delta];
}
export function restoreHistory(tab,index) {
  if(!Number.isInteger(index)||!tab.history?.[index])return false;
  tab.historyIndex=index;return true;
}
