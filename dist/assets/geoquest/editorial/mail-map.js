import { escape as h, json, resource } from "./data-service.js";

// Longitudes are unwrapped around the choices so a Pacific group stays together.
const mod = (x) => ((x % 360) + 360) % 360;
const rad = Math.PI / 180;
const round = (n) => Math.round(n * 10) / 10;
const basins = [
  [-62.5, 14.6, "Карибское море"],
  [-57.8, 15.5, "Атлантический океан"],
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
  let largestArea = -1, ring;
  for (const candidate of rings) {
    const size = area(candidate);
    if (size > largestArea) {
      largestArea = size;
      ring = candidate;
    }
  }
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

function outline(rings) {
  const [w, s, e, n] = bounds(rings.flat());
  const pad = Math.max(e - w, n - s, 1) * 0.10;
  return `<svg width="54" height="58" viewBox="${w-pad} ${s-pad} ${Math.max(e-w,1)+2*pad} ${Math.max(n-s,1)+2*pad}" aria-hidden="true"><path d="${rings.map(ring => "M"+ring.join("L")+"Z").join("")}"/></svg>`;
}

function drawingContext() {
  const surface = typeof document === "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
  return surface.getContext("2d");
}

// Cache only vector paths for the two fixed opening maps. The build and
// fallback share this projection, including winding and off-screen clipping.
export const openingRegions = ["fin-irl-mda-svn", "brb-dma-grd-lca"];
export function projectedPaths(choices, layers, W, H) {
  const { x, y, sx, sy, visible } = project(choices, W, H);
  const linework = (key) => {
    const paths = [];
    for (const [box, rings] of layers[key]) {
      for (const shift of [-360, 0, 360]) {
        if (!visible(box, shift)) continue;
        if (Math.max((box[2] - box[0]) * sx, (box[3] - box[1]) * sy) < 1)
          continue;
        for (const ring of rings) {
          let d = "";
          // A run of points beyond the same edge can be joined outside the
          // viewport. Keep both endpoints for exact crossings and winding.
          let lastX, lastY, side = 0, skipped = false;
          for (let i = 0; i < ring.length; i += 2) {
            const a = x(ring[i] + shift), b = y(ring[i + 1]);
            const edge = a < -5 ? 1 : a > W + 5 ? 2 : b < -5 ? 3 : b > H + 5 ? 4 : 0;
            if (edge && edge === side) skipped = true;
            else {
              if (skipped) d += "L" + lastX + " " + lastY;
              d += (i ? "L" : "M") + a + " " + b;
              skipped = false;
            }
            lastX = a;
            lastY = b;
            side = edge;
          }
          if (skipped) d += "L" + lastX + " " + lastY;
          paths.push(d + (key === "rivers" ? "" : "Z"));
        }
      }
    }
    return paths.join("");
  };
  return {land: linework("land"), rivers: linework("rivers"), lakes: linework("lakes")};
}

function scene(choices, paths, W, H) {
  const { x, y, sx, sy, lat, lon, offset, visible } = project(choices, W, H);
  const ctx = drawingContext();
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
    const largest = rings.reduce((a,b) => a.length > b.length ? a : b);
    const anchor = marker(rings, ctx);
    const box = anchor.radius < 19 ? bounds(rings.flat()) : null;
    return { id: c.countryId, d: paths.join(""), thumbnail: outline([largest]), box, ...anchor };
  });
  const tiles = [];
  if (sy < 13) {
    for (const shift of [-360, 0, 360]) {
      if (!visible([-180, -90, 180, 90], shift)) continue;
      tiles.push(
        `<image decoding="async" x="${x(-180 + shift)}" y="${y(90)}" width="${360 * sx}" height="${180 * sy}" preserveAspectRatio="none" href="editorial/mail-atlas/overview.webp"/>`,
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
            `<image decoding="async" x="${x(w)}" y="${y(n)}" width="${x(w + 30) - x(w) + 0.25}" height="${y(n - 30) - y(n) + 0.25}" preserveAspectRatio="none" href="editorial/mail-atlas/${i}-${j}.webp"/>`,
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
  const shorePath = paths.land;
  const base = `<g class="atlas-base" aria-hidden="true" pointer-events="none">
    <path class="shores" d="${shorePath}"/>
    <g class="terrain">${tiles.join("")}</g>
    <path class="rivers" d="${paths.rivers}"/>
    <path class="lakes" d="${paths.lakes}"/>
    <path class="gridlines" d="${grid}"/>
  </g>`;
  return {
    base,
    land: new Path2D(shorePath),
    options,
    bar,
    km,
    waters: basins.map(([a, b, label]) => [x(a + offset(a)), y(b), label]),
    landmarks: [[-61, 14.65, "Мартиника"], [-61.2, 13.3, "Сент-Винсент"]].map(([a,b,name]) =>
      [x(a + offset(a)), y(b), name]),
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

// A review and the next question can be in flight together.
const scenes = new Map();
const outlines = "editorial/mail-atlas/outlines/";
export function countryOutline(id) {
  if (!/^[a-z]{3}$/.test(id)) throw Error("Неизвестный код страны.");
  return json(outlines + id + ".json", async () => {
    // Browsers without a gzip stream read one original source per country.
    const sources = await json(outlines + "sources.json");
    const data = await json(sources[id]);
    const match = [...data.countries, ...data.contextCountries || []].find(c => c.countryId === id);
    if (!match) throw Error("Нет контура страны.");
    return match;
  });
}

export async function mailAtlas({ids, compact, selected, correct, countries, letters}) {
  const W = compact ? 510 : 856, H = compact ? 442 : 523;
  const key = W + ":" + ids.join();
  let pending = scenes.get(key);
  if (!pending) {
    const region = [...ids].sort().join("-");
    const shapes = Promise.all(ids.map(countryOutline));
    const build = async () => {
      const [choices, layers] = await Promise.all([shapes, json("editorial/mail-atlas/layers.json")]);
      return projectedPaths(choices, layers, W, H);
    };
    const paths = openingRegions.includes(region)
      ? json(`editorial/mail-atlas/${region}-${W}.json`, build)
      : build();
    pending = Promise.all([shapes, paths]).then(([choices, data]) => {
      if (choices.some((c, i) => c?.countryId !== ids[i])) throw Error("Неизвестный контур.");
      return scene(choices, data, W, H);
    });
    scenes.set(key,pending);
    if (scenes.size>2) scenes.delete(scenes.keys().next().value);
    pending.catch(()=>{ if (scenes.get(key)===pending) scenes.delete(key); });
  }
  const { base, land, options, bar, km, waters, landmarks } = await pending;
  const islets = options.every(option => option.radius < 19);
  const thumbnails = options.map(option => option.thumbnail);
  const labelOffsets = options.some(o => o.id === "lca") ? {
    dma: [-115, 0], lca: [-150, 0], grd: [-117, -51], brb: [105, 1],
  } : options.some(o => o.id === "irl") ? {
    fin: [-112, -35], irl: [-125, 0], svn: [-52, 28], mda: [80, -29],
  } : options.some(o => o.id === "jpn") ? {
    chn: [0, 0], mng: [0, 0], kor: [0, 65], jpn: [105, 64],
  } : {};
  const ctx = drawingContext();
  const leaders = [];
  const taken = [
    [W - 38, 50, 36, 66],
    [26 + bar / 2, H - 34, bar + 36, 58],
  ];
  // Reserve landmarks before choosing the positions of buttons and flags.
  const islandNames = [];
  if (options.some(option => option.id === "lca")) {
    const size = compact ? 19 : 16;
    ctx.font = "bold " + size + "px Arial";
    for (const [x, y, name] of landmarks) {
      // A clear label is not enough if the callout obscures its island.
      taken.push([x, y, compact ? 26 : 34, compact ? 34 : 45]);
      const width = Math.ceil(ctx.measureText(name).width) + 14;
      if (x < 20 || x + width + 25 > W || y < 15 || y > H - 30) continue;
      const baseline = compact && name === "Сент-Винсент" ? y - 17 : y;
      taken.push([x + 22 + width / 2, baseline - 4, width, size + 8]);
      if (baseline !== y) {
        // Join the raised label to the unmarked island, not the selectable one above it.
        islandNames.push(`<path d="M${x+6} ${y-2} L${x+23} ${baseline+2}" fill="none" stroke="#47625c" stroke-width="1.6" pointer-events="none"/>`);
      }
      islandNames.push(`<text class="v12-island-name" style="font-size:${size}px" x="${x+25}" y="${baseline}">${h(name)}</text>`);
    }
  }
  const fixed = taken.length;
  const free = (x, y, w, h) =>
    x > w / 2 + 7 &&
    x < W - w / 2 - 7 &&
    y > h / 2 + 7 &&
    y < H - h / 2 - 7 &&
    // Keep the whole island visible after a letter becomes a longer name.
    (!islets || options.every(({box: [left, top, right, bottom]}) =>
      x + w/2 < left - 7 || x - w/2 > right + 7 ||
      y + h/2 < top - 7 || y - h/2 > bottom + 7)) &&
    taken.every(
      ([a, b, c, d]) =>
        Math.abs(a - x) > (w + c) / 2 + 6 || Math.abs(b - y) > (h + d) / 2 + 6,
    );
  const shapes = options
    .map(
      ({ id, d }, i) =>
        `<path class="country ${selected === id ? "picked" : ""}" d="${d}" ${correct ? "" : `data-act="country"`} data-value="${h(id)}" aria-hidden="true"/>`,
    )
    .join("");
  // Prefer open water for callouts. Never let a label hide another answer.
  const silhouettes = options.map((o) => new Path2D(o.d));
  // If a small cluster has no clear exit for its last label, try that label first.
  function placeLabels(order) {
    taken.length = fixed;
    leaders.length = 0;
    let blocked = null;
    const tags = [];
    for (const i of order) {
      const { x, y, id, radius } = options[i];
      const answered = !!correct;
      const name = answered
        ? countries.get(id).nameRu
        : letters[i];
      const size = answered ? (compact ? 24 : 16) : compact ? 30 : 24;
      ctx.font = "bold " + size + "px Arial";
      const nameWidth = ctx.measureText(name).width;
      const height = answered ? (compact ? 47 : 42) : (compact ? 82 : islets ? 77 : 48);
      const width = answered
        ? Math.min(W * 0.69, Math.ceil(nameWidth) + (compact ? 108 : 80))
        : islets ? height + 32 : height;
      let a = x,
        b = y;
      const desired = compact ? (id === "irl" && !answered ? [-72, -65] : null) : labelOffsets[id];
      if (desired && free(x + desired[0], y + desired[1], width, height)) {
        a = round(x + desired[0]);
        b = round(y + desired[1]);
      } else if (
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
      const left = a - width / 2;
      const flagWidth = compact ? 45 : 38;
      const f = answered ? countries.get(id).flag : null;
      const content = answered
        ? `<text class="v12-map-letter" x="${left + 17}" y="${b}">${letters[i]}</text>
           <image href="${h(resource(f.asset))}" x="${left + 35}" y="${b - 12}" width="${flagWidth}" height="24"/>
           <text class="v12-map-name" x="${left + 41 + flagWidth}" y="${b}" style="font-size:${size}px"
           ${nameWidth > width - 50 - flagWidth ? `textLength="${width - 50 - flagWidth}" lengthAdjust="spacingAndGlyphs"` : ""}>${h(name)}</text>`
        : islets ? `<text x="${left+24}" y="${b}" style="font-size:${size}px">${letters[i]}</text>
           <g class="v12-map-mini" transform="translate(${left + 44} ${b - 29})">${thumbnails[i]}</g>`
        : `<text x="${a}" y="${b}" style="font-size:${size}px">${letters[i]}</text>`;
      const access = answered
        ? `aria-label="${letters[i]} — ${h(name)}${state === "right" ? ", верный ответ" : state === "wrong" ? ", твой ответ" : ""}" role="img"`
        : `tabindex="0" role="button" aria-label="Страна ${letters[i]}" aria-pressed="${id === selected}" data-act="country" data-value="${h(id)}"`;
      const inset = compact && !answered && !islets ? 11 : 0;
      tags[i] = `<g class="choice-tag ${state}" ${access}>
        ${a === x && b === y ? "" : `${compact ? `<path class="callout-halo" d="M${x} ${y}L${a} ${b}"/>` : ""}<path d="M${x} ${y}L${a} ${b}"/><circle cx="${x}" cy="${y}" r="${compact ? 2.4 : 3.5}"/>`}
        ${inset ? `<rect x="${left}" y="${b - height / 2}" width="${width}" height="${height}" rx="${height / 2}" opacity="0" pointer-events="all"/>` : ""}
        <rect x="${left+inset}" y="${b - height / 2+inset}" width="${width-2*inset}" height="${height-2*inset}" rx="${answered ? 6 : islets ? 10 : height / 2}"/>
        ${content}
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
  // The static relief has its own paint layer, with the exact same viewBox
  // as the interactive countries. Selecting a country only paints the top SVG.
  const svg = `<div class="regional-layers">
    <svg class="regional regional-ground" aria-hidden="true" viewBox="0 0 ${W} ${H}" fill-rule="evenodd">${base}</svg>
    <svg class="map-pick regional" role="group" aria-label="${correct ? "Результат на карте" : "Выбери страну на карте"}" viewBox="0 0 ${W} ${H}" fill-rule="evenodd">
    ${shapes}${seas.join("")}${islandNames.join("")}
    <g class="direction" aria-hidden="true" transform="translate(${W - 38} 48)">
      <text y="-13">С</text><path fill="#244849" d="M0 -6L-10 27 0 20Z"/><path fill="#fffef6" d="M0 -6L10 27 0 20Z"/>
    </g>
    ${km ? `<g class="scale-bar" transform="translate(22 ${H - 20})" aria-hidden="true"><path d="M0 -6V0H${bar}V-6 M${bar / 2} -4V0"/><text x="${bar / 2}" y="-11">${km} км</text></g>` : ""}
    ${labels}</svg></div>`;
  return { svg, islets, thumbnails };
}
