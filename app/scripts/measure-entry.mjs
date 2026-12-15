import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
const dir=resolve(process.argv[2]);
const manifest=JSON.parse(readFileSync(resolve(dir,".vite/manifest.json"),"utf8"));
const root=Object.keys(manifest).find(k=>manifest[k].isEntry && manifest[k].src==="index.html");
if (!root) throw new Error("Missing entry");
const visited=new Set(), files=new Set();
function walk(key) {
  if (visited.has(key)) return;
  visited.add(key);
  const item=manifest[key];
  files.add(item.file);
  for (const css of item.css??[]) files.add(css);
  for (const dep of item.imports??[]) walk(dep);
}
walk(root);
const result={files:[...files].sort(),bytes:0,gzipBytes:0,scriptGzipBytes:0};
for (const file of files) {
  const content=readFileSync(resolve(dir,file));
  const compressed=gzipSync(content).length;
  result.bytes+=content.length; result.gzipBytes+=compressed;
  if (file.endsWith(".js")) result.scriptGzipBytes+=compressed;
}
console.log(JSON.stringify(result));
