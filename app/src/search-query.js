export const maxSearchLength = 320;
const qualifier = /^(translation|book|chapter|lang|in|author|work|edition|concordance):([\p{L}\p{N}_.-]+)(?=\s|$)/iu;
const operators = new Set(["AND", "OR", "NOT"]);

export function searchParts(query, completedOnly = false) {
  let text = query.trimStart();
  const filters = {};
  for (let match; (match = qualifier.exec(text));) {
    if (completedOnly && match[0].length === text.length) break;
    const key = match[1].toLowerCase();
    filters[key] = ["in","lang","concordance"].includes(key) ? match[2].toLowerCase() : match[2];
    text = text.slice(match[0].length).trimStart();
  }
  return {filters, text};
}

// A Strong code is a complete identifier, not a prefix or arbitrary FTS syntax.
export function strongIdentifier(text) {
  const match = /^([gh])0*([1-9][0-9]*)$/i.exec(text.trim());
  return match ? match[1].toLowerCase() + match[2] : null;
}

export function globalStrongQuery(query, filters = searchParts(query).filters) {
  return Object.keys(filters).length === 0 && Boolean(strongIdentifier(searchParts(query).text));
}

// Compile text and operators separately. Only this function generates FTS syntax.
export function searchExpression(text, core = false, {concordanceOnly=false,literalStrong=false} = {}) {
  const tokens = text.match(/"[^"]*"|"|[()]|[^\s"()]+/gu) ?? [];
  const output = [];
  let depth = 0, expectsText = true;
  const emit = token => {
    if (!expectsText) output.push("AND");
    output.push(token);
    expectsText = token === "(";
  };
  const fold = value => value.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "")
    .replaceAll("ł", "l").replaceAll("ς", "σ");
  for (const token of tokens) {
    if (token === '"') throw new SyntaxError();
    if (concordanceOnly && token !== "(" && token !== ")" && !operators.has(token)) {
      const code = strongIdentifier(token.startsWith('"') ? token.slice(1,-1) : token);
      if (!code) throw new SyntaxError();
      emit('annotations : "strong' + code + '"');
    } else if (token.startsWith('"')) {
      const folded = fold(token.slice(1, -1));
      if (!/[\p{L}\p{N}]/u.test(folded)) throw new SyntaxError();
      // Annotation keywords are a set, not continuous source prose. Only
      // genuine text may satisfy a quoted multi-token phrase.
      const phrase = (folded.match(/[\p{L}\p{N}]+/gu) ?? []).length > 1;
      emit((core && phrase ? "normalized : " : "") + '"' + folded + '"');
    } else if (token === "(") {
      emit(token);
      depth++;
    } else if (token === ")" || operators.has(token)) {
      if (expectsText || (token === ")" && !depth)) throw new SyntaxError();
      output.push(token);
      if (token === ")") depth--;
      else expectsText = true;
    } else if (strongIdentifier(token)) {
      // Literal text (including notes, books and literature) preserves the
      // entered spelling: G04983 matches G04983, not G4983 or G049830.
      // Only concordance/dictionary identifiers remove leading zeros.
      const literal = fold(token);
      if (literalStrong) {
        emit('"' + literal + '"');
      } else {
        const code = strongIdentifier(token);
        emit(core
          ? '(normalized : "'+literal+'" OR annotations : "strong'+code+'" OR annotations : "entrystrong'+code+'")'
          : '"' + code + '"');
      }
    } else if (/^(?:[NATPRDFI]-[NGDAV][SP][MFN]|P-[123][NGDAV][SP]|V-[12]?[PIFARLX][AMPDNE][ISOMNP](?:-(?:[123][SP]|[NGDAV][SP][MFN]))?)(?:-[A-Z]{1,2})?$/i.test(token)) {
      // Keep morphology codes atomic rather than matching unrelated fragments.
      emit('"morph' + token.toLowerCase().replaceAll("-", "") + '"');
    } else {
      // Each unquoted word is a prefix. Quote literal tokens and append the
      // FTS5 prefix operator outside the quotes; never pass raw FTS syntax.
      const words = fold(token).match(/[\p{L}\p{N}]+/gu);
      if (!words) throw new SyntaxError();
      for (const word of words) emit('"' + word + '"*');
    }
  }
  if (depth || (expectsText && output.length)) throw new SyntaxError();
  return output.join(" ");
}


