// Stratified sample of the generated preview for the large route families. The release budget applies to the full artifact.
import { DatabaseSync } from "node:sqlite";
import { statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { basePath, documentPath } from "../src/routes.js";
const root=new URL("../../",import.meta.url);
const db=new DatabaseSync(fileURLToPath(new URL("build/content.sqlite3",root)),{readOnly:true});
const preview = new URL("app/dist-preview/",root);
const queriesByKind={
  verse:"SELECT DISTINCT b.abbr book,v.chapter,v.verse FROM verses v JOIN books b USING(book_id)",
  entry:"SELECT DISTINCT form_key AS key FROM form_senses",
  chapter:"SELECT DISTINCT source_id source,b.abbr book,v.chapter FROM verses v JOIN books b USING(book_id)"
};
const result={};
for (const [kind,sql] of Object.entries(queriesByKind)) {
  const candidates=db.prepare(sql).all();
  const samples=Math.min(candidates.length,1000);
  let bytes=0;
  for (let i=0;i<samples;i++) {
    const data=candidates[Math.floor((i+0.5)*candidates.length/samples)];
    for(const locale of ["pl","en"]) {
      const path = documentPath({...data, kind, locale});
      bytes += statSync(new URL(path.slice(basePath.length) + "index.html", preview)).size;
    }
  }
  result[kind]={references:candidates.length,sampledReferences:samples,sampleBilingualBytes:bytes,estimatedBytes:Math.round(bytes*candidates.length/samples)};
}
writeFileSync(new URL("build/route-sample-report.json",root),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
db.close();
