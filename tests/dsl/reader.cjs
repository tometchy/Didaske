async function checkSourceNotes(driver, passage, notesInPrintOrder) {
  await driver.openPassage(passage);
  await driver.assertMarkers(passage.verse, notesInPrintOrder.map(note => note.marker));
  for (const [position, note] of notesInPrintOrder.entries()) {
    await driver.followNote(passage, position, note);
  }
}

module.exports = { checkSourceNotes };
