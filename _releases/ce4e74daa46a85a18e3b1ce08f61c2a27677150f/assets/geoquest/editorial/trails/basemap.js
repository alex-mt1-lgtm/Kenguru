import { visibleLinePath } from "./geometry.js";

const atlasDirectory = new URL("../globe/", import.meta.url);
const trailDirectory = new URL("./", import.meta.url);
const copies = [-720, -360, 0, 360, 720];

function image(url, [x, y, width, height]) {
  return `<image x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="none" href="${url.href}"/>`;
}

export function terrain(project, detail) {
  if (project.polar) {
    const radius = project.type === "north" ? 74 : 28;
    const angle = project.type === "north" ? project.centralLon : -project.centralLon;
    const [x, y] = project.screen([0, 0]);
    const url = new URL(`polar-${project.type}.webp`, trailDirectory);
    const relief = image(url, project.rasterBox([-radius, -radius, radius, radius]));
    return `<g transform="rotate(${angle} ${x} ${y})">${relief}</g>`;
  }

  const bounds = [-180, -90, 180, 90];
  const base = new URL("terrain.webp", atlasDirectory);
  const terrain = copies.filter((shift) => project.visible(bounds, shift)).map(
    (shift) => image(base, project.rasterBox(bounds, shift)),
  );
  if (detail || project.scale >= 6) {
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 6; column++) {
        const west = -180 + column * 60;
        const north = 90 - row * 60;
        const tile = [west, north - 60, west + 60, north];
        for (const shift of copies) {
          if (project.visible(tile, shift)) {
            const url = new URL(`terrain-${column}-${row}.webp`, atlasDirectory);
            terrain.push(image(url, project.rasterBox(tile, shift)));
          }
        }
      }
    }
  }
  return terrain.join("");
}

let linework;
export function loadLinework() {
  linework ??= fetch(new URL("linework.json", trailDirectory))
    .then((response) => {
      if (!response.ok) throw new Error("Географические контуры недоступны");
      return response.json();
    })
    .then((layers) => Object.fromEntries(Object.entries(layers).map(([name, shapes]) =>
      [name, shapes.map(([bounds, line]) => {
        const points = [];
        for (let i = 0; i < line.length; i += 2) points.push([line[i], line[i + 1]]);
        return { bounds, points };
      })],
    )))
    .catch((error) => {
      linework = null;
      throw error;
    });
  return linework;
}

export function lineworkPath(features, project, minSize) {
  return features.filter(({ bounds }) => {
    const [west, south, east, north] = bounds;
    return Math.max(east - west, north - south) >= minSize &&
      (project.polar ? project.visible(bounds) : copies.some((shift) => project.visible(bounds, shift)));
  }).map(({ points }) => visibleLinePath(points, project, .65)).join("");
}
