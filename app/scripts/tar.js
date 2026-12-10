import { closeSync, openSync, writeSync } from "node:fs";

const block = 512;
const emptyBlocks = Buffer.alloc(2 * block);

// POSIX tar with local pax path records where ustar cannot represent a filename.
// A single buffer keeps this build independent of the filesystem's per-inode latency.
export class SiteTar {
  constructor(path) {
    this.fd = openSync(path, "w");
    this.buffer = Buffer.allocUnsafe(1024 * 1024);
    this.used = 0;
  }

  flush() {
    let offset = 0;
    while (offset < this.used) offset += writeSync(this.fd, this.buffer, offset, this.used - offset);
    this.used = 0;
  }

  append(bytes) {
    let offset = 0;
    while (offset < bytes.length) {
      const count = bytes.copy(this.buffer, this.used, offset);
      this.used += count;
      offset += count;
      if (this.used === this.buffer.length) this.flush();
    }
  }

  add(path, payload) {
    if (path.startsWith("/") || path.split("/").some(part => !part || part === "." || part === "..") || path.includes("\0")) {
      throw new Error("Invalid publication path: " + path);
    }
    // Pages validates the archive member names before it extracts the site.
    path = "./" + path;
    if (Buffer.byteLength(path) <= 100) return this.writeEntry(path, "", "0", payload);
    for (let index = path.lastIndexOf("/"); index > 0; index = path.lastIndexOf("/", index - 1)) {
      const prefix = path.slice(0, index), name = path.slice(index + 1);
      if (Buffer.byteLength(name) > 100) break;
      if (Buffer.byteLength(prefix) <= 155) return this.writeEntry(name, prefix, "0", payload);
    }
    // POSIX counts the entire UTF-8 record, including its own decimal length.
    const value = Buffer.from(" path=" + path + "\n");
    let length = value.length + 1;
    while (length !== value.length + String(length).length) length = value.length + String(length).length;
    this.writeEntry("./PaxHeaders/path", "", "x", Buffer.concat([Buffer.from(String(length)), value]));
    this.writeEntry("./PaxFiles/file", "", "0", payload);
  }

  writeEntry(name, prefix, type, payload) {
    const header = Buffer.alloc(block);
    header.write(name, 0, 100);
    header.write("0000644\0" + "0000000\0" + "0000000\0", 100, "ascii");
    header.write(payload.length.toString(8).padStart(11, "0") + "\0", 124, "ascii");
    header.write("00000000000\0", 136, "ascii");
    header.fill(32, 148, 156);
    header.write(type, 156, "ascii");
    header.write("ustar\0" + "00", 257, "ascii");
    header.write(prefix, 345, 155);
    let sum = 0;
    for (const value of header) sum += value;
    header.write(sum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
    this.append(header);
    this.append(payload);
    this.append(emptyBlocks.subarray(0, (block - payload.length % block) % block));
  }

  finish() {
    this.append(emptyBlocks);
    this.flush();
    closeSync(this.fd);
  }
}
