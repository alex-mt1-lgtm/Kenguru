import { geoStore as localStorage } from "./storage.js";
// Shuffle presentation only. The engine and stored answers keep their original ids.
const fallback = new Map();
export function attemptSeed(mode, id, restart = false) {
  const key = "geoquest.order." + mode + "." + id;
  if (!restart) {
    try {
      const stored = localStorage.getItem(key);
      if (stored) return stored;
    } catch { /* private storage may be unavailable */ }
    if (fallback.has(key)) return fallback.get(key);
  }
  const seed = Math.random().toString(36).slice(2);
  fallback.set(key, seed);
  try { localStorage.setItem(key, seed); } catch { /* keep this session stable */ }
  return seed;
}

export function shuffled(items, key) {
  const copy = [...items];
  let n = 2166136261;
  for (const c of key) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  for (let i = copy.length - 1; i > 0; i--) {
    n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
    const j = (n >>> 0) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
