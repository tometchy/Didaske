const { test, expect } = require("../../app/node_modules/@playwright/test");

const locales = {
  en: { signIn:"Sign in with GitHub", authorize:"Confirm access in GitHub", retry:"Try again", newNote:"New note", list:"Your notes" },
  pl: { signIn:"Zaloguj przez GitHub", authorize:"Potwierdź dostęp w GitHub", retry:"Spróbuj ponownie", newNote:"Nowa notatka", list:"Twoje notatki" }
};

for (const [locale,t] of Object.entries(locales)) {
  test(`${locale} sign-in guides selected-repository consent and opens notes automatically`, async ({page}) => {
    await page.addInitScript(() => {
      const account = {id:71,login:"reader-test"};
      const path = "kdzj/notes/12c82c6d-51c5-414a-b9f4-c40c20ac095c.md";
      const fixture = window.notesFixture = { user:null, consent:false, requests:[], opened:0 };
      window.__TAURI__ = {core:{invoke:async (command,args) => {
        if (command==="desktop_update_channel") return false;
        if (command==="read_public") return [];
        if (command==="github_status") return {configured:true,user:fixture.user};
        if (command==="github_start") return {userCode:"TEST-CODE",expiresIn:60,interval:0.01};
        if (command==="github_poll") {
          fixture.user=account;
          return {user:account};
        }
        if (command==="github_notes") {
          fixture.requests.push(args);
          if (!fixture.consent) throw new Error("INSTALLATION_ACCESS_REQUIRED");
          return {id:91,ownerId:71,name:"Notes",defaultBranch:"master"};
        }
        if (command==="github_open_installation") {
          fixture.opened++;
          fixture.consent=true;
          return {opened:true};
        }
        if (command==="github_list_notes") return [{path,blobSha:"a".repeat(40)}];
        if (command==="github_get_note") {
          if (args.path!==path) throw new Error("Unexpected note path");
          return {markdown:"# Synthetic study note\nTest text.",blobSha:"a".repeat(40)};
        }
        throw new Error("Unexpected command "+command);
      }}};
    });
    await page.goto(`/${locale}/App/`);
    const panel = page.locator(".private-notes");
    await panel.getByRole("button",{name:t.signIn}).click();
    await expect(panel.getByRole("button",{name:t.authorize})).toBeVisible();
    await expect(panel.getByText(/Only select repositories/)).toBeVisible();
    await expect(panel.getByText(/All repositories/)).toBeVisible();
    expect(await page.evaluate(() => window.notesFixture.requests)).toEqual([
      {accountId:71,repositoryId:null,create:true}
    ]);
    await panel.getByRole("button",{name:t.authorize}).click();
    await expect(panel.getByRole("button",{name:t.authorize})).toBeEnabled();
    expect(await page.evaluate(() => window.notesFixture.opened)).toBe(1);
    // Simulate returning to the app from the provider, not a second manual connect action.
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(panel.getByRole("button",{name:t.newNote})).toBeVisible();
    await expect(panel.getByRole("heading",{name:t.list})).toBeVisible();
    await panel.getByRole("button",{name:"Synthetic study note"}).click();
    await expect(panel.locator("textarea")).toHaveValue("# Synthetic study note\nTest text.");
    expect(await page.evaluate(() => window.notesFixture.requests)).toEqual([
      {accountId:71,repositoryId:null,create:true},
      {accountId:71,repositoryId:null,create:true}
    ]);
  });
}
