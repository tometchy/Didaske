// Both generation and measurement must use the same comparison inventory.
// Native LXX references link to anchors in their chapter, not comparison pages.
export function comparisonRoutesSql(sample = false) {
  const where = "WHERE v.source_id != 'LXX'" + (sample ? " AND ((b.abbr='J' AND v.chapter IN (1,2,3,4)) OR (b.abbr='Mt' AND v.chapter=1 AND v.verse=20))" : "");
  return `SELECT DISTINCT b.abbr AS book,v.chapter,v.verse FROM verses v JOIN books b USING(book_id) ${where} ORDER BY book,chapter,verse`;
}
export const chapterRoutesSql = "SELECT DISTINCT source_id source,b.abbr book,v.chapter FROM verses v JOIN books b USING(book_id) ORDER BY source,book,chapter";
