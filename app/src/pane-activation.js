export function bindPaneActivation(row,document,activateTarget) {
  // Selection owns navigation and rewrites pane IDs and shared chrome. Native
  // focus restoration (including dialog close and WebView layout changes)
  // must not feed back into selection. Only a fresh user gesture may switch.
  row.addEventListener("pointerdown",event=>activateTarget(event.target));
  // Keyboard/assistive-technology clicks may arrive without pointerdown.
  row.addEventListener("click",event=>activateTarget(event.target),true);
  let tabTraversal=null;
  document.addEventListener("keydown",event=>{
    if (!event.isTrusted || event.key!=="Tab" || event.ctrlKey || event.altKey || event.metaKey) return;
    const traversal=tabTraversal={};
    // Tab's default focus transfer happens in this event turn. Do not retain
    // permission for delayed focus restoration or a prevented Tab.
    setTimeout(()=>{if(tabTraversal===traversal)tabTraversal=null;},0);
  },true);
  document.addEventListener("pointerdown",()=>{tabTraversal=null;},true);
  document.addEventListener("focusin",event=>{
    if (!tabTraversal) return;
    tabTraversal=null; // Consume before activating; activation may itself focus.
    if (row.contains(event.target)) activateTarget(event.target);
  },true);
  row.addEventListener("keydown",event=>{
    if (!event.isTrusted || event.key==="Tab" || event.ctrlKey || event.altKey || event.metaKey ||
        ["Shift","Control","Alt","Meta"].includes(event.key)) return;
    activateTarget(event.target);
  },true);
}
