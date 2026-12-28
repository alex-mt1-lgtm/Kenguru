import { escape as h, json } from "./data-service.js";

// Longitudes are unwrapped around the choices so a Pacific group stays together.
const mod = (x) => ((x % 360) + 360) % 360;
const rad = Math.PI / 180;
const round = (n) => Math.round(n * 10) / 10;
const basins = [
  [-79, 15, "Карибское море"],
  [-91, 24, "Мексиканский залив"],
  [89, 14, "Бенгальский залив"],
  [65, 13, "Аравийское море"],
  [114, 14, "Южно-Китайское море"],
  [136, 40, "Японское море"],
  [166, 53, "Берингово море"],
  [155, -36, "Тасманово море"],
  [15, 35, "Средиземное море"],
  [34, 43, "Чёрное море"],
  [3, 56, "Северное море"],
  [19, 57, "Балтийское море"],
  [0, 70, "Норвежское море"],
  [-42, 37, "Атлантический океан"],
  [-24, -19, "Атлантический океан"],
  [-111, 10, "Тихий океан"],
  [-96, -20, "Тихий океан"],
  [160, 21, "Тихий океан"],
  [-169, -12, "Тихий океан"],
  [80, -19, "Индийский океан"],
  [62, -8, "Индийский океан"],
  [31, 76, "Северный Ледовитый океан"],
];

