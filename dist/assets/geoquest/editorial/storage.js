// Guest keys retain the encoding and names used before the two sites were joined.
let prefix = "";
export const geoStore = {
  getItem: key => globalThis.localStorage.getItem(prefix + key),
  setItem: (key, value) => globalThis.localStorage.setItem(prefix + key, value),
  removeItem: key => globalThis.localStorage.removeItem(prefix + key),
  keys: () => Object.keys(globalThis.localStorage).filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length)),
};

export async function identify() {
  const label = document.querySelector("#geo-account");
  try {
    const response = await fetch("/api/auth.php?action=session", {
      cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) throw Error();
    const {user} = await response.json();
    if (Number.isInteger(user?.id)) {
      prefix = "olympiads:geo:account:" + encodeURIComponent(user.id) + ":";
      label.textContent = user.username;
    }
  } catch {
    label.title = "Аккаунт недоступен. Открыт гостевой журнал этого браузера.";
  }
}
