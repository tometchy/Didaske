// Each tab owns its requests. The worker serializes shared OPFS access across tabs.
let worker;
let sequence = 0;
const waiting = new Map();

function databaseWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./browser-db-worker.js", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }) => {
    const request = waiting.get(data.id);
    if (!request) return;
    waiting.delete(data.id);
    if (data.error) request.reject(new Error(data.error));
    else request.resolve(data.rows);
  };
  worker.onerror = () => {
    worker.terminate();
    worker = undefined;
    for (const request of waiting.values()) request.reject(new Error("DATA_UNAVAILABLE"));
    waiting.clear();
  };
  return worker;
}

export function readPublic(name, params = []) {
  return new Promise((resolve, reject) => {
    const handle = databaseWorker();
    const id = ++sequence;
    waiting.set(id, { resolve, reject });
    try {
      handle.postMessage({ id, name, params });
    } catch (error) {
      waiting.delete(id);
      reject(error);
    }
  });
}

// Install the existing verified, pre-indexed snapshots after the reader is
// mounted, the document has loaded and the main thread has had time to paint.
// This is best-effort: a real search always follows the normal read path,
// including on browsers with restricted storage or a failed warmup.
let warmupScheduled = false;
export function scheduleSearchWarmup({literatureFirst = false} = {}) {
  if (warmupScheduled || navigator.connection?.saveData) return;
  warmupScheduled = true;
  function whenIdle(task) {
    function ready() {
      if (navigator.connection?.saveData) return;
      if (document.visibilityState !== "visible") {
        document.addEventListener("visibilitychange", visible);
        return;
      }
      const run = () => {
        if (document.visibilityState !== "visible") return ready();
        if (!navigator.connection?.saveData) task();
      };
      if (typeof requestIdleCallback === "function") requestIdleCallback(run, {timeout:2000});
      else setTimeout(run,0);
    }
    function visible() {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange",visible);
      ready();
    }
    ready();
  }
  const names = literatureFirst ? ["literatureAuthors","translations"] : ["translations","literatureAuthors"];
  const begin = () => setTimeout(() => whenIdle(() => {
    void readPublic(names[0]).catch(() => {}).finally(() => whenIdle(() => {
      void readPublic(names[1]).catch(() => {});
    }));
  }),3000);
  if (document.readyState === "complete") begin();
  else window.addEventListener("load",begin,{once:true});
}
