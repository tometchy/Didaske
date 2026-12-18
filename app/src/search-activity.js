// Search state belongs to the navigation region, not to the database or app.
// A superseded request cannot release the controls of a newer request.
const active = new WeakMap();
const noop = () => {};

export function stopSearchActivity(root) {
  active.get(root)?.();
}

export function beginSearchActivity(root, message, accepts = () => true) {
  stopSearchActivity(root);
  if (!message) return noop;
  const doc = root.ownerDocument;
  let stack = doc.querySelector(".search-activity-stack");
  if (!stack) {
    stack = doc.createElement("div");
    stack.className = "search-activity-stack";
    doc.body.append(stack);
  }
  const status = doc.createElement("div");
  status.className = "search-activity";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const spinner = doc.createElement("span");
  spinner.className = "search-spinner";
  spinner.setAttribute("aria-hidden", "true");
  status.append(spinner, message);
  stack.append(status);
  const restore = [];
  const mark = (element, name, value) => {
    const previous = element.getAttribute(name);
    element.setAttribute(name, value);
    restore.push(() => previous === null ? element.removeAttribute(name) : element.setAttribute(name, previous));
  };
  for (const form of root.querySelectorAll("form.search")) {
    if (!accepts(form)) continue;
    mark(form, "data-search-pending", "");
    mark(form, "aria-busy", "true");
    for (const button of form.querySelectorAll('button:not([type]),button[type="submit"]')) {
      const disabled = button.disabled;
      button.disabled = true;
      const inlineSpinner = spinner.cloneNode();
      inlineSpinner.classList.add("search-button-spinner");
      button.append(inlineSpinner);
      restore.push(() => { inlineSpinner.remove(); button.disabled = disabled; });
    }
  }
  for (const link of root.querySelectorAll("[data-search-page]")) {
    if (!accepts(link)) continue;
    mark(link, "data-search-pending", "");
    mark(link, "aria-disabled", "true");
  }
  const observer = new MutationObserver(() => {
    if (!root.isConnected) finish();
  });
  function finish() {
    if (active.get(root) !== finish) return;
    active.delete(root);
    observer.disconnect();
    for (const undo of restore.reverse()) undo();
    status.remove();
    if (!stack.children.length) stack.remove();
  }
  active.set(root, finish);
  observer.observe(doc.body, {childList:true, subtree:true});
  return finish;
}
