const { I } = inject();
const { checkSourceNotes } = require('../dsl/reader.cjs');
const { browserReader } = require('./browser.cjs');

module.exports = {
  checkSourceNotes(passage, notes) {
    I.usePlaywrightTo('read each printed note and its full page', async ({ page }) => {
      await checkSourceNotes(browserReader(page, process.env.DIDASKE_TEST_URL), passage, notes);
    });
  }
};
