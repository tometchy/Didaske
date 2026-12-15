import { minify } from "html-minifier-terser";
import { parse } from "parse5";
import { gzipSync, brotliCompressSync } from "node:zlib";

// Preserve authored text, spaces, comments, script contents, URLs and every DOM
// attribute. The parsed tree is the acceptance criterion, not a byte heuristic.
function signature(node) {
  return [node.nodeName, node.namespaceURI, node.value, node.data,
    node.name, node.publicId, node.systemId, node.mode,
    node.attrs?.map(a => [a.name, a.value, a.namespace, a.prefix]),
    node.childNodes?.map(signature), node.content && signature(node.content)];
}
function sameDocument(before, after) {
  const equal = scriptingEnabled => JSON.stringify(signature(parse(before,{scriptingEnabled}))) ===
    JSON.stringify(signature(parse(after,{scriptingEnabled})));
  return equal(true) && (!/<noscript\b/i.test(before) || equal(false));
}
const safe = {caseSensitive:true, keepClosingSlash:true, removeAttributeQuotes:true,
  removeOptionalTags:true, collapseWhitespace:false, removeComments:false};
const bytes = s => Buffer.byteLength(s);
const rounded = n => Math.ceil(n / 512) * 512;

export class HtmlCompactor {
  constructor() {
    this.report = {documents:0, changed:0, rejected:0, errors:0, originalBytes:0,
      optimizedBytes:0, tarPayloadSavedBytes:0, elapsedSeconds:0, samples:{}};
  }
  async compact(html, group) {
    const start = performance.now(), r = this.report;
    let result = html;
    // Keep head/SEO metadata byte-identical (including the legacy canonical
    // shell contract). Alias pages are already tiny; no need to reparse them.
    const offset = html.search(/<div id=(?:"app"|app)>/);
    const prefix = offset < 0 ? html : html.slice(0,offset);
    const tail = html.endsWith("</body></html>") ? "</body></html>" : "";
    const fragment = offset < 0 ? "" : html.slice(offset,html.length-tail.length);
    const key = group;
    const sample = offset >= 0 && !Object.hasOwn(r.samples,key);
    if (offset >= 0) {
      try {
        const candidate = prefix + await minify(fragment,safe) + tail;
        // Keep the independent archive verifier's study-anchor marker contract.
        const markers = s => (s.match(/ data-study>/g) ?? []).length;
        if (bytes(candidate) < bytes(html)) {
          if (markers(candidate) === markers(html) && sameDocument(html,candidate)) result=candidate;
          else r.rejected++;
        }
        if (sample) {
          const aggressive = prefix + await minify(fragment,{...safe,collapseWhitespace:true}) + tail;
          const measure = s => ({bytes:bytes(s),gzipBytes:gzipSync(s).length,brotliBytes:brotliCompressSync(s).length});
          r.samples[key] = {original:measure(html),selected:measure(result),
            whitespaceCandidate:{...measure(aggressive),equivalent:sameDocument(html,aggressive)}};
        }
      } catch {
        r.errors++;
        // Parsing errors must never corrupt a published document.
        result=html;
      }
    }
    const before=bytes(html), after=bytes(result);
    r.documents++; r.originalBytes+=before; r.optimizedBytes+=after;
    r.tarPayloadSavedBytes+=rounded(before)-rounded(after);
    if (result!==html) r.changed++;
    r.elapsedSeconds+=(performance.now()-start)/1000;
    return result;
  }
}
