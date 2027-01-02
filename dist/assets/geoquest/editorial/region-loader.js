let worker, serial = 0;
const pending = new Map();
const mapError = "Не удалось загрузить карту. Прогресс сохранён. Проверь подключение и попробуй ещё раз.";

async function local(request) {
  if (!request) return;
  const { mailAtlas } = await import("./mail-map.js");
  return mailAtlas(request);
}

function render(request) {
  if (worker === undefined) {
    worker = null;
    if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
      try {
        worker = new Worker(new URL("./region-worker.js", import.meta.url), {type: "module"});
        worker.onmessage = ({data: {id, error, result}}) => {
          const job = pending.get(id);
          if (!job) return;
          pending.delete(id);
          if (error) job.reject(Error(mapError));
          else job.resolve(result);
        };
        worker.onerror = () => {
          worker.terminate();
          worker = null;
          for (const job of pending.values()) job.resolve(local(job.request));
          pending.clear();
        };
      } catch { /* Local renderer uses exactly the same source and projection. */ }
    }
  }
  if (!worker) return local(request);
  return new Promise((resolve, reject) => {
    const id = ++serial;
    pending.set(id, {resolve, reject, request});
    worker.postMessage({id, request});
  });
}

let prepared;
export function prepareRegion(ids, all, letters) {
  if (!ids) return render(null);
  const key = regionKey(ids);
  const pending = drawRegion(ids, null, null, all, letters).catch(() => null);
  prepared = {key, pending};
  return pending;
}
const compactLayout = matchMedia("(max-width: 960px)");
const regionKey = ids => compactLayout.matches + ":" + ids.join();

export async function drawRegion(ids, selected, correct, all, letters) {
  if (!selected && !correct && prepared?.key === regionKey(ids)) {
    const active = prepared;
    const result = await active.pending;
    if (prepared===active) prepared = null;
    if (result) return result;
  }
  const compact = compactLayout.matches;
  const countries = new Map(ids.map(id => {
    const {nameRu, flag} = all.get(id);
    return [id, {nameRu, flag: {asset: flag.asset}}];
  }));
  try {
    return await render({ids, compact, selected, correct, countries, letters});
  } catch {
    throw Error(mapError);
  }
}
