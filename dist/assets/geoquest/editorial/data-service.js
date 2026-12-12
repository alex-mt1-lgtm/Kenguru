// The Dart controller owns writes and migrations. It never mounts a widget or game screen.
let service;
function ready() {
  if (service) return service;
  service = new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.title = "Игровые данные";
    frame.tabIndex = -1;
    frame.setAttribute("aria-hidden", "true");
    frame.className = "data-service";
    const receive = (e) => {
      if (
        e.origin === location.origin &&
        e.source === frame.contentWindow &&
        e.data === "geoquest-data-ready"
      ) {
        clearTimeout(timer);
        window.removeEventListener("message", receive);
        resolve(frame.contentWindow.geoRequest);
      }
    };
    function fail() {
      window.removeEventListener("message", receive);
      clearTimeout(timer);
      frame.remove();
      service = null;
      reject(Error("Не удалось загрузить игровые данные. Повторите попытку."));
    }
    const timer = setTimeout(fail, 45000);
    window.addEventListener("message", receive);
    frame.onerror = fail;
    frame.src = "data.html";
    document.body.append(frame);
  });
  return service;
}
export async function call(mode, op = "read", params = {}) {
  const run = await ready();
  const result = JSON.parse(await run(JSON.stringify({ mode, op, ...params })));
  if (!result.ok) throw Error(result.message);
  return result.value;
}
const cache = new Map();
export function json(path) {
  if (!cache.has(path))
    cache.set(
      path,
      fetch(path)
        .then((r) => {
          if (!r.ok) throw Error("Не удалось загрузить материал.");
          return r.json();
        })
        .catch((e) => {
          cache.delete(path);
          throw e;
        }),
    );
  return cache.get(path);
}
export const escape = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const resource = (path) => "assets/" + path;
