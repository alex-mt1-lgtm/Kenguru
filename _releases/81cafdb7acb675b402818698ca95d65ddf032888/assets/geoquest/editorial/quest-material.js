import { escape as h } from "./data-service.js";

const plates = {
  k3_v2: "Следы на скалах", k4_v2: "Ледниковые борозды", k5_v2: "Откуда взялся валун",
  m2_v2: "Горячие потоки", m3_v2: "Два источника", m4_v2: "Подземное тепло",
  i2_v2: "Две зимы на леднике", i3_v2: "Под ледником", i4_v2: "Путь талой воды",
  ural_04_v1: "Профиль хребта", volga_delta_03_v1: "Русло Волги", volga_delta_04_v1: "Два рукава",
  altai_03_v1: "Переправа", altai_04_v1: "Высоты берегов",
  namib_03_v1: "Туман над морем", namib_04_v1: "Дневник погоды", namib_05_v1: "Три пункта наблюдений",
  andes_03_v1: "Осадки в горах", andes_04_v1: "Ветер в Андах",
  amazonia_03_v1: "Бассейн реки", amazonia_04_v1: "Почтовый маршрут",
  panama_02_v1: "Шлюзы Панамского канала", panama_03_v1: "Вода для шлюзов", panama_04_v1: "Два морских пути",
};
const regions = {
  karelia: "Карелия и Белое море", kamchatka: "Камчатка", iceland: "Северная Атлантика",
  fjords: "Берега Исландии", ural: "Средний Урал", range: "Уральские горы",
  volga: "Нижняя Волга", caspian: "Каспийское море", altai: "Юг Западной Сибири",
  namib: "Атлантическое побережье Африки", africa: "Пустыни Африки",
  patagonia: "Южные Анды", andes: "Города в Андах", amazon: "Амазонка и её притоки",
  panama: "Панамский перешеек", madagascar: "Мадагаскар и Африка",
  india: "Южные берега Азии", australia: "Города Австралии", ocean: "Материки и океаны",
};
const comparisons = {
  ural_02_v1: [
    ["hills-admin", "Регионы России", "Административная карта России · Урал"],
    ["hills", "Рельеф Урала", "Физическая карта Урала"],
  ],
  ural_03_v1: [["continent", "Материк", "Европа и Азия", [.31, .06, .42, .34]]],
  altai_02_v1: [
    ["plain", "Западная Сибирь", "Физическая карта Западной Сибири · юг"],
    ["plain-admin", "Регионы России", "Административная карта России · юг Сибири"],
    ["continent", "Евразия", "Физическая карта Евразии"],
  ],
};
const regionalQuestions = {
  k1_v3: "karelia", k2_v3: "karelia", m1_v3: "kamchatka", m5_v3: "kamchatka",
  i1_v3: "iceland", i5_v3: "fjords", ural_01_v1: "ural", ural_05_v1: "range",
  volga_delta_01_v1: "volga", volga_delta_02_v1: "volga", volga_delta_05_v1: "caspian",
  altai_01_v1: "altai", altai_05_v1: "altai", namib_01_v1: "namib", namib_02_v1: "africa",
  andes_01_v1: "patagonia", andes_02_v1: "patagonia", andes_05_v1: "andes",
  amazonia_01_v1: "amazon", amazonia_02_v1: "amazon", amazonia_05_v1: "amazon",
  panama_01_v1: "panama", panama_05_v1: "panama", signal_ocean_01_v1: "madagascar",
  signal_ocean_02_v1: "india", signal_ocean_03_v1: "australia", signal_ocean_04_v1: "ocean",
};
// Normalized coordinates on the local relief maps, independent of the printed atlas.
const focus = {
  k1_v3: [.26,.52,.62,.89], k2_v3: [.41,.06,.71,.73],
  m1_v3: [.17,.22,.66,.76], m5_v3: [.41,.35,.70,.78],
  i1_v3: [.13,.19,.8,.83], i5_v3: [.37,.13,.66,.40],
  ural_01_v1: [.19,.32,.77,.67], ural_05_v1: [.34,.12,.63,.97],
  volga_delta_01_v1: [.28,.07,.66,.84], volga_delta_02_v1: [.39,.56,.68,.85],
  altai_01_v1: [.4,.23,.86,.94], namib_01_v1: [.3,.19,.54,.94],
  namib_02_v1: [.23,.12,.62,.89], andes_01_v1: [.25,.25,.65,.72],
  andes_02_v1: [.21,.18,.61,.8], andes_05_v1: [.24,.06,.63,.39],
  amazonia_01_v1: [.12,.2,.85,.57], amazonia_02_v1: [.26,.16,.70,.69],
  amazonia_05_v1: [.15,.31,.9,.55], panama_01_v1: [.35,.15,.7,.67],
  signal_ocean_01_v1: [.28,.23,.75,.78], signal_ocean_02_v1: [.07,.22,.81,.86],
  signal_ocean_04_v1: [.12,.21,.81,.88],
};
const baikal = {
  b1_v3: ["lake", "Байкал и его берега", .24, .75],
  b2_v2: ["rivers", "Реки Восточной Сибири", .63, .84],
  b3_v2: ["balance", "Приток и отток воды", .42, .74],
  b4_v2: ["sea", "От Байкала до Карского моря"],
  b5_v2: ["ice", "Пузырьки во льду", .45, .52],
  b6_v3: ["lake", "Байкал и его берега", .68, .08],
};
const credit = '<details class="atlas-credit"><summary>Источники карты</summary><p>Берега, реки и границы · <a href="https://www.naturalearthdata.com/">Natural Earth</a><br>Рельеф · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen Terrain Tiles и поставщики данных</a></p></details>';

