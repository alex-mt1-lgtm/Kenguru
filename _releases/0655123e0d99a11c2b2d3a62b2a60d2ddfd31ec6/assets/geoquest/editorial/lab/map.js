export const WIDTH = 800;
export const HEIGHT = 470;

export const h = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

export const unwrap = (lon, around) => lon + 360 * Math.round((around - lon) / 360);
const rad = Math.PI / 180;
const n = (value) => Math.round(value * 10) / 10;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function fitFrame([west, south, east, north], padding = .84) {
  const lon = (west + east) / 2;
  const lat = (south + north) / 2;
  const ratio = Math.max(.42, Math.cos(lat * rad));
  const scale = Math.min(WIDTH / (ratio * Math.max(.01, east - west)), HEIGHT / Math.max(.01, north - south)) * padding;
  return {lon, lat, ratio, scale};
}

export function projector(frame) {
  const {lon, lat, ratio, scale} = frame;
  const sx = scale * ratio;
  const x = (pos) => WIDTH / 2 + (pos - lon) * sx;
  const y = (pos) => HEIGHT / 2 + (lat - pos) * scale;
  return {
    x, y,
    point: (lng, lt) => [x(unwrap(lng, lon)), y(lt)],
    coords: (px, py) => [lon + (px - WIDTH / 2) / sx, lat - (py - HEIGHT / 2) / scale],
    visible: ([w, s, e, north], shift = 0) => x(w + shift) <= WIDTH && x(e + shift) >= 0 && y(north) <= HEIGHT && y(s) >= 0,
  };
}

export function distance(a, b) {
  const lat1 = a[1] * rad;
  const lat2 = b[1] * rad;
  const dt = lat2 - lat1;
  const dl = (a[0] - b[0]) * rad;
  const m = Math.sin(dt / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dl / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(m)));
}

export function areaFrame(region, center, difficulty) {
  const [, , label, polygons] = region ?? ["", "", center, []];
  const [refLon, refLat] = center || label;
  const first = polygons.find(([b]) =>
    refLat >= b[1] - .22 && refLat <= b[3] + .22 &&
    Math.abs(unwrap((b[0] + b[2]) / 2, refLon) - refLon) <= (b[2] - b[0]) / 2 + .22
  )?.[0] || [refLon - .03, refLat - .03, refLon + .03, refLat + .03];
  const size = Math.max(first[2] - first[0], first[3] - first[1]);
  const lon = unwrap((first[0] + first[2]) / 2, refLon);
  const lat = (first[1] + first[3]) / 2;
  const margin = size > .12 ? [2.3, 3.5, 5][difficulty] : [.021, .043, .068][difficulty];
  const width = clamp(size * [1.4, 1.65, 2][difficulty] + margin, margin, 295);
  const midLon = size > 100 ? (refLon + lon) / 2 : lon;
  const midLat = size > 50 ? (refLat + lat) / 2 : lat;
  const span = center ? Math.max(width, Math.abs(refLon - midLon) * 2.35, Math.abs(refLat - midLat) * 3.4) : width;
  return fitFrame([midLon - span / 2, midLat - span / 3, midLon + span / 2, midLat + span / 3], .91);
}

export function pointsFrame(stops, padding = .74) {
  const lons = stops.map((pt) => unwrap(pt[1], stops[0][1]));
  const lats = stops.map((pt) => pt[2]);
  return fitFrame([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)], padding);
}

function renderLine(points, p, shift, close = false) {
  if (!points.length) return "";
  const [first, ...others] = points;
  return "M" + n(p.x(first[0] + shift)) + "," + n(p.y(first[1])) + others.map(([x, y]) => "L" + n(p.x(x + shift)) + "," + n(p.y(y))).join("") + (close ? "Z" : "");
}

function geographicPath(rings, p, frame, closed) {
  let path = "";
  for (const [b, ring] of rings) {
    const middle = (b[0] + b[2]) / 2;
    const shift = unwrap(middle, frame.lon) - middle;
    for (const copy of [shift - 360, shift, shift + 360]) {
      if (!p.visible(b, copy)) continue;
      path += closed ? ring.map((part) => renderLine(part, p, copy, true)).join("") : renderLine(ring, p, copy);
    }
  }
  return path;
}

function graticule(frame, p) {
  const [w, top] = p.coords(0, 0);
  const [e, bottom] = p.coords(WIDTH, HEIGHT);
  const min = Math.max((e - w) / 11, .001);
  const options = [.001, .005, .01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 15, 20, 30, 45, 60, 90];
  const step = options.find((s) => s >= min) || 100;
  let grid = "";
  for (let lon = Math.ceil(w / step) * step; lon < e; lon += step) {
    const x = n(p.x(lon));
    grid += "M" + x + ",0V" + HEIGHT;
  }
  for (let lat = Math.max(-90, Math.ceil(bottom / step) * step); lat < Math.min(top, 90); lat += step) {
    const y = n(p.y(lat));
    grid += "M0," + y + "H" + WIDTH;
  }
  return '<path class="lab-graticule" d="' + grid + '"/>';
}

