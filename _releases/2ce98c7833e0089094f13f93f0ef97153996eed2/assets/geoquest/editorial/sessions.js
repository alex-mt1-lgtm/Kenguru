import {renderTrial, bindTrial, updatePick, practiceAction} from "./trial-play.js";
import { runStudyAction } from "./storage.js";
import { flagDescription } from "./flag-description.js";
import { shuffled, attemptSeed } from "./order.js";
import { isMapQuestion, useLayout, terrainAction, terrainTask } from "./terrain/index.js";
import { storyCover, logCountry } from "./fieldguide.js";
import { questNote } from "./quest-notes.js";
import { questMaterial } from "./quest-material.js";
import { baikalStory, renderBaikal, mountBaikalArt, setBaikalMarkers } from "./quest-baikal.js";
import { baikalState, updateBaikal } from "./quest-baikal-state.js";
import { bindStudy, currentStudy, retryStudy, recordStudy, review, restoreCheck } from "./study-log.js";
import { resetService, call, json, escape as h, resource } from "./data-service.js";
import { icon } from "./sheet.js";
import { renderExtra, actExtra, afterExtra, updatePendingChoice } from "./sessions-extra.js";
const BASE = "assets/assets/";
export const button = (act, txt, primary = false) =>
  `<button type="button" class="btn ${primary ? "primary" : ""}" data-act="${act}">${h(txt)}</button>`;
export const link = (url, txt) =>
  `<a class="btn" href="${h(url)}">${h(txt)}</a>`;
export const notice = (s) => `<p class="hint-content">${h(s)}</p>`;
export const labels = ["А", "Б", "В", "Г", "Д", "Е"];
export const flag = (c) =>
  `<img class="flag-choice" src="${h(resource(c.flag.asset))}" alt="${h(flagDescription(c.id))}">`;
export const choiceList = (items, selected, locked = false, wrong = false, revealId = null) =>
  '<fieldset><legend class="sr">Варианты ответа</legend><div class="options">' +
  items
    .map(
      (item, i) =>
        `<label class="option ${revealId === item.id ? "solution" : ""} ${wrong && selected === item.id ? "rejected" : ""}"><input type="radio" name="geo-answer" value="${h(item.id)}" ${selected === item.id ? "checked" : ""} ${locked ? "disabled" : ""}><span class="letter">${labels[i] || i + 1}</span><span>${item.html || h(item.text)}</span></label>`,
    )
    .join("") +
  "</div></fieldset>";
export const feedback = (correct, explanation) =>
  `<div class="feedback ${correct ? "" : "bad"}" role="status"><strong>${correct ? "Верно!" : "Пока неверно"}</strong>${h(explanation || "Попробуй ещё раз.")}</div>`;
function problem(error) {
  if (error?.name === "TimeoutError" || /failed to fetch|load failed|networkerror|network request failed/i.test(error?.message)) {
    return "Не удалось загрузить задание. Проверь подключение и попробуй ещё раз.";
  }
  return error?.message || "Не удалось открыть задание. Попробуй ещё раз.";
}

