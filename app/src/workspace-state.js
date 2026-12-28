import { parseRoute } from "./routes.js";

export const workspaceKey = "didaske-workspace-v1";
export const legacyKey = "didaske-reading-panes";
export const newTab = url => ({id:crypto.randomUUID(),url});
const edges = ["left","right","top","bottom","floating"];

function validUrl(url) {
  try {
    return typeof url === "string" && url.startsWith("/") && !url.startsWith("//") && !!parseRoute(url);
  } catch { return false; }
}

function normalize(entry) {
  if (!entry || !validUrl(entry.url)) return null;
  const result = {...entry, id:typeof entry.id === "string" ? entry.id : crypto.randomUUID()};
  if (!validUrl(result.detail)) delete result.detail;
  if (!edges.includes(result.edge)) delete result.edge;
  if (result.anchor && (!Number.isFinite(result.anchor.pixels) || !Number.isFinite(result.anchor.offset) && result.anchor.id)) delete result.anchor;
  if (!Number.isFinite(result.scroll)) delete result.scroll;
  if(Array.isArray(entry.history)) {
    const valid=entry.history.filter(item=>item && validUrl(item.url)).slice(-100);
    if(valid.length) {
      result.history=valid.map(item=>({
        url:item.url,
        ...(Number.isFinite(item.scroll)?{scroll:item.scroll}:{}),
        ...(item.anchor && Number.isFinite(item.anchor.pixels) && (!item.anchor.id || Number.isFinite(item.anchor.offset))?{anchor:item.anchor}:{})
      }));
      const original=entry.history[entry.historyIndex];
      result.historyIndex=Math.max(0,valid.lastIndexOf(original));
    } else {delete result.history;delete result.historyIndex;}
  } else {delete result.history;delete result.historyIndex;}

  return result;
}

// Preserve every old reading tab as a visible column, with the primary
// pane's previously selected tab active.
export function readWorkspace(storage, legacyStorage = storage) {
  try {
    const saved = JSON.parse(storage.getItem(workspaceKey));
    if (saved?.tabs?.length) {
      const tabs = saved.tabs.map(normalize).filter(Boolean);
      if (tabs.length) return {tabs,index:Math.max(0,tabs.findIndex(tab=>tab.id===saved.active))};
    }
    const rows = JSON.parse(legacyStorage.getItem(legacyKey));
    if (Array.isArray(rows)) {
      const panes = rows.flat();
      const primary = panes.find(pane=>pane.id==="main");
      const active = primary?.tabs?.[primary.index]?.id;
      const tabs = panes.filter(pane=>!pane.detail).flatMap(pane=>pane.tabs ?? [{...newTab(pane.url),scroll:pane.scroll,anchor:pane.anchor}]).map(normalize).filter(Boolean);
      if (tabs.length) {
        const index = Math.max(0,tabs.findIndex(tab=>tab.id===active));
        const legacyDetail = panes.find(pane=>pane.detail);
        if (!tabs[index].detail && validUrl(legacyDetail?.url)) tabs[index].detail = legacyDetail.url;
        return {tabs,index};
      }
    }
  } catch { /* Corrupt or unavailable storage must not block reading. */ }
  return {tabs:[newTab()],index:0};
}

export function writeWorkspace(storage, workspace) {
  try {
    storage.setItem(workspaceKey,JSON.stringify({tabs:workspace.tabs,active:workspace.tabs[workspace.index].id}));
  } catch { /* The reader can run without persistent storage. */ }
}
