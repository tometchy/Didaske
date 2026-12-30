// Treat EPUBs as untrusted ZIP/XML input. Read only the container, OPF and
// spine text; never execute, display as HTML, extract files or fetch URLs.
const MAX_ARCHIVE=50*1024*1024, MAX_ENTRY=8*1024*1024, MAX_TOTAL=80*1024*1024;
const decoder=new TextDecoder("utf-8",{fatal:true});
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  let crc=i;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);return crc>>>0;
});
function crc32(bytes){let crc=0xffffffff;for(const byte of bytes)crc=(crc>>>8)^crcTable[(crc^byte)&255];return (crc^0xffffffff)>>>0;}
export function readZip(bytes){
  if(!(bytes instanceof Uint8Array) || bytes.length<22 || bytes.length>MAX_ARCHIVE)throw Error("INVALID_EPUB");
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  let eocd=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50 && i+22+u16(i+20)===bytes.length){eocd=i;break;}
  if(eocd<0 || u16(eocd+4)||u16(eocd+6)||u16(eocd+8)!==u16(eocd+10))throw Error("INVALID_EPUB");
  const count=u16(eocd+10),size=u32(eocd+12),start=u32(eocd+16);
  if(!count || count>5000 || start+size!==eocd)throw Error("INVALID_EPUB");
  const entries=new Map();let cursor=start,total=0;
  for(let i=0;i<count;i++){
    if(cursor+46>eocd || u32(cursor)!==0x02014b50)throw Error("INVALID_EPUB");
    const flags=u16(cursor+8),method=u16(cursor+10),crc=u32(cursor+16),compressed=u32(cursor+20),plain=u32(cursor+24);
    const nameSize=u16(cursor+28),extra=u16(cursor+30),comment=u16(cursor+32),offset=u32(cursor+42);
    const end=cursor+46+nameSize+extra+comment;
    if(end>eocd || (flags&1) || u16(cursor+34) || ![0,8].includes(method) || offset+30>start || u32(offset)!==0x04034b50)throw Error("INVALID_EPUB");
    const name=decoder.decode(bytes.subarray(cursor+46,cursor+46+nameSize));
    if(!name || name.startsWith("/") || name.includes("\\") || name.includes("\0") || name.split("/").includes("..") || entries.has(name))throw Error("INVALID_EPUB");
    if(u16(offset+6)!==flags || u16(offset+8)!==method || u16(offset+26)!==nameSize ||
       decoder.decode(bytes.subarray(offset+30,offset+30+nameSize))!==name)throw Error("INVALID_EPUB");
    const from=offset+30+u16(offset+26)+u16(offset+28);
    if(from+compressed>start)throw Error("INVALID_EPUB");
    entries.set(name,{from,compressed,plain,method,crc});
    cursor=end;
  }
  if(cursor!==eocd)throw Error("INVALID_EPUB");
  return async name=>{
    const entry=entries.get(name);
    if(!entry || entry.plain>MAX_ENTRY || total+entry.plain>MAX_TOTAL)throw Error("INVALID_EPUB");
    total+=entry.plain;
    let data=bytes.subarray(entry.from,entry.from+entry.compressed);
    if(entry.method===8){
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const parts=[];let length=0;
      try{while(true){const {done,value}=await stream.read();if(done)break;length+=value.length;
        if(length>entry.plain || length>MAX_ENTRY)throw Error("INVALID_EPUB");parts.push(value);}}
      finally{await stream.cancel().catch(()=>{});}
      data=new Uint8Array(length);let i=0;for(const part of parts){data.set(part,i);i+=part.length;}
    }
    if(data.length!==entry.plain || crc32(data)!==entry.crc)throw Error("INVALID_EPUB");
    return decoder.decode(data);
  };
}
function xml(text){
  if(/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(text))throw Error("INVALID_EPUB");
  const doc=new DOMParser().parseFromString(text,"application/xml");
  if(doc.getElementsByTagNameNS("*","parsererror").length)throw Error("INVALID_EPUB");
  return doc;
}
const all=(doc,name)=>[...doc.getElementsByTagNameNS("*",name)];
function archivePath(base,href){
  if(typeof href!=="string"||!href||href.startsWith("/")||href.includes("\\"))throw Error("INVALID_EPUB");
  const url=new URL(href,new URL(base,"https://epub.invalid/"));
  if(url.origin!=="https://epub.invalid" || url.search)throw Error("INVALID_EPUB");
  return decodeURIComponent(url.pathname.slice(1));
}
export function bodyText(body){
  const blocks=new Set(["p","div","section","article","li","br","blockquote","h1","h2","h3","h4","h5","h6","tr","pre"]);
  const ignored=new Set(["script","style","iframe","object","embed","svg","math","head"]);
  let text="";
  function visit(node){
    if(node.nodeType===3||node.nodeType===4){text+=node.nodeValue;return;}
    if(node.nodeType!==1||ignored.has(node.localName))return;
    if(blocks.has(node.localName))text+="\n";
    for(const child of node.childNodes)visit(child);
    if(blocks.has(node.localName))text+="\n";
  }
  visit(body);return text.replace(/[\t\r ]+/g," ").replace(/ *\n */g,"\n").replace(/\n{3,}/g,"\n\n").trim();
}
export async function importEpub(file){
  if(file.size>MAX_ARCHIVE)throw Error("INVALID_EPUB");
  const read=readZip(new Uint8Array(await file.arrayBuffer()));
  if((await read("mimetype")).trim()!=="application/epub+zip")throw Error("INVALID_EPUB");
  const container=xml(await read("META-INF/container.xml"));
  const packagePath=archivePath("",all(container,"rootfile")[0]?.getAttribute("full-path"));
  const opf=xml(await read(packagePath));
  const title=all(opf,"title")[0]?.textContent.trim() || file.name.replace(/\.epub$/i,"");
  const manifest=new Map(all(opf,"item").map(node=>[node.getAttribute("id"),node]));
  const sections=[];
  for(const item of all(opf,"itemref")){
    const entry=manifest.get(item.getAttribute("idref"));
    if(entry?.getAttribute("media-type")!=="application/xhtml+xml")continue;
    const doc=xml(await read(archivePath(packagePath,entry.getAttribute("href"))));
    const body=all(doc,"body")[0];if(!body)continue;
    const text=bodyText(body);
    if(text)sections.push({title:(all(body,"h1")[0]??all(body,"h2")[0])?.textContent.trim()||all(doc,"title")[0]?.textContent.trim()||"",text});
    if(sections.length>1000)throw Error("INVALID_EPUB");
  }
  if(!sections.length)throw Error("INVALID_EPUB");
  return {id:crypto.randomUUID(),title:title.slice(0,250),sections};
}
