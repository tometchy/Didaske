export function isNative() {
  return typeof globalThis.__TAURI__?.core?.invoke === 'function';
}

export function readPublic(name, params = []) {
  if (!isNative()) throw new Error('The installed reader is required.');
  return globalThis.__TAURI__.core.invoke('read_public', { name, params });
}

// Vite aliases browser-db.js to this adapter in native builds. The installed
// reader already has its SQLite snapshots; never schedule a web download.
export function scheduleSearchWarmup() {}
