import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import queries from "./queries.json";
import literatureQueries from "./literature-queries.json";
import config from "./app-config.json";

const dataUrl = new URL(config.basePath + "data/", self.location.origin);
// Each package owns its OPFS pool and memory fallback. The core retains its
// established pool name so existing tabs and cached generations still work.
const core = { queries, manifest: "manifest.json", file: "content.sqlite3.gz", poolName: "didaske-public", lock: "didaske-public-snapshot-v1" };
const literature = { queries: literatureQueries, manifest: "literature-manifest.json", file: "literature.sqlite3.gz", poolName: "didaske-literature", lock: "didaske-literature-snapshot-v1" };
let sqliteModule;


async function fetchAsset(file) {
  const response = await fetch(new URL(file, dataUrl));
  if (!response.ok) throw new Error("DATA_UNAVAILABLE");
  return response;
}

async function initialize(bundle) {
  const url = new URL(bundle.manifest, dataUrl);
  let response;
  try {
    response = await fetch(url);
  } catch (error) {
    // When offline, use the manifest of a previously verified OPFS install.
    response = await self.caches?.match(url);
    if (!response) throw error;
  }
  if (!response.ok) throw new Error("DATA_UNAVAILABLE");
  const manifest = await response.json();
  if (Number(manifest.schemaVersion) !== 1 || !/^[0-9a-f]{64}$/.test(manifest.sha256) ||
      !Number.isSafeInteger(manifest.bytes) || manifest.bytes <= 0) throw new Error("UNSUPPORTED_SCHEMA");
  sqliteModule ??= sqlite3InitModule().catch(error => { sqliteModule = undefined; throw error; });
  return { sqlite: await sqliteModule, manifest };
}

// OPFS accepts a pull callback. Verify each chunk while writing and expose the
// immutable filename only when the final size and digest match the manifest.
async function verifiedChunks(bundle, manifest) {
  const response = await fetchAsset(bundle.file);
  const reader = response.body.getReader();
  let prefix = new Uint8Array(0);
  while (prefix.length < 2) {
    const { done, value } = await reader.read();
    if (done) throw new Error("SNAPSHOT_SIZE");
    if (!prefix.length) prefix = value;
    else {
      const joined = new Uint8Array(prefix.length + value.length);
      joined.set(prefix); joined.set(value, prefix.length); prefix = joined;
    }
  }
  const compressed = prefix[0] === 0x1f && prefix[1] === 0x8b;
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(prefix); },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close(); else controller.enqueue(value);
    },
    cancel(reason) { return reader.cancel(reason); }
  });
  const decoded = (compressed ? stream.pipeThrough(new DecompressionStream("gzip")) : stream).getReader();
  const digest = sha256.create();
  let length = 0;
  return async () => {
    const { done, value } = await decoded.read();
    if (done) {
      if (length !== manifest.bytes) throw new Error("SNAPSHOT_SIZE");
      if (bytesToHex(digest.digest()) !== manifest.sha256) throw new Error("SNAPSHOT_CHECKSUM");
      return undefined;
    }
    length += value.length;
    if (length > manifest.bytes) {
      await decoded.cancel();
      throw new Error("SNAPSHOT_SIZE");
    }
    digest.update(value);
    return value;
  };
}

async function memoryDatabase(bundle, sqlite, manifest) {
  if (bundle.memory) return bundle.memory;
  const bytes = new Uint8Array(manifest.bytes);
  const next = await verifiedChunks(bundle, manifest);
  for (let offset = 0, chunk; (chunk = await next()) !== undefined; offset += chunk.length) bytes.set(chunk, offset);
  const db = new sqlite.oo1.DB(":memory:", "c");
  const buffer = sqlite.wasm.allocFromTypedArray(bytes);
  try {
    // FREEONCLOSE transfers the allocated buffer to SQLite, including its error path.
    const rc = sqlite.capi.sqlite3_deserialize(db.pointer, "main", buffer, bytes.length, bytes.length,
      sqlite.capi.SQLITE_DESERIALIZE_FREEONCLOSE | sqlite.capi.SQLITE_DESERIALIZE_READONLY);
    db.checkRc(rc);
    db.exec("PRAGMA query_only=ON");
    bundle.memory = db;
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

async function read(name, params) {
  const bundle = Object.hasOwn(literatureQueries, name) ? literature : core;
  if (!Object.hasOwn(bundle.queries, name) || !Array.isArray(params)) throw new Error("INVALID_QUERY");
  bundle.context ??= initialize(bundle).catch(error => { bundle.context = undefined; throw error; });
  const { sqlite, manifest } = await bundle.context;
  if (navigator.locks && navigator.storage?.getDirectory && !bundle.memory) {
    const result = await navigator.locks.request(bundle.lock, async () => {
      let db;
      try {
        const pool = bundle.pool ??= await sqlite.installOpfsSAHPoolVfs({ name: bundle.poolName, initialCapacity: 3, preserveOnInitFailure: true });
        if (pool.isPaused()) await pool.unpauseVfs();
        const path = "/" + manifest.sha256 + ".sqlite3";
        if (!pool.getFileNames().includes(path)) await pool.importDb(path, await verifiedChunks(bundle, manifest));
        db = new pool.OpfsSAHPoolDb(path, "r");
      } catch (error) {
        if (bundle.pool && !bundle.pool.isPaused()) bundle.pool.pauseVfs();
        if (error.message === "SNAPSHOT_CHECKSUM" || error.message === "SNAPSHOT_SIZE") throw error;
        return null;
      }
      try {
        if (!bundle.remembered && self.caches) {
          try {
            const cache = await self.caches.open("didaske-installed-manifests-v1");
            await cache.put(new URL(bundle.manifest, dataUrl), new Response(JSON.stringify(manifest)));
          } catch { /* Storage restrictions can disable the offline manifest cache. */ }
          bundle.remembered = true;
        }
        return db.selectObjects(bundle.queries[name], params);
      } finally {
        db.close();
        bundle.pool.pauseVfs();
      }
    });
    if (result !== null) return result;
  }
  const db = await memoryDatabase(bundle, sqlite, manifest);
  return db.selectObjects(bundle.queries[name], params);
}

// Serialize requests within each package, including on engines without Web
// Locks. An asynchronous literature download must not hold up an already
// installed core search (or vice versa). Both use separate OPFS pools; each
// synchronous SQLite operation still runs on this single worker thread.
self.onmessage = ({ data: { id, name, params } }) => {
  const bundle = Object.hasOwn(literatureQueries, name) ? literature : core;
  bundle.previous = (bundle.previous ?? Promise.resolve()).then(async () => {
    try {
      self.postMessage({ id, rows: await read(name, params) });
    } catch (error) {
      self.postMessage({ id, error: error.message || "DATA_UNAVAILABLE" });
    }
  });
};
