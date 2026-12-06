// Source examples from John.html in input-raw/Biblia_przeklad_Torunski.epub.
const shared = { marker: '*', number: 1, text: 'aramejski i gr.: kamień, część skały' };

module.exports = [
  {
    description: 'John 3:16 distinguishes the notes on how and on love',
    passage: { translation: 'TNP', book: 'J', chapter: 3, verse: 16 },
    notes: [
      { after: 'sposób', marker: '*', number: 1, text: 'gr.: houto - w ten sposób, tak oto, tak' },
      { after: 'umiłował', marker: '**', number: 2, text: 'gr.: agapao - przyjmować z zadowoleniem, gorąco miłować' }
    ]
  },
  {
    description: 'Both markers on Cephas and Peter in John 1:42 share one explanation',
    passage: { translation: 'TNP', book: 'J', chapter: 1, verse: 42 },
    notes: [{ ...shared, after: 'Kefas' }, { ...shared, after: 'Piotr' }]
  }
];
