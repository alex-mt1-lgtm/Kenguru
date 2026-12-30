// Pixel coordinates are shared by the physical map, capital cards and
// lib/equal_earth.dart. Keep the six-pixel geographic inset at any resolution.
export const worldAsset = "editorial/globe/equal-earth.webp";
// No manual zoom in this overview. Reserve the 3x original for physical map exercises.
export const worldPreview = "editorial/globe/equal-earth-overview.webp";
export const worldWidth = 2060,
  worldHeight = 1008;
export const northing = (t) =>
  t * (1.340264 - 0.081106 * t ** 2 + 0.000893 * t ** 6 + 0.003796 * t ** 8);
export const halfSpan = (t) =>
  (1024 * 1.340264 * Math.cos(t)) /
  (1.340264 -
    3 * 0.081106 * t ** 2 +
    7 * 0.000893 * t ** 6 +
    9 * 0.003796 * t ** 8);
export function project(lon, lat) {
  const t = Math.asin((Math.sqrt(3) / 2) * Math.sin((lat * Math.PI) / 180));
  return [
    1030 + (lon / 180) * halfSpan(t),
    504 - (498 * northing(t)) / northing(Math.PI / 3),
  ];
}
const point = (lon, lat) =>
  project(lon, lat)
    .map((v) => v.toFixed(1))
    .join(",");
const parallel = (lat) => "M" + point(-180, lat) + "L" + point(180, lat);
const meridian = (lon) =>
  "M" + Array.from({ length: 91 }, (_, i) => point(lon, i * 2 - 90)).join("L");
const grid =
  [-60, -30, 30, 60].map(parallel).join("") +
  Array.from({ length: 11 }, (_, i) => meridian(i * 30 - 150)).join("");
export const worldGrid = `<g pointer-events="none" fill="none" stroke="#204d5e">
  <path opacity=".22" stroke-dasharray="4 6" stroke-width=".7" vector-effect="non-scaling-stroke" d="${grid}"/>
  <path opacity=".42" stroke-dasharray="8 4" stroke-width=".9" vector-effect="non-scaling-stroke" d="${parallel(0)}"/>
</g>`;
