import config from "./app-config.json" with { type: "json" };
import { esc, section } from "./views/html.js";
import { catalog } from "./i18n/index.js";

const releases = "https://github.com/" + config.repository + "/releases";
const channels = [
  ["windows", [
    ["Didaske-windows-x86_64-setup.exe", "Windows x86-64 (.exe)", true],
    ["Didaske-windows-aarch64-preview.exe", "Windows ARM64 (.exe, preview)", false]
  ]],
  ["linux", [
    ["Didaske-linux-x86_64.AppImage", "Linux x86-64 (AppImage)", true],
    ["Didaske-linux-aarch64.AppImage", "Linux ARM64 (AppImage)", true],
    ["Didaske-linux-x86_64.flatpak", "Linux x86-64 (Flatpak, dev)", false],
    ["Didaske-linux-aarch64.flatpak", "Linux ARM64 (Flatpak, dev)", false]
  ]],
  ["android", [["Didaske-android-arm64.apk", "Android ARM64 (APK)", false]]],
  ["ios", []]
];


export function releaseDownloads(release) {
  const result = {};
  if (!release || release.draft !== false || release.prerelease !== false ||
      !/^v0\.1\.(0|[1-9]\d*)$/.test(release.tag_name) || !Array.isArray(release.assets)) return result;
  const valid = asset => asset?.state === "uploaded" &&
    Number.isSafeInteger(asset.size) && asset.size > 0 &&
    /^sha256:[a-f0-9]{64}$/.test(asset.digest) &&
    asset.browser_download_url === releases + "/download/" + release.tag_name + "/" + asset.name;
  const assets = new Map(release.assets.filter(valid).map(asset => [asset.name, asset]));
  for (const [, entries] of channels) {
    for (const [name, , signed] of entries) {
      if (!assets.has(name)) continue;
      if (signed && (!assets.has(name + ".sig") || !assets.has("desktop-update.json"))) continue;
      result[name] = assets.get(name).browser_download_url;
    }
  }
  return result;
}

export function downloadsView(locale) {
  const t = catalog[locale], d = t.downloads;
  const anchor = (url, label) => '<a href="' + esc(url) + '">' + esc(label) + '</a>';
  const items = channels.map(([platform, entries]) => section(d[platform].title,
    (entries.length ? '<ul>' + entries.map(([name, label]) =>
      '<li data-release-asset="' + esc(name) + '"><span>' + esc(label) + '</span> — <span data-asset-state>' +
      esc(d.notListed) + '</span></li>').join("") + '</ul>' : "") +
    '<p>' + esc(d[platform].instructions) + '</p>' +
    (platform === "linux" ? '<p>' + esc(d.flatpak) + '</p><p>' + anchor("https://github.com/" + config.repository + "/actions/workflows/native.yml", d.testBuilds) + '</p>' : "") +
    (platform === "android" || platform === "ios" ? '<p>' + anchor("https://github.com/" + config.repository + "/actions/workflows/mobile.yml", d.testBuilds) + '</p>' : "")
  )).join("");
  return '<p>' + esc(t.appBody) + '</p><div data-downloads><p data-release-status aria-live="polite">' +
    esc(d.checkOnWeb) + '</p><p>' + anchor(releases, d.allReleases) + '</p>' + items + '</div>';
}

export async function mountDownloads(root, locale, request = fetch) {
  const downloads = root.querySelector("[data-downloads]");
  if (!downloads) return;
  const d = catalog[locale].downloads, status = downloads.querySelector("[data-release-status]");
  status.textContent = d.checking;
  try {
    const response = await request("https://api.github.com/repos/" + config.repository + "/releases/latest",
      {credentials: "omit", headers: {Accept: "application/vnd.github+json"}});
    if (response.status === 404) { status.textContent = d.noRelease; return; }
    if (!response.ok) throw new Error("Release lookup failed");
    const release = await response.json(), assets = releaseDownloads(release);
    status.textContent = Object.keys(assets).length ? d.latest + " " + release.tag_name : d.noPackages;
    for (const row of downloads.querySelectorAll("[data-release-asset]")) {
      const url = assets[row.dataset.releaseAsset];
      const state = row.querySelector("[data-asset-state]");
      if (!state) continue;
      if (!url) { state.textContent = d.notAvailable; continue; }
      const link = row.ownerDocument.createElement("a");
      link.href = url;
      link.textContent = d.download;
      link.setAttribute("aria-label", d.download + " " + row.querySelector("span").textContent);
      state.replaceWith(link);
    }
  } catch {
    status.textContent = d.lookupFailed;
  }
}
