const { test, expect } = require("../../app/node_modules/@playwright/test");
const api = "https://api.github.com/repos/tometchy/Didaske/releases/latest";
const repo = "https://github.com/tometchy/Didaske/releases";
const tag = "v0.1.42";
const asset = name => ({name,state:"uploaded",size:42,digest:"sha256:"+"a".repeat(64),browser_download_url:repo+"/download/"+tag+"/"+name});
const linux = "Didaske-linux-aarch64.AppImage";
const windows = "Didaske-windows-x86_64-setup.exe";
const flatpak = "Didaske-linux-aarch64.flatpak";
const android = "Didaske-android-arm64.apk";

for (const locale of ["pl", "en"]) {
  const d = require("../../app/src/i18n/"+locale+".json").downloads;
  test(locale+" Application links to available release assets and labels missing channels", async ({ page }, info) => {
    await page.route(api, route => route.fulfill({headers:{"access-control-allow-origin":"*"},json:{tag_name:tag,draft:false,prerelease:false,assets:[
      ...[linux,windows,flatpak,android,linux+".sig",windows+".sig","desktop-update.json"].map(asset),
      {...asset("Didaske-linux-x86_64.AppImage"),browser_download_url:"https://example.com/invalid"}
    ]}}));
    await page.goto("/"+locale+"/App/");
    await expect(page.locator("[data-release-status]")).toHaveText(d.latest+" "+tag);
    for(const name of [linux,windows,flatpak,android]) {
      await expect(page.locator('[data-release-asset="'+name+'"] a')).toHaveAttribute("href",repo+"/download/"+tag+"/"+name);
    }
    const missing = page.locator('[data-release-asset="Didaske-linux-x86_64.AppImage"]');
    await expect(missing.locator("a")).toHaveCount(0);
    await expect(missing.locator("[data-asset-state]")).toHaveText(d.notAvailable);
    await expect(page.getByRole("heading",{name:d.ios.title})).toBeVisible();
    await expect(page.getByRole("link",{name:d.allReleases})).toHaveAttribute("href",repo);
    await page.screenshot({path:info.outputPath("application-"+locale+"-available.png"),fullPage:true});
  });
  test(locale+" Application remains usable when the release is missing or API fails", async ({ page }, info) => {
    let code = 404;
    await page.route(api, route => route.fulfill({status:code,headers:{"access-control-allow-origin":"*"},json:{message:"fixture"}}));
    await page.goto("/"+locale+"/App/");
    await expect(page.locator("[data-release-status]")).toHaveText(d.noRelease);
    await expect(page.locator("[data-release-asset] a")).toHaveCount(0);
    await page.screenshot({path:info.outputPath("application-"+locale+"-unavailable.png"),fullPage:true});
    code = 503;
    await page.reload();
    await expect(page.locator("[data-release-status]")).toHaveText(d.lookupFailed);
    await expect(page.getByRole("link",{name:d.allReleases})).toHaveAttribute("href",repo);
  });
}
