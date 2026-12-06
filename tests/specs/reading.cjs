const examples = require('../fixtures/tnp-notes.cjs');

Feature('Read the printed notes in the TNP edition');

for (const locale of ['en', 'pl']) {
  for (const { description, passage, notes } of examples) {
    Scenario(`${description} (${locale})`, ({ reader }) => {
      reader.checkSourceNotes({ ...passage, locale }, notes);
    });
  }
}
