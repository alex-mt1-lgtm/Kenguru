export const width = 760;
export const height = 460;
const radians = Math.PI / 180;

function wrap(lon) {
  return ((lon + 180) % 360 + 360) % 360 - 180;
}

function rawPoint([lon, lat], type, centralLon) {
  const offset = wrap(lon - centralLon);
  if (type === "north" || type === "south") {
    const pole = type === "north" ? 1 : -1;
    const radius = 90 - pole * lat;
    return [radius * Math.sin(offset * radians), -pole * radius * Math.cos(offset * radians)];
  }
  return [offset, lat];
}

export function projection(view, focus) {
  const [type, centralLon, west, south, east, north] = view;
  const polar = type === "north" || type === "south";
  const raw = (point) => rawPoint(point, type, centralLon);
  const center = focus ? raw(focus) : [(west + east) / 2, (south + north) / 2];
  const scale = Math.min(width / (east - west), height / (north - south)) * (focus ? 2.4 : 1);

  const screen = ([x, y]) => [
    width / 2 + (x - center[0]) * scale,
    height / 2 - (y - center[1]) * scale,
  ];

  function line(points) {
    let previous;
    return points.map((point) => {
      const [rawX, y] = raw(point);
      const x = polar || previous === undefined ? rawX : previous + wrap(rawX - previous);
      previous = x;
      return screen([x, y]);
    });
  }

  const span = scale * 360;
  function copies(points) {
    if (polar) return [0];
    const xs = points.map(([x]) => x);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const westCopy = Math.ceil((-25 - right) / span);
    const eastCopy = Math.floor((width + 25 - left) / span);
    return Array.from({ length: Math.max(0, eastCopy - westCopy + 1) }, (_, i) => (westCopy + i) * span);
  }

  function marker(point) {
    const [x, y] = point;
    return [polar ? x : x + Math.round((width / 2 - x) / span) * span, y];
  }

  const [left, bottom, right, top] = [
    center[0] - width / (2 * scale), center[1] - height / (2 * scale),
    center[0] + width / (2 * scale), center[1] + height / (2 * scale),
  ];

  function visible([west, south, east, north], shift = 0) {
    if (polar) {
      const radius = Math.hypot(Math.max(Math.abs(left), Math.abs(right)), Math.max(Math.abs(bottom), Math.abs(top)));
      return type === "north" ? north >= 90 - radius : south <= radius - 90;
    }
    return west + shift - centralLon <= right && east + shift - centralLon >= left && south <= top && north >= bottom;
  }

  function rasterBox([west, south, east, north], shift = 0) {
    const offset = polar ? 0 : centralLon - shift;
    const [x, y] = screen([west - offset, north]);
    return [x, y, (east - west) * scale, (north - south) * scale];
  }

  return {
    type, centralLon, scale, polar, screen, rasterBox, visible,
    point: (point) => marker(screen(raw(point))), line, copies, marker,
  };
}

export function path(points, shift = 0) {
  return points.map(([x, y], index) => `${index ? "L" : "M"}${(x + shift).toFixed(1)} ${y.toFixed(1)}`).join("");
}

export function linePath(points, project) {
  const projected = project.line(points);
  return project.copies(projected).map((shift) => path(projected, shift)).join("");
}

export function visibleLinePath(points, project, precision) {
  const projected = project.line(points);
  const reduced = [projected[0]];
  for (let i = 1; i < projected.length - 1; i++) {
    const [x, y] = projected[i];
    const [lastX, lastY] = reduced.at(-1);
    if (Math.abs(x - lastX) + Math.abs(y - lastY) >= precision) reduced.push(projected[i]);
  }
  reduced.push(projected.at(-1));
  return project.copies(reduced).map((shift) => {
    let current = "";
    let inFrame = false;
    for (let i = 1; i < reduced.length; i++) {
      const previous = reduced[i - 1];
      const point = reduced[i];
      const left = Math.min(previous[0], point[0]) + shift;
      const right = Math.max(previous[0], point[0]) + shift;
      const top = Math.min(previous[1], point[1]);
      const bottom = Math.max(previous[1], point[1]);
      if (left > width + 2 || right < -2 || top > height + 2 || bottom < -2) {
        inFrame = false;
        continue;
      }
      if (!inFrame) current += path([previous], shift);
      current += `L${(point[0] + shift).toFixed(1)} ${point[1].toFixed(1)}`;
      inFrame = true;
    }
    return current;
  }).join("");
}

export function gridPath(project, view, close) {
  const step = close ? 10 : 20;
  const latitudes = [];
  const low = view[0] === "north" ? 35 : -85;
  const high = view[0] === "south" ? -45 : 85;
  const latitudeStep = close ? (view[0] === "south" ? 2 : 5) : 10;
  for (let lat = Math.ceil(low / latitudeStep) * latitudeStep; lat <= high; lat += latitudeStep) {
    latitudes.push(lat);
  }
  const grid = latitudes.map((lat) =>
    Array.from({ length: 73 }, (_, index) => [-180 + index * 5, lat]),
  );
  for (let lon = -180; lon < 180; lon += step) {
    const from = view[0] === "north" ? 34 : -90;
    const to = view[0] === "south" ? -45 : 90;
    grid.push([[lon, from], [lon, to]]);
  }
  return grid.map((line) => linePath(line, project)).join("");
}

export function measuredPath(points) {
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i];
    const [previousX, previousY] = points[i - 1];
    distances.push(distances[i - 1] + Math.hypot(x - previousX, y - previousY));
  }
  return { points, distances };
}

export function progressAt({ points, distances }, distance) {
  const start = Math.max(0, distances.findLastIndex((value) => value <= distance));
  const point = points[start];
  const next = points[start + 1];
  if (!next || distances[start] === distance) return { start, point };

  const ratio = (distance - distances[start]) / (distances[start + 1] - distances[start]);
  return {
    start,
    point: [point[0] + (next[0] - point[0]) * ratio, point[1] + (next[1] - point[1]) * ratio],
  };
}
