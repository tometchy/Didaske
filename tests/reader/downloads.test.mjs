import test from "node:test";
import assert from "node:assert/strict";
import { downloadsView, releaseDownloads } from "../../app/src/downloads.js";
const repo = "https://github.com/tometchy/Didaske/releases";
const asset = name => ({name, state:"uploaded", size:42, digest:"sha256:"+"a".repeat(64), browser_download_url:repo+"/download/v0.1.42/"+name});
const release = assets => ({tag_name:"v0.1.42", draft:false, prerelease:false, assets});
const linux = "Didaske-linux-aarch64.AppImage", android = "Didaske-android-arm64.apk", flatpak = "Didaske-linux-aarch64.flatpak";

test("Only recognized assets in a stable release get direct links", () => {
  const result = releaseDownloads(release([asset(linux),asset(linux+".sig"),asset("desktop-update.json"),asset(android),asset(flatpak),asset("other.exe")]));
  assert.deepEqual(result,{[linux]:asset(linux).browser_download_url,[android]:asset(android).browser_download_url,[flatpak]:asset(flatpak).browser_download_url});
  assert.deepEqual(releaseDownloads({...release([asset(android)]),draft:true}),{});
  assert.deepEqual(releaseDownloads({...release([asset(android)]),prerelease:true}),{});
  assert.deepEqual(releaseDownloads(release([asset(linux)])),{});
  assert.deepEqual(releaseDownloads(release([{...asset(android),browser_download_url:"https://example.com/evil.apk"}])),{});
  assert.deepEqual(releaseDownloads(release([{...asset(android),digest:null}])),{});
  assert.deepEqual(releaseDownloads(null),{});
});
for (const locale of ["pl","en"]) test("Installation guidance and no fake download links: "+locale, () => {
  const html = downloadsView(locale);
  assert.match(html,/Windows/);
  assert.match(html,/Linux/);
  assert.match(html,/Android/);
  assert.match(html,/iOS/);
  assert.match(html,/Flathub/);
  assert.ok(html.includes('href="'+repo+'"'));
  assert.ok(!html.includes("/releases/download/"));
  assert.ok(!html.includes("/releases/latest/download/"));
});