function terrain(p) {
  return [-720, -360, 0, 360, 720].filter((shift) =>
    p.visible([-180, -90, 180, 90], shift)
  ).map((shift) => '<image x="' + n(p.x(-180 + shift)) + '" y="' + n(p.y(90)) +
    '" width="' + n(p.x(180 + shift) - p.x(-180 + shift)) + '" height="' + n(p.y(-90) - p.y(90)) +
    '" href="editorial/mail-atlas/overview.webp" preserveAspectRatio="none"/>').join("");
}

function compass(p, lat, area) {
  const kmPerUnit = 111.2 * Math.cos(lat * rad) / Math.max(1e-10, p.x(1) - p.x(0));
  const sizes = [.01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
  const km = sizes.filter((size) => size / kmPerUnit <= 116).at(-1) || sizes[0];
  const span = km / kmPerUnit;
  return '<g class="lab-compass" aria-hidden="true"><path d="M762,53V30L754,42M762,30L770,42"/><text x="762" y="23" text-anchor="middle">С</text></g>' +
    (area ? '<g class="lab-scale" aria-hidden="true"><path d="M22,444v7h' + n(span) + 'v-7"/><text x="22" y="438">' +
    (km < 1 ? Math.round(km * 1000) + ' м' : km.toLocaleString("ru") + ' км') + '</text></g>' : "");
}

function mark(m, p) {
  const [x, y] = p.point(m.lon, m.lat);
  if (x < -25 || x > WIDTH + 25 || y < -25 || y > HEIGHT + 25) return "";
  const txt = m.inside ? '<text class="lab-marker-letter" text-anchor="middle" dominant-baseline="central">' + h(m.inside) + '</text>' : '';
  const off = x > WIDTH - 150 ? -17 : 17;
  const anchor = off < 0 ? "end" : "start";
  const label = m.caption ? '<text x="' + off + '" y="' + (m.offsetY ?? -13) + '" text-anchor="' + anchor + '" class="lab-marker-name">' + h(m.caption) + '</text>' : "";
  const action = m.action === undefined ? "" : ' data-map-action="' + h(m.action) + '"';
  return '<g class="lab-marker ' + h(m.className || '') + '" transform="translate(' + n(x) + ' ' + n(y) + ')"' + action +
    '><circle class="lab-marker-hit" r="26"/><circle class="lab-marker-ring" r="' + (m.radius || 12) + '"/>' + txt + label + '</g>';
}

function captionLabels(captions, p) {
  const used = [];
  return captions.map(([label, lon, lat]) => {
    const [x, y] = p.point(lon, lat);
    if (x < 48 || x > WIDTH - 48 || y < 27 || y > HEIGHT - 25 || used.some(([a, b]) => Math.abs(x - a) < 65 && Math.abs(y - b) < 25)) return "";
    used.push([x, y]);
    return '<text class="lab-country-caption" text-anchor="middle" x="' + n(x) + '" y="' + n(y) + '">' + h(label) + '</text>';
  }).join("");
}

export function renderMap(geo, config) {
  const {
    frame, layer = "political", interactive = false, mapLabel = "Географическая карта",
    states = {}, routes = [], marks = [], labels = [], highlightRivers = [],
    activeTarget, cursor, zones, drop = false, borders = true, toggleRivers = true,
  } = config;
  const p = projector(frame);
  const isTerrain = layer === "physical";
  const isBoard = layer === "board";
  const mesh = Object.entries(geo.regions).map(([id, [, , , parts]]) => {
    const path = geographicPath(parts, p, frame, true);
    if (!path) return "";
    const status = states[id] || "";
    return '<path class="lab-map-country ' + h(status) + '" data-country="' + h(id) + '" d="' + path + '"/>';
  }).join("");
  const water = geographicPath(geo.lakes, p, frame, true);
  const riverpaths = toggleRivers ? geo.rivers.map(([name, rank, lines]) => {
    const active = highlightRivers.includes(name);
    if (!active && (frame.scale < 4 || rank > (frame.scale > 22 ? 6 : 3))) return "";
    const path = geographicPath(lines, p, frame, false);
    return path ? '<path class="lab-river-line' + (active ? ' lab-river-active' : '') + '" d="' + path + '"/>' : "";
  }).join("") : "";
  const pieces = zones ? zones.map(({index, rings, placed, outlines}) => {
    const d = geographicPath(rings, p, frame, true);
    return '<path class="lab-zone ' + (placed ? 'placed' : outlines ? 'outline' : '') + '" data-zone="' + index + '" d="' + d + '"/>';
  }).join("") : "";
  const paths = routes.map(({coords, kind}) => {
    const d = coords.map(([lon, lat], i) => {
      const [x, y] = p.point(lon, lat);
      return (i ? "L" : "M") + n(x) + "," + n(y);
    }).join("");
    return '<path class="lab-journey ' + h(kind) + '" d="' + d + '"/>';
  }).join("");
  const crosshair = cursor ? '<g class="lab-cross" transform="translate(' + n(cursor[0]) + ' ' + n(cursor[1]) +
    ')"><circle r="12"/><path d="M-19,0H-7M7,0H19M0,-19V-7M0,7V19"/></g>' : "";
  const aim = activeTarget ? '<circle class="lab-aim" cx="' + n(p.point(...activeTarget)[0]) + '" cy="' + n(p.point(...activeTarget)[1]) + '" r="28"/>' : "";
  return '<svg class="lab-map lab-layer-' + layer + (borders ? "" : " no-borders") + (interactive ? " lab-interactive" : "") + (drop ? " lab-drop" : "") +
    '" viewBox="0 0 ' + WIDTH + ' ' + HEIGHT + '" aria-label="' + h(mapLabel) + '"' +
    (interactive ? ' tabindex="0" aria-describedby="lab-map-instructions"' : ' role="img"') + '><rect class="lab-water" width="' + WIDTH + '" height="' + HEIGHT + '"/>' +
    (isTerrain ? terrain(p) : '') + '<g class="lab-land">' + mesh + '</g>' +
    (!isTerrain && !isBoard ? graticule(frame, p) : '') +
    (!isTerrain && !isBoard ? '<path class="lab-lakes" d="' + water + '"/>' : '') +
    '<g class="lab-rivers">' + riverpaths + '</g>' + pieces + paths + aim + captionLabels(labels, p) +
    marks.map((m) => mark(m, p)).join("") + crosshair + compass(p, frame.lat, !isBoard) + '</svg>';
}

function puzzleRegion(id, geo) {
  if (id === "guf") return geo.regions.fra[3].filter(([b]) => b[0] > -58 && b[2] < -50);
  const [code, kind] = id.split(":");
  const region = geo.regions[code];
  if (!region) return [];
  return region[3].filter(([b]) => {
    if (code === "usa" && kind === "alaska") return b[1] > 49 && (b[2] < -129 || b[0] > 166);
    if (code === "usa" && kind === "main") return b[1] > 23 && b[0] > -131 && b[2] < -65 && b[1] < 50;
    if (code === "can" && kind === "arctic") return b[1] > 61;
    if (code === "can" && kind === "main") return b[1] <= 61;
    return true;
  });
}

export function puzzleZones(geo, puzzle, level) {
  return [puzzle.pieces, puzzle.medium, puzzle.hard][level].map(([label, lon, lat, query], index) => {
    const terms = query.split(";").flatMap((term) => term.startsWith("@") ? [term] : term.split(" "));
    const omitted = terms.filter((id) => id.startsWith("!")).map((id) => id.slice(1));
    const listed = terms.filter((id) => !id.startsWith("!")).flatMap((term) => term.startsWith("@") ?
      Object.entries(geo.regions).filter(([, [continent, subregion]]) => continent === puzzle.continent && subregion === term.slice(1)).map(([id]) => id) : [term]
    ).filter((id) => !omitted.includes(id));
    return {index, label, lon, lat, rings: listed.flatMap((id) => puzzleRegion(id, geo))};
  });
}

export function pieceShape(piece) {
  if (!piece.rings.length) return "";
  const edges = piece.rings.map(([b]) => {
    const center = (b[0] + b[2]) / 2;
    const offset = unwrap(center, piece.lon) - center;
    return [b[0] + offset, b[1], b[2] + offset, b[3]];
  });
  const fit = fitFrame([
    Math.min(...edges.map((b) => b[0])), Math.min(...edges.map((b) => b[1])),
    Math.max(...edges.map((b) => b[2])), Math.max(...edges.map((b) => b[3])),
  ], .88);
  const d = geographicPath(piece.rings, projector(fit), fit, true);
  return '<svg viewBox="0 0 ' + WIDTH + ' ' + HEIGHT + '" aria-hidden="true"><path d="' + d + '"/></svg>';
}

export function normalizeFrame(frame) {
  return {...frame, lon: unwrap(frame.lon, 0), lat: clamp(frame.lat, -88, 88)};
}