export class GeoSession extends HTMLElement {
  connectedCallback() {
    this.mode = this.getAttribute("mode");
    this.id = this.getAttribute("entry") || "";
    this.local = {};
    this.sheetData = [];
    this.innerHTML =
      '<div class="shell desk-loader"><p>Загружаем задание…</p><progress aria-label="Загрузка"></progress></div>';
    this.onclick = (e) => {
      const panel = e.target.closest("[data-panel]");
      if (panel) {
        this.selectedPanel = Number(panel.dataset.panel);
        this.showPanel();
        return;
      }
      this.interact(e);
    };
    this.onchange = (e) => this.changed(e);
    // Redraw with the same selection after rotating the device or resizing.
    if (this.mode === "mix" || this.mode === "mail") {
      this.mapFormat = matchMedia("(max-width: 960px)");
      this.mapFormat.addEventListener("change", this.resizeMap);
    }
    this.addEventListener("map-ready", () => this.enable());
    this.refresh();
  }
  disconnectedCallback() {
    this.mapFormat?.removeEventListener("change", this.resizeMap);
    clearTimeout(this.resizeTimer);
  }
  resizeMap = async () => {
    clearTimeout(this.resizeTimer);
    if (!this.isConnected) return;
    if (this.busy) {
      this.resizeTimer = setTimeout(this.resizeMap, 60);
      return;
    }
    const ground = this.querySelector(".regional-ground");
    if (!ground || (ground.viewBox.baseVal.width === 510) === this.mapFormat.matches) return;
    const focus = document.activeElement;
    const tag = focus.closest(".choice-tag")?.dataset.value;
    this.busy = true;
    try {
      await this.paint();
      if (tag) this.querySelector(`.choice-tag[data-value="${CSS.escape(tag)}"]`)?.focus({preventScroll:true});
    } catch (err) {
      this.showError(err);
    } finally {
      this.busy = false;
      this.enable();
    }
  };
  showPanel() {
    this.querySelectorAll("[data-panel]").forEach((button, index) =>
      button.setAttribute("aria-pressed", String(index === this.selectedPanel)));
    this.querySelectorAll(".map-panel").forEach((panel, index) => {
      panel.hidden = index !== this.selectedPanel;
    });
    this.enable();
  }
  async load() {
    bindStudy(this);
    if (!this.maps) {
      const m = await json(BASE + "maps/catalog.json");
      this.maps = new Map(m.maps.map((v) => [v.id, v]));
    }
    if (this.mode === "challenge") {
      const data = await json(BASE + "challenges/catalog.json");
      this.bank ??= {...data, questions:data.questions.map(useLayout)};
      this.pack = this.bank.packs.find((p) => p.id === this.id);
      this.s = await call("challenge", "read", { id: this.id });
    }
    if (this.mode === "quest") {
      const [catalog, photos, state, baikalArt] = await Promise.all([
        json("editorial/quest-assets/catalog.json"),
        json("editorial/story-photos/index.json").catch(()=>[]),
        call("quest", "read", {id:this.id}),
        this.id === "baikal" ? json("editorial/baikal/v12-plates.json") : null,
      ]);
      this.photo = photos.find(item => item.id === this.id);
      this.story = catalog.stories.find(story => story.id === this.id);
      this.s = state;
      if (this.id === "baikal") {
        this.baikalArt = baikalArt;
        this.baikalBaseStory = this.story;
        this.s = baikalState(state);
        this.story = baikalStory(this.baikalBaseStory, this.s.version);
      }
      restoreCheck(this);
    }
  }
  async refresh() {
    try {
      await this.load();
      if (!this.isConnected) return;
      if (this.studyKey) recordStudy(this);
      await this.paint();
    } catch (e) {
      this.fail(e);
    }
  }
  fail(e) {
    if (!this.isConnected) return;
    this.innerHTML = `<div class="shell fieldbook">${this.mode === "quest" ? '<a href="#/quests">К приключениям</a>' : '<a href="#/trials">К испытаниям</a>'}<div class="desk-panel"><p role="alert">${h(problem(e))}</p>${button("reload", "Повторить")}</div></div>`;
  }
  layout(
    title,
    content,
    index,
    total,
    parent = "#/trials",
    parentName = "Испытания",
  ) {
    const meter = total
      ? `<div class="runmeter"><span>Задание <b>${Math.min(index + 1, total)} из ${total}</b></span><progress max="${total}" value="${index}" aria-label="Пройдено заданий"></progress></div>`
      : "";
    document.title = title + " · Геоквест";
    const heading = this.mode === "quest" && !total ? "" :
      `<div class="runbar"><h1>${h(title)}</h1>${meter}</div>`;
    return `<div class="shell fieldbook"><a class="trail" href="${h(parent)}">${icon("back")}${h(parentName)}</a>${heading}${content}<div class="session-error" aria-live="polite"></div></div>`;
  }
  sheet(mapId, viewport = null, hint = null, locator = null) {
    const map = this.maps.get(mapId);
    if (!map) throw Error("Карта не найдена в каталоге.");
    const n = this.sheetData.push({ map, viewport, hint, locator }) - 1;
    return '<geo-sheet data-sheet="' + n + '"></geo-sheet>';
  }
  materials(q) {
    if (this.mode === "quest") {
      const pic=this.photo;
      const observation=pic?.question===q.id?`<figure class="field-photo"><a href="${h(pic.src)}" target="_blank" rel="noopener"><img src="${h(pic.src)}" alt="${h(pic.alt)}" loading="lazy"></a><figcaption><strong>Полевое наблюдение</strong>${h(pic.caption)}<a href="${h(pic.url)}" target="_blank" rel="noopener">${h(pic.credit)}</a></figcaption></figure>`:"";
      return questMaterial(this,q)+observation;
    }
    if (isMapQuestion(q)) return "";
    let result = "";
    if (q.material)
      result += this.sheet(q.material.mapId, q.material.viewport, q.mapHint);
    if (q.evidence)
      result +=
        '<div class="evidence-panel"><h3>Данные для решения</h3><p class="evidence">' +
        h(q.evidence) +
        "</p></div>";
    return result;
  }
  question(
    q,
    items,
    answered,
    correct,
    materials,
    { next = "Дальше", hint = q.hint, reveal = false } = {},
  ) {
    this.q = q;
    const chosen = answered ?? this.local.pick ?? null;
    this.answered = answered != null;
    const choices = q.flowChain
      ? this.flow(q)
      : choiceList(items, chosen, this.answered, this.answered && !correct, reveal && this.answered ? q.answerId : null);
    const context = this.mode === "quest" ? questNote(this.id, q) : "";
    const message = correct || reveal ? q.explanation : hint || "Попробуй ещё раз.";
    const action = this.answered
      ? correct || reveal
        ? button("next", next, true)
        : button("again", "Попробовать ещё раз", true)
      : button("check", "Проверить ответ", true);
    if (isMapQuestion(q)) return terrainTask(this,q,items,chosen,correct,action,hint);
    return `<div class="workbench"><div class="material-side">${materials || '<div class="evidence-panel"><h3>Наблюдение</h3><p class="evidence">' + h(q.teaser || q.reference || "Прочитай условие и сравни варианты ответа.") + "</p></div>"}</div><section class="task-side" aria-label="Задание">${context}<h2>${h(q.prompt)}</h2>${choices}${this.answered ? feedback(correct, message) : ""}<div class="answer-actions">${action}${hint && !this.answered ? `<button type="button" class="hint-toggle" data-act="hint" aria-expanded="${!!this.local.hint}">${icon("light")}${this.local.hint ? "Скрыть подсказку" : "Подсказка"}</button>` : ""}</div>${this.local.hint && !this.answered ? notice([hint, q.textEmphasis].filter(Boolean).join(" ")) : ""}</section></div>`;
  }
  flow(q) {
    const a = this.s.draft || [];
    return (
      '<div class="flow-buttons desk-bar">' +
      q.flowChain.cards
        .map(
          (x) =>
            `<button class="btn" data-act="flow" data-value="${h(x.id)}" ${a.includes(x.id) || this.answered ? "disabled" : ""}>${h(x.label)}</button>`,
        )
        .join("") +
      "</div><p>" +
      h(
        a
          .map((id) => q.flowChain.cards.find((x) => x.id === id).label)
          .join(" → "),
      ) +
      "</p>" +
      (!this.answered && a.length
        ? button("undoflow", "Убрать последнюю") + button("clearflow", "Очистить порядок")
        : "")
    );
  }
  async paint() {
    const views = new Map(
      [...this.querySelectorAll("geo-sheet")]
        .filter((s) => s.info)
        .map((s) => [
          s.info.map.id,
          { scale: s.scale, center: s.center.slice() },
        ]),
    );
    const before = this.viewKey;
    this.sheetData = [];
    this.q = null;
    let html;
    if (this.mode === "challenge") {
      html = renderTrial(this);
    } else if (this.mode === "quest" && this.id === "baikal") {
      html = renderBaikal(this);
    } else if (this.mode === "quest") {
      const s = this.story,
        step = this.s.step;
      let content;
      if (step === -1 || step >= s.questions.length) {
        content = this.storyPage(s, step !== -1);
      } else {
        const q = s.questions[step];
        content = this.question(
          q,
          shuffled(q.options.map((text, i) => ({ text, id: String(i) })), attemptSeed(this.mode, this.id) + q.id),
          this.local.answer,
          this.local.correct,
          this.materials(q),
          {
            next:
              step === s.questions.length - 1
                ? "Открыть итог"
                : "Следующее задание",
          },
        );
      }
      html = this.layout(
        s.displayTitle,
        content,
        step,
        step >= 0 && step < s.questions.length ? s.questions.length : 0,
        "#/quests",
        "Приключения с Зайкой",
      );
    } else html = await renderExtra(this);
    if (!this.isConnected) return;
    this.viewKey = JSON.stringify([
      this.mode,
      this.id,
      this.q?.id ?? this.q?.prompt,
      this.s?.index,
      this.s?.step,
      this.local.chapter,
    ]);
    if (before !== this.viewKey) this.selectedPanel = 0;
    const scroll = this.querySelector(".terrain-scroll");
    const oldX = before === this.viewKey && scroll ? scroll.scrollLeft : null;
    this.innerHTML = html;
    if (this.mode === "challenge") {
      document.title = (this.id === "russia_overview" ? "Россия" : this.pack.title) + " · Геоквест";
    }
    const scroller = this.querySelector(".terrain-scroll");
    if (scroller) {
      scroller.scrollLeft = oldX ?? (scroller.scrollWidth-scroller.clientWidth)/2;
      const relief = scroller.querySelector("img");
      relief.onerror = () => {
        const host = scroller.closest(".terrain-task");
        host.classList.add("below");
        scroller.innerHTML = '<p role="alert">Карта не загрузилась. Открой исходную карту из атласа под заданием.</p>';
      };
    }
    if (this.querySelector(".map-switch")) this.showPanel();
    for (const sheet of this.querySelectorAll("geo-sheet")) {
      const d = this.sheetData[Number(sheet.dataset.sheet)];
      if (d) {
        sheet.material = d;
        if (d.map.overlay && this.mode === "quest" && this.id === "baikal") mountBaikalArt(this, sheet, d);
        const view = before === this.viewKey && views.get(d.map.id);
        if (view) {
          sheet.scale = view.scale;
          sheet.center = view.center;
          sheet.update();
        }
        sheet.hint = this.local.hint ? d.hint : null;
      }
    }
    this.enable();
    if (this.mode === "challenge") bindTrial(this);
    afterExtra(this);
  }
  storyPage(story, finished) {

    const [place, title] = story.displayTitle.split(" · ");
    const count = story.questions.length;
    const status = finished ? "Исследование завершено" :
      `${count} ${count === 4 ? "задания" : "заданий"}`;
    return `<div class="quest-intro${finished ? ' quest-finish' : ''}">
      <img class="quest-landscape" src="${storyCover(this.id)}" width="762" height="508" alt="">
      <div class="quest-copy">
        <div class="quest-place">${icon(finished ? "check" : "pin")}${h(place)}<span>${status}</span></div>
        <h1>${h(title)}</h1>
        <p>${h(finished ? story.research : story.intro)}</p>
        ${finished ? review(this, story.questions) :
          `<figure class="quest-quote"><figcaption>Зайка</figcaption><blockquote>«${h(story.dialogue)}»</blockquote></figure>`}
        <div class="desk-bar">${finished ?
          `<a class="btn primary" href="#/quests">Все приключения ${icon("arrow")}</a>${button("restart", "Пройти ещё раз")}` :
          `<button type="button" class="btn primary" data-act="begin">Начать исследование ${icon("arrow")}</button>`}</div>
      </div>
    </div>`;
  }
  changed(e) {
    if (e.target.name === "geo-answer") {
      this.local.pick = e.target.value;
      if (this.mode === "quest" && this.id === "baikal") setBaikalMarkers(this);
      this.enable();
    }
  }
  enable() {
    const b = this.querySelector("[data-act=check]");
    if (!b) return;
    const ready = [...this.querySelectorAll("geo-sheet")].every(
      (s) => s.closest("[hidden]") || s.dataset.ready === "true",
    );
    b.disabled =
      this.busy ||
      !ready ||
      (!this.local.pick &&
        this.local.pick !== 0 &&
        !(
          this.q?.flowChain &&
          this.s?.draft?.length === this.q.flowChain.correct.length
        ));
  }
  async interact(e) {
    const b = e.target.closest("[data-act]");
    if (!b || this.busy || b.disabled) return;
    const op = b.dataset.act;
    if (terrainAction(this,op,b)) {
      if (this.mode === "challenge" && !this.answered && op === "pin") updatePick(this);
      return;
    }
    if (op === "map-mode") { await this.paint(); return; }
    if (op === "reload") {
      resetService();
      this.innerHTML = '<div class="shell desk-loader" role="status">Снова загружаем задание…<progress></progress></div>';
      this.local = {};
      this.s = null;
      await this.refresh();
      return;
    }
    this.busy = true;
    const waiting = op === "mix-start" || ["next","check","match"].includes(op) && ["mix", "mail"].includes(this.mode);
    if (waiting) {
      b.setAttribute("aria-busy", "true");
      b.classList.add("preparing");
    }
    const perform = async () => {
      try {
        if (!this.isConnected) return;
        if (!currentStudy(this)) {
          this.fail(new Error("Занятие изменилось в другой вкладке. Открой последнюю сохранённую версию."));
          return;
        }
        if (this.studyKey) retryStudy();
        await this.perform(op, b);
      } catch (err) {
        this.showError(err);
      } finally {
        if (waiting) {
          b.removeAttribute("aria-busy");
          b.classList.remove("preparing");
        }
        this.busy = false;
        this.enable();
      }
    };
    // Quest checkpoints share one document even though reviews are per story.
    // Hold the same lock through the read, checkpoint save and review update.
    if (this.mode === "quest") await runStudyAction("geoquest.quests.v1", perform);
    else if (this.studyKey) await runStudyAction(this.studyKey, perform);
    else await perform();
  }
  async updateQuest(op, params) {
    if (this.id === "baikal") return updateBaikal(this.s, op, params);
    // Re-read the whole document, but only a change to this story invalidates
    // the open screen. This also protects a partially assembled flow chain.
    const latest = await call("quest", "read", { id: this.id });
    if (latest.step !== this.s.step || latest.completed !== this.s.completed ||
        JSON.stringify(latest.draft) !== JSON.stringify(this.s.draft)) {
      throw Error("Это приключение изменилось в другой вкладке. Обнови задание, чтобы продолжить.");
    }
    return call("quest", op, { id: this.id, ...params });
  }
  async perform(op, b) {
    if (this.mode === "challenge") {
      if (await practiceAction(this,op)) return;
      const at = this.s.order[this.s.index];
      if (op === "study") {
        this.local.study = !this.local.study;
      } else if (op === "hint") {
        if (!this.s.hint)
          this.s = await call(this.mode, "hint", { id: this.id, at });
        this.local.hint = !this.local.hint;
      } else {
        const cmd = {
          check: "answer",
          again: "retry",
          next: "next",
          restart: "restart",
        }[op];
        if (!cmd) return;
        this.s = await call(this.mode, cmd, {
          id: this.id,
          at: op === "restart" ? null : at,
          value: this.local.pick,
        });
        if (op === "check") recordStudy(this, this.s.answer === this.q.answerId);
        if (op === "restart") { attemptSeed(this.mode, this.id, true); recordStudy(this, undefined, true); }
        this.local = {};
      }
    } else if (this.mode === "quest") {
      const q = this.q;
      if (op === "baikal-diary" || op === "baikal-close-diary") {
        this.baikalDiary = op === "baikal-diary";
      } else if (op === "baikal-cover" || op === "baikal-continue") {
        this.baikalCover = op === "baikal-cover";
      } else if (op === "hint") {
        this.local.hint = !this.local.hint;
      } else if (op === "check") {
        const good = q.flowChain
          ? JSON.stringify(this.s.draft) ===
            JSON.stringify(q.flowChain.correct)
          : Number(this.local.pick) === q.correct;
        this.local.answer = this.local.pick ?? "flow";
        this.local.correct = good;
        recordStudy(this, good);
      } else if (op === "again") {
        this.local = {};
        if (q.flowChain)
          this.s = await this.updateQuest("flow", { value: [] });
      } else if (op === "flow" || op === "clearflow" || op === "undoflow") {
        this.s = await this.updateQuest("flow", {
          value:
            op === "clearflow"
              ? []
              : op === "undoflow" ? this.s.draft.slice(0, -1)
              : [...(this.s.draft || []), b.dataset.value],
        });
      } else if (["next", "begin", "restart"].includes(op)) {
        this.s = await this.updateQuest("move", {
          from: this.s.step,
          to: op === "restart" ? 0 : this.s.step + 1,
        });
        if (op === "restart" || op === "begin") {
          if (this.id === "baikal") this.story = baikalStory(this.baikalBaseStory, this.s.version);
          attemptSeed(this.mode, this.id, true);
          recordStudy(this, undefined, true);
        }
        this.local = {};
      }
    } else {
      const question = this.mode === "mix" ? this.s?.task : null;
      await actExtra(this, op, b);
      if (updatePendingChoice(this, op)) return;
      if (question?.source === "mail" && this.s.reason !== "wrong") {
        if (op === "check" && this.s.answer && this.s.answer.choice === question.target) logCountry(question.target);
        if (op === "match") for (const id of this.s.matched || []) logCountry(id);
      }
    }
    if (this.studyKey && (op === "next" || op === "again")) recordStudy(this);
    if (this.isConnected) {
      if (this.mode === "challenge") {
        this.extraFocus = op === "check" ? ".trial-feedback" : op === "hint" ? "[data-act=hint]" : ".gq-heading h1";
      } else if (isMapQuestion(this.q) && op === "check") this.extraFocus=".feedback";
      await this.paint();
      if (this.mode === "mix" && (op === "next" || op === "mix-start")) {
        // Do not carry the previous answer’s scroll offset to a new question.
        if (window.scrollY) window.scrollTo({top: 0, behavior: "instant"});
      }
      if (this.mode === "quest" && this.id === "baikal") {
        if (["next", "begin", "restart", "baikal-diary", "baikal-close-diary", "baikal-cover", "baikal-continue"].includes(op)) {
          const heading = this.querySelector("h1");
          heading?.setAttribute("tabindex", "-1");
          heading?.focus({preventScroll: true});
          window.scrollTo({top: 0, behavior: "instant"});
        } else if (op === "check") {
          this.querySelector(".baikal-feedback")?.focus();
          return;
        } else if (op === "hint" || op === "again" || ["flow", "undoflow", "clearflow"].includes(op)) {
          const selector = op === "hint" ? '[data-act="hint"]' : op === "again" ? '.baikal-choice input, [data-act="flow"]' : '[data-act="flow"]:enabled, [data-act="check"]';
          this.querySelector(selector)?.focus({preventScroll: true});
        }
      }
      if (["next", "begin", "restart"].includes(op))
        {
          const bar=this.querySelector(".runbar, .quest-intro, .trial-page .gq-heading");
          if(bar && bar.getBoundingClientRect().top<0)bar.scrollIntoView({block:"start",behavior:"instant"});
        }
      if (["hint","check","again"].includes(op)) {
        const review = this.querySelector(".postcard-review");
        if (review) {
          if (review.getBoundingClientRect().top < 0 || matchMedia("(max-width: 680px)").matches)
            review.scrollIntoView({block:"start", behavior:"instant"});
        } else this.querySelector(".answer-actions")?.scrollIntoView({block:"nearest",behavior:"instant"});
      }
    }
  }
  showError(err) {
    const node = this.querySelector(".session-error");
    if (node) {
      this.querySelector(".answer-actions")?.after(node);
      node.innerHTML =
        '<p class="notice" role="alert">' +
        h(problem(err)) +
        "</p>" +
        button("reload", "Повторить");
      node.querySelector("button").focus({ preventScroll: true });
      node.scrollIntoView({block:"nearest",behavior:"instant"});
    } else this.fail(err);
  }
}
customElements.define("geo-session", GeoSession);
