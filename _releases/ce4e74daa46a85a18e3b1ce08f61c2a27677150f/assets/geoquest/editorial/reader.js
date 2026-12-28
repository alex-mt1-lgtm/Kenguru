import "./sheet.js";

const chapterAreas = {
  nansen: {
    Н09: {
      key: "sledge",
      label: "Примерный участок пути к Земле Франца-Иосифа",
      bounds: [0.681, 0.452, 0.716, 0.579],
      focusBounds: [0.61, 0.369, 0.803, 0.647],
    },
  },
  humboldt_bonpland: {
    Г09: {
      key: "valencia",
      label: "Район озера Валенсия",
      bounds: [0.486, 0.228, 0.502, 0.244],
      focusBounds: [0.438, 0.161, 0.582, 0.309],
    },
  },
};

export function chapterDate(chapter, period) {
  const label = chapter.locationTimeLabel || "";
  const years = [
    ...new Set(label.match(/\b\d{3,4}(?:-[хе])?(?!\d)/g) || []),
  ].map((year) => year.replace(/-х$/, "-е"));
  if (years.length) {
    if (label.includes("публикация исследования")) return years.join(", ");
    if (label.includes("замысел")) return years.join(", ");
    const prefix =
      new RegExp(`(?:около|примерно) ${years[0]}\\b`).test(label) &&
      years.length === 1
        ? "около "
        : "";
    return prefix + years.join("–");
  }
  const centuries = [...new Set(label.match(/\b[IVX]+(?= века| век)/g) || [])];
  return centuries.length
    ? centuries.join(", ") + (centuries.length > 1 ? " вв." : " век")
    : period;
}

// Coordinates on the 600 × 400 layout of each expedition poster.
// Keep adjacent illustrations out of the initial view. Manual zoom still
// has access to the full sheet, including photographs and notes.
const mapPanels = {
  cook: [20, 55, 580, 326],
  marco_polo: [48, 48, 552, 313],
  amundsen_scott: [194, 117, 407, 320],
  bering_chirikov: [97, 62, 504, 234],
  humboldt_bonpland: [126, 74, 464, 269],
  zheng_he: [125, 82, 572, 288],
  columbus: [14, 62, 405, 269],
  norge: [230, 65, 570, 237],
  erik_vinland: [15, 66, 408, 299],
};

// Inset maps and their keys must stay together, even when the pin
// is near the edge. Each rectangle includes a small margin for labels.
const details = {
  cook: { world_route: [435, 331, 586, 391] },
  marco_polo: { lapis: [231, 329, 332, 389] },
  magellan_elcano: {
    san_julian: [388, 182, 583, 301],
    patagonia_coast: [388, 182, 583, 301],
    plata: [389, 177, 583, 301],
    strait_passage: [413, 304, 585, 390],
    cebu_mactan: [201, 304, 409, 390],
    tidore: [201, 304, 409, 390],
  },
  bering_chirikov: { lost_boats: [191, 238, 383, 310] },
  humboldt_bonpland: {
    apure_orinoco: [277, 284, 371, 369],
    casiquiare: [277, 284, 371, 369],
    yavita: [277, 284, 371, 369],
    mexico_work: [370, 284, 466, 369],
    tenerife: [122, 284, 275, 369],
  },
  nansen: { fram_house_context: [8, 116, 173, 242] },
  zheng_he: {
    nanjing: [434, 10, 582, 79],
    changle: [434, 10, 582, 79],
    malacca: [249, 10, 431, 79],
  },
  columbus: { atlantic_first: [421, 57, 590, 172] },
  norge: {
    ferry_1: [22, 190, 154, 248],
    teller: [231, 110, 365, 177],
    wainwright: [236, 108, 380, 201],
    start: [365, 110, 550, 200],
  },
  erik_vinland: {
    vinland: [48, 116, 268, 297],
    western_settlement: [426, 184, 572, 262],
  },
};

