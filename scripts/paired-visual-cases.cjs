// The same semantic states are exercised on both builds, including views whose
// normal tests make only geometry/behavior assertions (e.g. PR #76).
const chapter = '/Biblia/TNP/J/3/';
const first = '/Biblia/TNP/J/1/';
const note = async page => {
  await page.locator('#v16 sup a').last().click();
  await page.locator('#dock [data-full]').waitFor({state:'visible'});
};
const scroll = selector => async page => page.locator(selector).scrollIntoViewIfNeeded();
module.exports = [
  ['home', '/', null],
  ['bible-catalog', '/Biblia/', null],
  ['chapter-list', '/Biblia/TNP/J/', null],
  ['first-chapter-next-top', first, async page => page.locator('main .pager').first().scrollIntoViewIfNeeded()],
  ['first-chapter-next-bottom', first, async page => page.locator('main .pager').last().scrollIntoViewIfNeeded()],
  ['chapter-idle', chapter, null],
  ['chapter-reading', chapter, scroll('#v16')],
  ['search-filters-focused', chapter, async page => {
    await page.locator('header input[name=q]').click();
    await page.locator('header .search-suggestions').waitFor({state:'visible'});
  }],
  ['search-results', '/Search/?q=translation%3ATNP%20book%3AJ%20mi%C5%82', async page => {
    await page.locator('.hits li').first().waitFor({state:'visible', timeout:45000});
  }],
  ['footnote-bottom', chapter, note],
  ['footnote-right', chapter, async page => {
    await note(page);
    await page.locator('#dock [data-edge-select]').selectOption('right');
    await page.locator('.pane-view[data-edge=right] #dock [data-full]').waitFor({state:'visible'});
  }],
  ['footnote-floating', chapter, async page => {
    await note(page);
    await page.locator('#dock [data-undock]').click();
    await page.getByRole('dialog').locator('[data-full]').waitFor({state:'visible'});
  }],
  ['reading-tabs', chapter, async page => {
    await page.locator('[data-new-tab]').click();
    await page.locator('[role=tab]').nth(1).waitFor({state:'visible'});
  }],
  ['greek-chapter', '/Biblia/TR/J/1/', null],
  ['greek-word', '/Biblia/TR/J/1/', async page => {
    await page.locator('#v1 .token').first().click();
    await page.locator('#dock [data-full]').waitFor({state:'visible'});
  }],
  ['verse-comparison', '/Biblia/Werset/J/1/1/', null],
  ['dictionary', '/Dictionary/', null],
  ['literature-catalog', '/Teksty/', null],
  ['literature-author', '/Teksty/ignatius/', null],
  ['literature-passage', '/Ojcowie/Ignatius/Ef/1/', null],
  ['tags', '/Tag/', null],
  ['help', '/Help/', null],
  ['application', '/App/', null]
];
