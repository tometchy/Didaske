import { catalog } from "./i18n/index.js";

const invoke = (command, args) => window.__TAURI__.core.invoke(command, args);
let enabled, available, dismissed, checking, installing, checkedAt = 0;
let locale, application, outcome;

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function button(text, action) {
  const node = element("button", text);
  node.type = "button";
  node.onclick = action;
  return node;
}

function render() {
  const t = catalog[locale].updates;
  document.querySelector("#desktop-update-notice")?.remove();
  document.querySelector("#desktop-update-settings")?.remove();
  let actions;
  if (available) {
    const size = new Intl.NumberFormat(locale, { style: "unit", unit: "megabyte", maximumFractionDigits: 1 })
      .format(available.bytes / 1_000_000);
    const description = t.available.replace("{current}", available.currentVersion)
      .replace("{version}", available.version).replace("{size}", size);
    actions = () => {
      const installButton = button(t.install, install);
      installButton.disabled = Boolean(installing || checking);
      return [element("p", description), installButton];
    };
  }
  if (available && available.version !== dismissed && !installing) {
    const notice = document.createElement("aside");
    notice.id = "desktop-update-notice";
    notice.setAttribute("aria-label", t.title);
    const [description, installButton] = actions();
    description.setAttribute("role", "status");
    notice.append(description, installButton, button(t.later, () => {
      dismissed = available.version;
      render();
    }));
    if (outcome) notice.append(message(t[outcome]));
    document.body.append(notice);
  }
  if (application?.isConnected) {
    const settings = document.createElement("section");
    settings.id = "desktop-update-settings";
    const checkButton = button(t.check, () => check(true));
    checkButton.disabled = Boolean(checking || installing);
    settings.append(element("h2", t.title), checkButton);
    if (actions) settings.append(...actions());
    if (outcome) settings.append(message(t[outcome]));
    (application.querySelector("[data-body]") ?? application).append(settings);
  }
}

function message(text) {
  const status = element("p", text);
  status.setAttribute("role", "status");
  return status;
}

async function check(manual = false) {
  if (checking || installing || (!manual && Date.now() - checkedAt < 15 * 60_000)) return;
  checking = true;
  if (manual) {
    dismissed = undefined;
    outcome = "checking";
    render();
  }
  try {
    available = await invoke("check_desktop_update");
    checkedAt = Date.now();
    outcome = manual && !available ? "current" : undefined;
  } catch {
    // Retry an offline check in a minute while the reader is open.
    checkedAt = Date.now() - 14 * 60_000;
    available = undefined;
    outcome = manual ? "checkFailed" : undefined;
  } finally {
    checking = false;
    render();
  }
}

async function install(event) {
  if (!available || checking || installing) return;
  const t = catalog[locale].updates;
  if (!window.dispatchEvent(new Event("didaske:prepare-update", { cancelable: true }))) {
    outcome = "saveFirst";
    render();
    return;
  }
  const dialog = document.createElement("dialog");
  dialog.className = "detail-panel";
  dialog.setAttribute("aria-label", t.title);
  dialog.addEventListener("cancel", event => event.preventDefault());
  dialog.append(message(t.installing));
  document.body.append(dialog);
  dialog.showModal();
  installing = true;
  try {
    await invoke("install_desktop_update", { version: available.version });
  } catch {
    dialog.remove();
    installing = false;
    outcome = "installFailed";
    render();
    const settings = event.target.closest("#desktop-update-settings");
    const container = settings ? "#desktop-update-settings" : "#desktop-update-notice";
    document.querySelector(container + " button")?.focus();
  }
}

export function mountDesktopUpdater(language, applicationPage) {
  locale = language;
  application = applicationPage;
  enabled ??= invoke("desktop_update_channel").then(channel => {
    if (!channel) return false;
    window.addEventListener("focus", () => check());
    window.addEventListener("online", () => check());
    setInterval(() => {
      if (!document.hidden) check();
    }, 60_000);
    check();
    return true;
  }).catch(() => false);
  void enabled.then(channel => { if (channel) render(); });
}
