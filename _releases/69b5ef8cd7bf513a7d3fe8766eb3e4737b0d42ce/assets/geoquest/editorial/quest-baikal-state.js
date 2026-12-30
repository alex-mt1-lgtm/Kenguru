import { call } from "./data-service.js";
import { geoStore } from "./storage.js";

const routeKey = "geoquest.study.baikal-v12.route";
const newOrder = [0, 5, 4, 2, 1, 3];

function route() {
  const saved = geoStore.getItem(routeKey);
  try {
    return JSON.parse(saved);
  } catch {
    return null;
  }
}

export function baikalState(state, track = route()) {
  // A saved checkpoint without a route version belongs to the original edition.
  const version = state.step === -1 || track?.version === 12 ? 12 : 11;
  const riverStep = version === 12 ? 4 : 1;
  const draft = state.step === riverStep
    ? track?.draft ?? state.draft?.filter(id => id !== "baikal") ?? []
    : null;
  return { step: state.step, completed: state.completed, version, draft };
}

export function baikalOrder(questions, version) {
  return version === 12 ? newOrder.map(index => questions[index]) : questions;
}

export async function updateBaikal(state, op, params) {
  const id = "baikal";
  const track = route();
  const checkpoint = await call("quest", "read", { id });
  const latest = baikalState(checkpoint, track);
  if (JSON.stringify(state) !== JSON.stringify(latest)) {
    throw Error("Это приключение изменилось в другой вкладке. Обнови задание, чтобы продолжить.");
  }

  if (op === "flow") {
    const next = { version: state.version, draft: params.value };
    geoStore.setItem(routeKey, JSON.stringify(next));
    return baikalState(checkpoint, next);
  }

  const previous = geoStore.getItem(routeKey);
  const next = params.to === 0 ? { version: 12 } : track;
  if (params.to === 0) geoStore.setItem(routeKey, JSON.stringify(next));

  try {
    const moved = await call("quest", "move", {
      id, ...params, webRoute: state.version, selectedRivers: state.draft,
    });
    if (moved.step !== params.to) throw Error("Не удалось сохранить следующий шаг.");
    return baikalState(moved, next);
  } catch (error) {
    if (params.to === 0) {
      if (previous === null) geoStore.removeItem(routeKey);
      else geoStore.setItem(routeKey, previous);
    }
    throw error;
  }
}