function bounds(ring) {
  let w = Infinity,
    e = -Infinity,
    s = Infinity,
    n = -Infinity;
  for (const [x, y] of ring) {
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  return [w, s, e, n];
}

function project(choices, width, height) {
  const boxes = choices.flatMap((c) => c.polygons.map(([r]) => bounds(r)));
  const centers = boxes
    .map(([w, , e]) => mod((w + e) / 2))
    .sort((a, b) => a - b);
  let gap = -1,
    start = 0;
  centers.forEach((x, i) => {
    const d = x - (i ? centers[i - 1] : centers.at(-1) - 360);
    if (d > gap) {
      gap = d;
      start = x;
    }
  });
  let west = Infinity,
    east = -Infinity,
    south = 90,
    north = -90;
  for (const [w, s, e, n] of boxes) {
    const mid = (w + e) / 2,
      shift = start + mod(mid - start + 1e-7) - mid;
    west = Math.min(west, w + shift);
    east = Math.max(east, e + shift);
    south = Math.min(south, s);
    north = Math.max(north, n);
  }
  let lat = (north + south) / 2;
  const lon = mod((east + west) / 2 + 180) - 180;
  const ratio = Math.max(0.36, Math.cos(lat * rad));
  const sy = Math.min(
    (width * 0.82) / (Math.max(1, east - west) * ratio),
    (height * 0.75) / Math.max(1, north - south),
  );
  // At continental scales, shift the frame towards the equator if it extends past a pole.
  const poleLimit = Math.max(0, 90 - height / (2 * sy));
  lat = Math.min(poleLimit, Math.max(-poleLimit, lat));
  const sx = sy * ratio;
  const x = (v) => round(width / 2 + (v - lon) * sx),
    y = (v) => round(height / 2 + (lat - v) * sy);
  const offset = (mid) => 360 * Math.round((lon - mid) / 360);
  const visible = ([w, s, e, n], shift) =>
    x(w + shift) < width && x(e + shift) > 0 && y(n) < height && y(s) > 0;
  return { x, y, sx, sy, lat, lon, offset, visible };
}

// Pick an interior point of the largest polygon, even on a concave coastline.
function marker(rings, ctx) {
  const area = (row) =>
    Math.abs(
      row.reduce((total, [x, y], i) => {
        const p = row[i - 1] || row.at(-1);
        return total + x * p[1] - y * p[0];
      }, 0),
    );
  const ring = rings.reduce((best, r) => (area(r) > area(best) ? r : best));
  let max = -1,
    point = ring[0];
  const path = new Path2D("M" + ring.join("L") + "Z");
  const [left, bottom, right, top] = bounds(ring);
  for (let i = 0; i < 17; i++)
    for (let j = 0; j < 17; j++) {
      const x = left + ((right - left) * (i + 0.5)) / 17,
        y = bottom + ((top - bottom) * (j + 0.5)) / 17;
      if (!ctx.isPointInPath(path, x, y)) continue;
      let distance = Infinity;
      for (let k = 1; k < ring.length; k++) {
        const [u, v] = ring[k - 1],
          dx = ring[k][0] - u,
          dy = ring[k][1] - v;
        const t = Math.min(
          1,
          Math.max(0, ((x - u) * dx + (y - v) * dy) / (dx * dx + dy * dy || 1)),
        );
        distance = Math.min(
          distance,
          (x - u - dx * t) ** 2 + (y - v - dy * t) ** 2,
        );
        if (distance <= max) break;
      }
      if (distance > max) {
        max = distance;
        point = [x, y];
      }
    }
  return {
    x: round(point[0]),
    y: round(point[1]),
    radius: Math.sqrt(Math.max(0, max)),
  };
}

function scene(choices, layers, W, H) {
  const { x, y, sx, sy, lat, lon, offset, visible } = project(choices, W, H);
  const ctx = document.createElement("canvas").getContext("2d");
  const options = choices.map((c) => {
    const rings = [],
      paths = [];
    for (const poly of c.polygons) {
      const [w, , e] = bounds(poly[0]),
        shift = offset((w + e) / 2);
      for (const [i, ring] of poly.entries()) {
        const pts = ring.map(([a, b]) => [x(a + shift), y(b)]);
        if (!i) rings.push(pts);
        paths.push("M" + pts.join("L") + "Z");
      }
    }
    return { id: c.countryId, d: paths.join(""), ...marker(rings, ctx) };
  });
  const linework = (key) => {
    const paths = [];
    for (const [box, rings] of layers[key]) {
      for (const shift of [-360, 0, 360]) {
        if (!visible(box, shift)) continue;
        if (Math.max((box[2] - box[0]) * sx, (box[3] - box[1]) * sy) < 1)
          continue;
        for (const ring of rings) {
          let d = "";
          for (let i = 0; i < ring.length; i += 2)
            d += (i ? "L" : "M") + x(ring[i] + shift) + " " + y(ring[i + 1]);
          paths.push(d + (key === "rivers" ? "" : "Z"));
        }
      }
    }
    return paths.join("");
  };
  const tiles = [];
  if (sy < 13) {
    for (const shift of [-360, 0, 360]) {
      if (!visible([-180, -90, 180, 90], shift)) continue;
      tiles.push(
        `<image x="${x(-180 + shift)}" y="${y(90)}" width="${360 * sx}" height="${180 * sy}" preserveAspectRatio="none" href="editorial/mail-atlas/overview.webp"/>`,
      );
    }
  } else
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 6; j++) {
        const n = 90 - j * 30;
        for (const shift of [-360, 0, 360]) {
          const w = i * 30 - 180 + shift;
          if (!visible([w, n - 30, w + 30, n], 0)) continue;
          tiles.push(
            `<image x="${x(w)}" y="${y(n)}" width="${x(w + 30) - x(w) + 0.25}" height="${y(n - 30) - y(n) + 0.25}" preserveAspectRatio="none" href="editorial/mail-atlas/${i}-${j}.webp"/>`,
          );
        }
      }
  let grid = "";
  const step =
    [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60].find((a) => a * sx > W / 10) ||
    60;
  for (let a = Math.ceil((lon - W / 2 / sx) / step) * step; x(a) < W; a += step)
    grid += "M" + x(a) + " 0V" + H;
  for (let a = Math.ceil((lat - H / 2 / sy) / step) * step; y(a) > 0; a += step)
    grid += "M0 " + y(a) + "H" + W;
  const km =
    [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]
      .filter((d) => (d * sy) / 111.2 < W * 0.18)
      .at(-1) || 1;
  const bar = round((km * sy) / 111.2);
  const shorePath = linework("land");
  const base = `<g class="atlas-base" aria-hidden="true" pointer-events="none">
    <path class="shores" d="${shorePath}"/>
    <g class="terrain">${tiles.join("")}</g>
    <path class="rivers" d="${linework("rivers")}"/>
    <path class="lakes" d="${linework("lakes")}"/>
    <path class="gridlines" d="${grid}"/>
  </g>`;
  return {
    base,
    land: new Path2D(shorePath),
    options,
    bar,
    km,
    waters: basins.map(([a, b, label]) => [x(a + offset(a)), y(b), label]),
  };
}

