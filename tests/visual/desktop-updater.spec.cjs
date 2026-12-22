const { test, expect } = require("../../app/node_modules/@playwright/test");

const channels = {
  en: {
    ...require("../../app/src/i18n/en.json").updates,
    newNote: "New note", save: "Save on this device"
  },
  pl: {
    ...require("../../app/src/i18n/pl.json").updates,
    newNote: "Nowa notatka", save: "Zapisz na urządzeniu"
  }
};

for (const [locale, t] of Object.entries(channels)) {
  test(`${locale} standalone update offers installation and protects open edits`, async ({ page }) => {
    await page.addInitScript(() => {
      window.releaseFixture = { installs: [], notes: [] };
      window.__TAURI__ = { core: { invoke: async (command, args) => {
        if (command === "desktop_update_channel") return true;
        if (command === "check_desktop_update") {
          return { currentVersion: "0.1.12", version: "0.1.13", bytes: 182_000_000 };
        }
        if (command === "install_desktop_update") {
          window.releaseFixture.installs.push(args.version);
          throw new Error("The fixture does not install a real package");
        }
        if (command === "github_status") return { configured: true, user: { id: 71, login: "reader-test" } };
        if (command === "github_notes") {
          window.releaseFixture.notes.push(args);
          return { id: 91, ownerId: 71, name: "Notes", defaultBranch: "master" };
        }
        if (command === "github_list_notes") return [];
        if (command === "read_public") return [];
        throw new Error(`Unexpected command ${command}`);
      } } };
    });
    await page.goto(`/${locale}/App/`);
    const notice = page.getByRole("complementary", { name: t.title });
    await expect(notice.getByRole("status")).toContainText("0.1.13");
    const backdrop = await page.addStyleTag({ content: "#app { visibility: hidden; }" });
    await expect(notice).toHaveScreenshot(`desktop-update-${locale}.png`);
    await backdrop.evaluate(style => style.remove());

    await notice.getByRole("button", { name: t.later }).click();
    await expect(notice).toHaveCount(0);
    await page.getByRole("button", { name: t.check }).click();
    await expect(notice).toBeVisible();

    // The signed-in reader connects automatically; keep the same unsaved-edit guard.
    await expect(page.getByRole("button", { name: t.newNote })).toBeVisible();
    expect(await page.evaluate(() => window.releaseFixture.notes)).toEqual([
      { accountId: 71, repositoryId: null, create: true }
    ]);
    await page.getByRole("button", { name: t.newNote }).click();
    await page.locator(".private-notes textarea").fill("Synthetic pending note");
    await notice.getByRole("button", { name: t.install }).click();
    await expect(notice.getByText(t.saveFirst)).toBeVisible();
    expect(await page.evaluate(() => window.releaseFixture.installs)).toEqual([]);

    await page.getByRole("button", { name: t.save }).click();
    await expect(page.locator(".private-notes textarea")).toHaveCount(0);
    await notice.getByRole("button", { name: t.install }).click();
    await expect(notice.getByText(t.installFailed)).toBeVisible();
    expect(await page.evaluate(() => window.releaseFixture.installs)).toEqual(["0.1.13"]);
  });
}
