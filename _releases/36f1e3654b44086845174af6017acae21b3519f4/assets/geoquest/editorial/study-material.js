import { json, escape as h } from "./data-service.js";
export function polygonPath(polygons) {
  return polygons
    .flatMap((p) =>
      p.map(
        (ring) =>
          ring
            .map(
              ([x, y], i) =>
                (i ? "L" : "M") + x.toFixed(2) + " " + (-y).toFixed(2),
            )
            .join("") + "Z",
      ),
    )
    .join("");
}
export async function countryGeometry() {
  const base = "assets/assets/traveler_mail_packs/";
  let manifest = await json(base + "manifest.json");
  const packs = await Promise.all(
    manifest.packets.map((x) => json("assets/" + x.geometryAsset)),
  );
  return new Map(
    [...packs.flatMap((p) => p.contextCountries || []), ...packs.flatMap((p) => p.countries)]
      .map((c) => [c.countryId, c]),
  );
}
const ids = [
  ["andes_reference", "andes_chimborazo", "andes_aconcagua"],
  ["amazon"],
  ["orinoco_west", "orinoco_east", "orinoco_mouth", "amazon"],
  ["atacama_reference", "andes_reference"],
  ["titicaca", "poopo_reference"],
  ["la_plata_lowland_reference", "parana", "uruguay"],
  ["tierra_del_fuego", "hornos_island", "cape_horn"],
  [],
  ["parana", "uruguay", "river_plate"],
  [],
];
export async function studyMaterial(q, raster, ui) {
  const n = Number(q.id.slice(-2));
  const toggle =
    '<button type="button" class="btn" data-act="study">' +
    (ui.study ? "Исходный атлас" : "Учебная карта") +
    "</button>";
  if (!ui.study)
    return raster + '<div class="study-switch">' + toggle + "</div>";
  const objects = (
    await json("assets/assets/geo_pilot/south_america.json")
  ).objects.filter((x) => ids[n - 1].includes(x.id));
  const g = await countryGeometry(),
    area = [
      "arg",
      "bol",
      "bra",
      "chl",
      "col",
      "ecu",
      "guy",
      "pry",
      "per",
      "sur",
      "ury",
      "ven",
    ]
      .map((id) => g.get(id))
      .filter(Boolean);
  const lines = objects
    .map((x) => {
      const [cx, cy] = x.type === "point" ? x.coordinates : x.coordinates[0];
      return (
        (x.type === "point"
          ? `<circle cx="${cx}" cy="${-cy}" r="0.7" fill="#aa572e"/>`
          : `<path fill="${x.type === "polygon" ? "#65a7bc" : "none"}" stroke="#286981" stroke-width=".55" d="${x.coordinates.map(([lon, lat], i) => (i ? "L" : "M") + lon + " " + -lat).join(" ")}"/>`) +
        `<text x="${cx + 1}" y="${-cy - 1}">${h(x.label.split(" · ")[0])}</text>`
      );
    })
    .join("");
  return (
    '<div class="figurehead">Учебная карта Южной Америки</div><svg viewBox="-83 -15 54 74" class="map-pick" role="img" aria-label="Учебная карта Южной Америки">' +
    area
      .map((c) => '<path class="context" d="' + polygonPath(c.polygons) + '"/>')
      .join("") +
    lines +
    "</svg>" +
    toggle
  );
}
