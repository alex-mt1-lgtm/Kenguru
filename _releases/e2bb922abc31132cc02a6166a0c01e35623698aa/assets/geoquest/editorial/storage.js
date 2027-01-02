// A running game is bound to one profile. Changing the prefix in place would
// allow a controller loaded for the previous pupil to write to the next one.
const sessionKey = "olympiads:session";
let prefix = "", identity, paused = false;

function guard() {
  if (identity != null && !paused) {
    const current = localStorage.getItem(sessionKey);
    if (current && current !== identity) stop();
  }
  if (paused) throw new Error("Запись остановлена до проверки профиля.");
}
export const geoStore = {
  getItem(key) { guard(); return globalThis.localStorage.getItem(prefix + key); },
  setItem(key, value) { guard(); globalThis.localStorage.setItem(prefix + key, value); },
  removeItem(key) { guard(); globalThis.localStorage.removeItem(prefix + key); },
  keys() {
    guard();
    return Object.keys(globalThis.localStorage).filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length));
  },
};

function notice(title, message, retry, guest) {
  const dialog = document.getElementById("session-notice");
  document.getElementById("session-title").textContent = title;
  document.getElementById("session-message").textContent = message;
  const button = document.getElementById("session-retry");
  button.textContent = retry ? "Повторить" : "Открыть заново";
  button.onclick = retry || (() => location.reload());
  const choice = document.getElementById("session-guest");
  choice.hidden = !guest;
  choice.onclick = guest || null;
  dialog.oncancel = event => event.preventDefault();
  if (!dialog.open) dialog.showModal();
  button.focus();
}

let stopped = false;
let resumeAction;

// A focus check can pause the page while a click waits for another tab.
// Release the lock while paused. Only the verified original profile can resume.
export function runStudyAction(name, action) {
  const run = () => {
    if (stopped) return;
    if (paused) {
      resumeAction = () => runStudyAction(name, action);
      return;
    }
    return action();
  };
  return navigator.locks ? navigator.locks.request(name, run) : run();
}

function stop() {
  stopped = paused = true;
  resumeAction = undefined;
  notice("Профиль изменился", "Мы приостановили занятие. Открой Геоквест заново, чтобы продолжить в текущем профиле.");
}

async function session() {
  const response = await fetch("/api/auth.php?action=session", {
    cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) throw Error();
  const {user} = await response.json();
  if (user !== null && !(Number.isInteger(user?.id) && typeof user.username === "string")) throw Error();
  return user;
}

export async function identify() {
  const dialog = document.getElementById("session-notice");
  const label = document.getElementById("geo-account");
  // Start watching before fetching. A delayed response belongs to the
  // old tab even when the new profile was announced only by broadcast.
  const marker = () => {
    try { return localStorage.getItem(sessionKey); } catch { return undefined; }
  };
  const announced = new Set();
  let channel;
  const onChange = value => {
    if (identity == null) announced.add(value);
    else if (value !== identity) stop();
  };
  const onStorage = e => {
    if (e.key === sessionKey) onChange(e.newValue);
    else if (e.key === null) {
      if (identity == null) announced.add(null);
      else verify();
    }
  };
  let checking = false;
  window.addEventListener("storage", onStorage);
  try {
    channel = new BroadcastChannel(sessionKey);
    channel.onmessage = e => onChange(e.data);
  } catch { /* Storage events still work without BroadcastChannel. */ }
  const before = marker();
  let user;
  try {
    user = await session();
    const next = String(user?.id ?? "guest");
    const current = marker();
    if ((current !== before && current !== next) || [...announced].some(id => id !== next)) {
      stop();
      return false;
    }
  } catch {
    const guest = await new Promise(resolve => notice(
      "Не удалось проверить профиль",
      "Повтори проверку, чтобы открыть свой журнал. Если продолжишь как гость, результаты останутся в общем журнале этого браузера.",
      () => resolve(false), () => resolve(true),
    ));
    if (!guest) return location.reload();
    window.removeEventListener("storage", onStorage);
    channel?.close();
    // A deliberate guest session must not log out other tabs.
    dialog.close();
    label.textContent = "Гость";
    return true;
  }
  identity = String(user?.id ?? "guest");
  prefix = user ? "olympiads:geo:account:" + user.id + ":" : "";
  label.textContent = user?.username ?? "Гость";
  try { localStorage.setItem(sessionKey, identity); } catch { /* See focus check below. */ }

  async function verify() {
    if (checking || stopped || document.hidden) return;
    checking = true;
    const content = document.getElementById("content");
    content.inert = true;
    try {
      const current = await session();
      if (stopped || String(current?.id ?? "guest") !== identity) return stop();
      label.textContent = current?.username ?? "Гость";
      paused = false;
      content.inert = false;
      dialog.close();
      const resume = resumeAction;
      resumeAction = undefined;
      resume?.();
    } catch {
      if (stopped) return;
      paused = true;
      notice("Не удалось проверить профиль", "Занятие приостановлено. Повтори проверку, чтобы вернуться к заданию.", verify);
    } finally {
      checking = false;
    }
  }
  window.addEventListener("focus", verify);
  window.addEventListener("pageshow", e => { if (e.persisted) verify(); });
  document.addEventListener("visibilitychange", verify);
  return true;
}
