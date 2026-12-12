import { identify } from "./storage.js";

const share = document.getElementById("copy-geo");
share.onclick = async () => {
  const url = location.origin + "/#geoquest" + (location.hash.slice(1) || "/");
  try {
    await navigator.clipboard.writeText(url);
    share.textContent = "Ссылка скопирована";
    setTimeout(() => share.textContent = "Скопировать ссылку", 2200);
  } catch { prompt("Постоянная ссылка", url); }
};
const identified = await identify();
if (identified) import("./site.js").catch(() => {
  const root = document.getElementById("content");
  root.innerHTML = '<div class="shell loading">Не удалось открыть Геоквест. <button type="button" class="btn">Повторить</button></div>';
  root.querySelector("button").onclick = () => location.reload();
});