// Search URLs retain the existing qualifier syntax and legacy scoped links.
export function mergeSearchFilters(defaults, explicit, inheritedLanguage = false) {
  const filters = {...defaults};
  // Replacing a parent invalidates its old children. A qualifier supplied
  // in the same selection still wins, even for a reused edition identifier.
  const changed = key => explicit[key] && explicit[key] !== defaults[key];
  if (changed("book")) delete filters.chapter;
  // LXX has its own book identifiers and native chapter numbering. Drop
  // inherited references on a cross-namespace edition change.
  if (changed("translation") && filters.book &&
      (explicit.translation.toUpperCase() === "LXX") !== filters.book.toUpperCase().startsWith("LXX-")) {
    delete filters.book;
    delete filters.chapter;
  }
  if (changed("author")) delete filters.work;
  if (changed("author") || changed("work")) delete filters.edition;
  if (inheritedLanguage && ["in","translation","author","work","edition"].some(changed)) {
    delete filters.lang;
  }
  if (explicit.concordance === "only") {
    for (const key of ["author","work","edition"]) delete filters[key];
    if (["notes","books","literature"].includes(filters.in)) delete filters.in;
  }
  if (["notes","books"].includes(explicit.in)) return {in:explicit.in};
  if (explicit.in === "literature" || explicit.author || explicit.work || explicit.edition) delete filters.concordance;
  if(["notes","books"].includes(filters.in) && ["in","translation","book","chapter","lang","author","work","edition"].some(key=>explicit[key]))delete filters.in;
  const bible = explicit.in === "bible" || explicit.translation || explicit.book || explicit.chapter;
  const literature = explicit.in === "literature" || explicit.author || explicit.work || explicit.edition;
  if (bible && !literature) {
    for (const key of ["author","work","edition"]) delete filters[key];
    if (filters.in === "literature") delete filters.in;
  }
  if (literature && !bible) {
    for (const key of ["translation","book","chapter"]) delete filters[key];
    if (filters.in === "bible") delete filters.in;
  }
  return {...filters, ...explicit};
}
export function routeSearchFilters(route) {
  return mergeSearchFilters({
    ...(route.scope && route.scope !== "all" ? {in:route.scope} : {}),
    ...(route.source ? {translation:route.source} : {}),
    ...Object.fromEntries(["author","work","edition"].filter(key => route[key]).map(key => [key,route[key]]))
  }, searchParts(route.q ?? "").filters);
}
export function composeSearch(filters, text = "") {
  return [...Object.entries(filters).map(([key,value]) => key + ":" + value), text].filter(Boolean).join(" ");
}

export function initialContextFilters(route, displayed = {}) {
  if (route.kind === "search") return routeSearchFilters(route);
  if (["home","catalog","translation","book","chapter","verse","note","word"].includes(route.kind)) {
    const source = route.source ?? (route.kind === "word" ? "TR" : route.kind === "note" ? "TNP" : undefined);
    return {in:"bible", ...(source ? {translation:source} : {}), ...(route.book ? {book:route.book} : {}), ...displayed};
  }
  if (["literature","literatureFilter","literaryAuthor","literaryWork","literaryEdition","literaryDivision","literaryNote","fathers","author","work","passage"].includes(route.kind)) {
    return {in:"literature", ...(route.author ? {author:route.author} : route.kind === "author" ? {author:"ignatius"} : {}),
      ...(route.kind.startsWith("literary") && route.work ? {work:route.work} : {}),
      ...(route.edition ? {edition:route.edition} : {}), ...displayed};
  }
  return {};
}
