export const maxSearchLength = 320;
const qualifier = /^(translation|book|lang|in):([\p{L}\p{N}_.-]+)(?=\s|$)/iu;
const operators = new Set(["AND", "OR", "NOT"]);

export function searchParts(query) {
  let text = query.trimStart();
  const filters = {};
  for (let match; (match = qualifier.exec(text));) {
    filters[match[1].toLowerCase()] = match[2];
    text = text.slice(match[0].length).trimStart();
  }
  return {filters, text};
}

// Compile text and operators separately. Only this function generates FTS syntax.
export function searchExpression(text) {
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
    if (token.startsWith('"')) {
      const folded = fold(token.slice(1, -1));
      if (!/[\p{L}\p{N}]/u.test(folded)) throw new SyntaxError();
      emit('"' + folded + '"');
    } else if (token === "(") {
      emit(token);
      depth++;
    } else if (token === ")" || operators.has(token)) {
      if (expectsText || (token === ")" && !depth)) throw new SyntaxError();
      output.push(token);
      if (token === ")") depth--;
      else expectsText = true;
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
