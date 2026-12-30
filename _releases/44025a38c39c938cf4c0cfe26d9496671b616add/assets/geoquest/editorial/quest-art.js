export const characters = {
  baikal: "baikal_bunny.jpg",
  karelia: "karelia_yellow_hat.webp",
  kamchatka: "kamchatka_sailor.webp",
  iceland: "iceland_magenta_coat.webp",
  ural: "ural_gray_vest_clean.png",
  volga_delta: "volga_pink_marine_beret.webp",
  altai: "altai_blue_winter_jacket.webp",
  namib: "namib_pink_outfit.jpg",
  andes: "andes_pink_furry_hood.webp",
  amazonia: "amazonia_butterfly_dress.jpg",
  panama: "panama_green_pink_casual.webp",
  signal_ocean: "signal_brown_coat.png",
};
const questRegions = {
  karelia: "karelia",
  kamchatka: "kamchatka",
  iceland: "iceland",
  ural: "range",
  volga_delta: "volga",
  altai: "altai",
  namib: "namib",
  andes: "patagonia",
  amazonia: "amazon",
  panama: "panama",
  signal_ocean: "ocean",
};

export function questArt(id) {
  return {
    map: id === "baikal"
      ? "assets/assets/quests/baikal/lake.webp"
      : `editorial/regions/${questRegions[id]}.webp`,
    portrait: `assets/assets/characters/${characters[id]}`,
  };
}