function chapterFrame(id, anchor, geometry, focus) {
  if (!geometry || !focus) return null;
  const detail = details[id]?.[anchor?.id];
  if (detail) return detail;
  const [l,t,r,b] = mapPanels[id] || [0,0,600,400];
  const [x1,y1,x2,y2] = (geometry.bounds ||
    [geometry.x, geometry.y, geometry.x, geometry.y]).map((n,i) => n * (i % 2 ? 400 : 600));
  const [left,top,right,bottom] = focus.map((n,i) => n * (i % 2 ? 400 : 600));
  const width = Math.min(r-l, Math.max(600/2.8, right-left, x2-x1+30));
  const height = Math.min(b-t, Math.max(400/2.8, bottom-top, y2-y1+24));
  // Place an isolated stop centrally. For longer legs retain the whole
  // route and its printed key, including the end near the sheet edge.
  const x = Math.max(l, Math.min(r-width, (x1+x2-width)/2));
  const y = Math.max(t, Math.min(b-height, (y1+y2-height)/2));
  return [x,y,x+width,y+height];
}

// Frame bounds are for the camera only. Highlight an individual leg along
// the line printed on its poster (600 × 400 units), never its bounding box.
// A translucent stroke keeps the original dashes and arrows visible.
const legs = {
  cook: {
    torres: "M138 188 L131 183.5 125.5 183.5 120 178.5 116 179.5",
  },
  magellan_elcano: {
    strait_passage: "M526.5 332.5 L524 332.5 524 331.5 516 331.5 514 333.5 511 333.5 508 335 505 339 504.5 342 504.5 350 501 351.5 495.5 350 491.5 346 487.5 344 483 344 468.5 335.5",
    pacific: "M454 288 L456 282 463 271 467 262 467 253 460 241 438 231 397 218 362 202 337 188 318 183 296 173",
  },
  nansen: {
    siberian_approach: "M483.5 291 L479 272 Q486 243 485 217 Q485 198 476.5 184 Q488 175 495.5 165.5 Q490 150 478 135.5 L463 142",
    drift_science: "M465 141 L455 147 449 155 Q446 167 441 175 L430 181",
    sledge: "M412.5 182 Q417 188 415.5 203 L419.5 215 423 229",
  },
  amundsen_scott: {
    axel_heiberg: "M320 230 L317.5 238 310.5 242.5 309 249",
    beardmore: "M286 219 Q286 226 280 239 L280 246",
  },
  humboldt_bonpland: {
    apure_orinoco: "M321 306.5 L316 310 316 313 312 319 311.5 326 312.4 329",
    casiquiare: "M325.8 334.5 L323 334.5 323.6 336.7 319.7 339 319.9 342 316.4 342",
    // The atlas shows towns here, not an exact trail. Mark only those stops.
    andean_way: "M246.7 130h.01 M251.2 134.6h.01 M233.6 150h.01 M229 155.3h.01 M228.8 158.8h.01",
  },
  columbus: {
    atlantic_first: "M570 90 L551 104 551 107.5 524 108 472 112 447 116.5 M457 126 L473 104 500 91.5 538 90 552 85.7 565 86.5 565 91.5 570 90",
    central_fourth: "M49 170.5 L60 170 69 173 76 177 85 184 91 184 92 195 87.5 203 86 226 86 244 93 249 110 253 121 245",
    cuba_south: "M207 121 L193 122 181 125 170 129 150 140 137 135 129 124 111 115 87 109 101 115 120 125 132 141 132 152 159 155 179 155 197 154 215 158",
  },
  norge: {
    after_pole: "M408 142 L302 151.25",
    to_pole: "M469 145.3 L408 142",
  },
  erik_vinland: {
    migration: "M276 141 Q236 178 217 191 L202 190 201 181",
    leif_west: "M198 178 L183 161 168 148 159 159 Q160 197 171 239",
    timber_return: "M173.5 243 Q199 211 196 183",
  },
};