// Project the line and the padded label onto the x, y and line-normal axes.
function cutsLabel([x, y, u, v], [a, b, w, h]) {
  const dx = u - x,
    dy = v - y;
  const halfW = w / 2 + 3,
    halfH = h / 2 + 3;
  return (
    Math.abs(a - (x + u) / 2) <= halfW + Math.abs(dx) / 2 &&
    Math.abs(b - (y + v) / 2) <= halfH + Math.abs(dy) / 2 &&
    Math.abs((a - x) * dy - (b - y) * dx) <=
      halfW * Math.abs(dy) + halfH * Math.abs(dx)
  );
}

function crosses([x, y, u, v], [a, b, c, d]) {
  const side = (p, q) => (p - x) * (v - y) - (q - y) * (u - x);
  const other = (p, q) => (p - a) * (d - b) - (q - b) * (c - a);
  return side(a, b) * side(c, d) < 0 && other(x, y) * other(u, v) < 0;
}

let cached;
export async function mailAtlas(choices, selected, correct, countries, letters = "АБВГДЕ") {
  const compact = matchMedia("(max-width: 760px)").matches;
  const W = compact ? 510 : 900,
    H = compact ? 412 : 550;
  const layers = await json("editorial/mail-atlas/layers.json");
  const key = W + ":" + choices.map((c) => c.countryId).join();
  if (cached?.key !== key) cached = { key, ...scene(choices, layers, W, H) };
  const { base, land, options, bar, km, waters } = cached;
  const ctx = document.createElement("canvas").getContext("2d");
  const leaders = [];
  const taken = [
    [W - 38, 50, 36, 66],
    [26 + bar / 2, H - 34, bar + 36, 58],
  ];
  const free = (x, y, w, h) =>
    x > w / 2 + 7 &&
    x < W - w / 2 - 7 &&
    y > h / 2 + 7 &&
    y < H - h / 2 - 7 &&
    taken.every(
      ([a, b, c, d]) =>
        Math.abs(a - x) > (w + c) / 2 + 6 || Math.abs(b - y) > (h + d) / 2 + 6,
    );
  const shapes = options
    .map(
      ({ id, d }, i) =>
        `<path class="country ${selected === id ? "picked" : ""}" d="${d}" tabindex="0" role="button" aria-label="Страна ${letters[i]}${correct ? ` — ${h(countries.get(id).nameRu)}` : ""}" data-act="country" data-value="${h(id)}"/>`,
    )
    .join("");
  // Prefer open water for callouts. Never let a label hide another answer.
  const silhouettes = options.map((o) => new Path2D(o.d));
  // If a small cluster has no clear exit for its last label, try that label first.
  function placeLabels(order) {
    taken.length = 2;
    leaders.length = 0;
    let blocked = null;
    const tags = [];
    for (const i of order) {
      const { x, y, id, radius } = options[i];
      const answered = !!correct;
      const name = answered
        ? countries.get(id).nameRu
        : letters[i];
      const size = answered ? (compact ? 21 : 18) : compact ? 27 : 24;
      ctx.font = "bold " + size + "px Arial";
      const height = answered ? (compact ? 44 : 36) : (compact ? 66 : 54);
      const width = answered
        ? Math.min(W * 0.62, Math.ceil(ctx.measureText(name).width) + 28)
        : height;
      let a = x,
        b = y;
      if (
        radius < width * 0.52 ||
        !free(x, y, width, height) ||
        leaders.some((line) => cutsLabel(line, [x, y, width, height]))
      ) {
        let best = Infinity;
        for (let r = height * 1.2; r < W && r < best; r += 16) {
          for (const angle of [
            90, -90, -45, 45, -135, 135, 0, 180, 155, -155, 25, -25, 115, -115,
            65, -65,
          ]) {
            const left = width / 2 + 9;
            const cx = x + (r + (width - height) / 2) * Math.cos(angle * rad);
            const u = round(
              answered ? Math.min(W - left, Math.max(left, cx)) : cx,
            );
            const v = round(y + r * Math.sin(angle * rad));
            if (
              !free(u, v, width, height) ||
              options.some(
                (p) =>
                  Math.abs(u - p.x) < width / 2 + 8 &&
                  Math.abs(v - p.y) < height / 2 + 8,
              )
            )
              continue;
            // Keep both ends of existing callouts visible when adding longer names.
            const cuts =
              (taken.some((box) => cutsLabel([x, y, u, v], box)) ||
                leaders.some(
                  (line) =>
                    cutsLabel(line, [u, v, width, height]) ||
                    crosses(line, [x, y, u, v]),
                ));
            let cost = r + (cuts ? W : 0);
            if (cost >= best) continue;
            for (const dx of [-0.44, 0, 0.44])
              for (const dy of [-0.39, 0, 0.39]) {
                const px = u + dx * width,
                  py = v + dy * height;
                if (
                  silhouettes.some((poly) =>
                    ctx.isPointInPath(poly, px, py, "evenodd"),
                  )
                )
                  cost += 16;
              }
            if (ctx.isPointInPath(land, u, v, "evenodd")) cost += 17;
            if (cost < best) {
              a = u;
              b = v;
              best = cost;
            }
          }
        }
        if (best >= W) blocked = i;
      }
      taken.push([a, b, width, height]);
      const inside = a === x && b === y;
      if (!inside) leaders.push([x, y, a, b]);
      const state = answered
        ? correct === id
          ? "right"
          : id === selected
            ? "wrong"
            : ""
        : id === selected
          ? "chosen"
          : "";
      tags[i] =
        `<g class="choice-tag ${state}" aria-hidden="true" ${answered ? "" : `data-act="country" data-value="${h(id)}"`}>
      ${a === x && b === y ? "" : `<path d="M${x} ${y}L${a} ${b}"/><circle cx="${x}" cy="${y}" r="3.5"/>`}
      <rect x="${a - width / 2}" y="${b - height / 2}" width="${width}" height="${height}" rx="${answered ? 6 : height / 2}"/>
      <text x="${a}" y="${b}" style="font-size:${size}px" ${answered && ctx.measureText(name).width > width - 20 ? `textLength="${width - 20}" lengthAdjust="spacingAndGlyphs"` : ""}>${h(name)}</text>
    </g>`;
    }
    return { blocked, labels: tags.join("") };
  }
  let order = options.map((_, i) => i);
  let result = placeLabels(order);
  for (let pass = 1; result.blocked !== null && pass < options.length; pass++) {
    order =
      pass === 1
        ? order.reverse()
        : [result.blocked, ...order.filter((i) => i !== result.blocked)];
    result = placeLabels(order);
  }
  const { labels } = result;
  const seas = [];

  ctx.font = "italic 19px Georgia";
  for (const [a, b, label] of waters) {
    const w = ctx.measureText(label).width + label.length * 1.5;
    if (
      seas.length >= (compact ? 2 : 4) ||
      !free(a, b, w, 26) ||
      leaders.some((line) => cutsLabel(line, [a, b, w, 26])) ||
      seas.some((s) => s.includes(label))
    )
      continue;
    let water = true;
    for (let u = a - w / 2; u <= a + w / 2; u += 10)
      if (ctx.isPointInPath(land, u, b, "evenodd")) water = false;
    if (!water) continue;
    taken.push([a, b, w, 26]);
    seas.push(`<text class="sea-name" x="${a}" y="${b}">${label}</text>`);
  }
  return `<svg class="map-pick regional" role="group" aria-label="${correct ? "Результат на карте" : "Выбери страну на карте"}" viewBox="0 0 ${W} ${H}" fill-rule="evenodd">
    ${base}${shapes}${seas.join("")}
    <g class="direction" aria-hidden="true" transform="translate(${W - 38} 48)">
      <text y="-13">С</text><path fill="#244849" d="M0 -6L-10 27 0 20Z"/><path fill="#fffef6" d="M0 -6L10 27 0 20Z"/>
    </g>
    ${km ? `<g class="scale-bar" transform="translate(22 ${H - 20})" aria-hidden="true"><path d="M0 -6V0H${bar}V-6 M${bar / 2} -4V0"/><text x="${bar / 2}" y="-11">${km} км</text></g>` : ""}
    ${labels}</svg>`;
}
