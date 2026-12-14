export const searchPageSize = 50;

// The snapshots are separate databases. Preserve the existing core/literature
// grouping, with a total order within each group, and page their concatenation.
// Only counts and at most one page of hits cross the adapter boundary.
export async function readSearchPage(read, groups, requestedPage = 1) {
  const unavailable = [];
  const counts = await Promise.allSettled(groups.map(async group => {
    const [row] = await read(group.query + "Count", group.params);
    if (!Number.isSafeInteger(row?.total) || row.total < 0) throw new Error("Invalid search count");
    return row.total;
  }));
  const totals = counts.map((result, index) => {
    if (result.status === "fulfilled") return result.value;
    unavailable.push(groups[index].id);
    return 0;
  });
  const total = totals.reduce((sum, n) => sum + n, 0);
  const pages = Math.max(1, Math.ceil(total / searchPageSize));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, pages) : 1;
  let offset = (page - 1) * searchPageSize, remaining = searchPageSize;
  const requests = groups.map(async (group, index) => {
    const count = totals[index];
    if (offset >= count) {
      offset -= count;
      return [];
    }
    const limit = Math.min(remaining, count - offset), start = offset;
    offset = 0;
    remaining -= limit;
    if (!limit) return [];
    return read(group.query + "Page", [...group.params, limit, start]);
  });
  const results = await Promise.allSettled(requests);
  const hits = Object.fromEntries(groups.map((group, i) => {
    if (results[i].status === "fulfilled") return [group.id, results[i].value];
    unavailable.push(group.id);
    return [group.id, []];
  }));
  return {hits, total, page, pages, unavailable};
}