// Use the poster alone for overviews, illustrations and broad or uncertain
// locations. A small, soft halo is useful on these local geographic features.
const localAreas = {
  cook: ["endeavour_coast"],
  magellan_elcano: ["patagonia_coast"],
  marco_polo: ["pamir"],
  nansen: ["island_kayak_area"],
  amundsen_scott: ["evans_hut_area"],
  bering_chirikov: ["lost_boats"],
  humboldt_bonpland: ["valencia"],
  columbus: ["navidad", "paria_trinidad"],
  erik_vinland: ["western_settlement"],
};

function chapterLocator(voyage, chapter, key, geometry) {
  if (!geometry) return null;
  const mapId = voyage.id;
  if (geometry.type === "point") return { ...geometry, mapId };
  if (mapId === "norge" && chapter.id === "NR02") {
    const stops = voyage.anchors.filter(a => /^ferry_[1-6]$/.test(a.id))
      .sort((a,b) => a.id.localeCompare(b.id));
    const points = stops.map(({geometry:g}) => [g.x*600, g.y*400].join(" "));
    return points.length === 6 ? { type: "route", mapId, path: "M" + points.join(" L") } : null;
  }
  const path = legs[mapId]?.[key];
  if (path) return { type: "route", mapId, path };
  if (localAreas[mapId]?.includes(key)) return { ...geometry, mapId, type: "area" };
  return null;
}

export function mapMaterial(voyage, chapter) {
  const area = chapterAreas[voyage.id]?.[chapter.id];
  const anchors = voyage.anchors.filter((item) =>
    item.cardIds.includes(chapter.id),
  );
  const anchor =
    anchors.find((item) => item.role === "geography") || anchors[0];
  // The original Vinland anchor points to the saga text in the margin.
  // Use a broad coastal region, not a precise archaeological location.
  const vinland = voyage.id === "erik_vinland" && anchor?.id === "vinland";
  const geometry = vinland
    ? { type: "region", bounds: [.19, .48, .30, .68] }
    : area
    ? { type: "region", bounds: area.bounds }
    : chapter.id === "NR02"
      ? { type: "region", bounds: [.087, .509, .121, .59] }
      : anchor?.geometry;
  return {
    map: {
      ...voyage.map.image,
      id: voyage.id,
      title: vinland ? "Винланд в сагах · примерный район" :
        chapter.id === "NR02" ? "Перегон из Италии на Шпицберген" :
        area?.label || anchor?.label || "Обзор маршрута целиком",
      inset: !!details[voyage.id]?.[anchor?.id],
      frame: chapterFrame(voyage.id, anchor, geometry, area?.focusBounds || anchor?.focusBounds),
    },
    locator: chapterLocator(voyage, chapter, area?.key || anchor?.id, geometry),
  };
}

// Poster coordinates use the same 600 × 400 reference as chapterFrame.
export function plateViews(voyage, active) {
  const sheet = voyage.map.image;
  const views = [["Место главы",active]];
  function add(title,frame) {
    views.push([title,{map:{...sheet,id:voyage.id,title,frame,inset:!!frame}}]);
  }
  add("Лист целиком",null);
  if (voyage.id === "norge") {
    add("Перегон",[26,194,163,246]);
    add("Через полюс",[228,53,572,254]);
    add("Теллер",[231,110,365,177]);
    add("Чертёж дирижабля",[28,54,180,146]);
  } else {
    if (mapPanels[voyage.id]) add("Основная карта",mapPanels[voyage.id]);
    const seen = new Set();
    for (const [id,frame] of Object.entries(details[voyage.id] || {})) {
      const anchor = voyage.anchors.find(item => item.id === id);
      if (anchor && !seen.has(frame.join())) add(anchor.label,frame);
      seen.add(frame.join());
    }
  }
  return views;
}