export function questMaterial(session, q) {
  const tabs = [];
  let source = "";
  if (baikal[q.id]) {
    const [name, title, x, y] = baikal[q.id];
    const ice = name === "ice";
    const url = ice ? "editorial/baikal/ice.webp" : "assets/assets/quests/baikal/" + name + ".webp";
    session.maps.set(q.id, { id:q.id, url, title, width:ice ? 768 : 1680, height:ice ? 512 : 1200, illustration:ice });
    tabs.push({id:q.id, hint:x ? {mapId:q.id,type:"point",x,y} : null});
    if (!ice) source = credit;
  } else if (plates[q.id]) {
    session.maps.set(q.id, {id:q.id, title:plates[q.id], url:q.diagram.asset, width:1200, height:760, illustration:true});
    tabs.push({id:q.id,label:"Профиль"});
    if (q.id === "panama_02_v1") tabs.push({id:"panama",label:"Где это?"});
  } else if (regionalQuestions[q.id]) {
    const id = regionalQuestions[q.id];
    const bounds = focus[q.id];
    tabs.push({id, hint:bounds ? {mapId:id,type:"area",bounds} : null});
    source = credit;
  } else if (comparisons[q.id]) {
    for (const [id, label, title, bounds] of comparisons[q.id]) {
      session.maps.set(id, {
        id, title, width: 1920, height: 1100, url: "editorial/regions/" + id + ".webp"
      });
      tabs.push({id, label, hint: bounds ? {mapId:id, type:"area", bounds} : null});
    }
    source = credit;
  } else {
    throw Error("Для этого задания ещё не подготовлена карта.");
  }
  const controls = tabs.length > 1 ? '<div class="map-switch" role="group" aria-label="Сравнить материалы">' +
    tabs.map(({label},i) => `<button type="button" data-panel="${i}" aria-pressed="${i===0}">${h(label)}</button>`).join("") + '</div>' : "";
  const content = tabs.map(({id,hint},i)=>{
    if (regions[id]) session.maps.set(id, {id, title:regions[id], width:1800, height:1140, url:"editorial/regions/"+id+".webp"});
    return `<div class="map-panel" ${i ? "hidden" : ""}>${session.sheet(id,null,hint)}</div>`;
  }).join("");
  return controls + content + (q.id==="panama_02_v1" ? credit : source);
}
