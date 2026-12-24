const { test } = require("../../app/node_modules/@playwright/test");
const examples = require("../fixtures/tnp-notes.cjs");
const { browserReader } = require("../drivers/browser.cjs");
const { checkSourceNotes } = require("../dsl/reader.cjs");

for (const locale of ["en", "pl"]) {
  for (const { description, passage, notes } of examples) {
    test(`${description} (${locale})`, async ({ page, baseURL }) => {
      await checkSourceNotes(browserReader(page, baseURL), { ...passage, locale }, notes);
    });
  }
}