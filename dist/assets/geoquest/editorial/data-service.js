import {geoStore} from "./storage.js";

// Only interactive tasks load the standalone Dart controller.
let service;
// Controller instances are rebuilt when revisiting a page. The release's
// immutable JSON assets are shared, but no player data enters this cache.
const controllerAssets = new Map();
const packed = new Set([
  "assets/assets/traveler_mail/catalogue.json",
  "assets/assets/challenges/catalog.json",
  "editorial/mail-atlas/layers.json",
  "editorial/globe/geographic.json",
  "editorial/flag-stories.json",
]);

// The hosting front end does not always compress JSON. Keep the uncompressed
// source usable in old browsers and if a cache serves a damaged gzip.
async function getAsset(path, fallback) {
  const read = async name => {
    const response = await fetch(new URL("../" + name, import.meta.url), {signal: AbortSignal.timeout(35000)});
    if (!response.ok) throw Error("Не удалось загрузить материал.");
    return response;
  };
  if ((packed.has(path) || fallback) && typeof DecompressionStream !== "undefined") {
    try {
      const response = await read(path + ".gz");
      const bytes = new Uint8Array(await response.arrayBuffer());
      // Some servers already set Content-Encoding on files ending in .gz.
      const data = new Response(bytes);
      const text = await (bytes[0] === 31 && bytes[1] === 139
        ? new Response(data.body.pipeThrough(new DecompressionStream("gzip")))
        : data).text();
      return {text, parsed: JSON.parse(text)};
    } catch { /* Retry the ordinary JSON URL. */ }
  }
  if (fallback) return {parsed: await fallback()};
  return {text: await (await read(path)).text()};
}
function sharedAsset(path) {
  if (!controllerAssets.has(path)) {
    controllerAssets.set(path, getAsset(path).catch(error => {
      controllerAssets.delete(path);
      throw error;
    }));
  }
  return controllerAssets.get(path);
}
function ready() {
  if (service) return service;
  globalThis.geoRead = key => geoStore.getItem(key);
  globalThis.geoWrite = (key, value) => value == null ?
    geoStore.removeItem(key) : geoStore.setItem(key, value);
  globalThis.geoShortName = name => typeof Intl.Segmenter === "function" ?
    [...new Intl.Segmenter("ru").segment(name)].slice(0,30).map(x=>x.segment).join("") :
    Array.from(name).slice(0,30).join("");
  globalThis.geoAsset = async path => (await sharedAsset(resource(path))).text;
  service = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timeout = setTimeout(fail, 35000);
    function fail() {
      clearTimeout(timeout);
      script.remove();
      service = null;
      reject(Error("Не удалось загрузить задание. Попробуй ещё раз."));
    }
    script.onerror = fail;
    globalThis.connectGeoData = handler => {
      clearTimeout(timeout);
      resolve(handler);
    };
    script.src = "geo-model.js";
    document.head.append(script);
  });
  return service;
}
export function resetService() { service = null; }
export async function call(mode, op = "read", params = {}) {
  const run = await ready();
  const result = JSON.parse(await run(JSON.stringify({ mode, op, ...params })));
  if (!result.ok) throw Error(result.message);
  return result.value;
}
const cache = new Map();
export function json(path, fallback) {
  if (!cache.has(path))
    cache.set(
      path,
      (packed.has(path) && path.startsWith("assets/") ? sharedAsset(path) : getAsset(path, fallback))
        .then(({text, parsed}) => parsed ?? JSON.parse(text))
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

// The country catalogue uses paths from the Geoquest root, also under /_releases/.
export const flagPath = country => country.flag.replace(/^\/+/, "");
