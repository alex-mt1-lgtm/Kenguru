import { escape as h } from "./data-service.js";
import { shuffled, attemptSeed } from "./order.js";
import { logPractice } from "./fieldguide.js";

export function matches(key, picks) {
  return key.length === picks.length && key.every((id, i) => id === picks[i]);
}

// Keep both the order of the options and the attempt while consulting the source.
export function mountCheck(root, voyage) {
  let index = 0;
  let reviewing = false;
  const seed = attemptSeed("voyage", voyage.id);
  const tasks = voyage.activities.map(a => ({
    ...a, choices: shuffled(a.items, seed + a.id), picks: [], result: null,
  }));
  function render(focus = true) {
    const task = tasks[index];
    if (!task) {
      root.innerHTML = `<div class="check-end"><div class="kicker">Итоги экспедиции</div>
        <h2 tabindex="-1">Верно — ${tasks.filter(t => t.result).length} из ${tasks.length}</h2>
        ${tasks.map((t, i) => `<button data-review="${i}" class="answer"><b>${t.result ? "✓" : "×"}</b> ${h(t.prompt)}<span>Разбор →</span></button>`).join("")}
        <a class="btn primary" href="#/expeditions">К экспедициям</a></div>`;
    } else {
      const {picks, correctAnswerIds:key, result, choices} = task;
      const order = task.kind === "tapOrder";
      const ready = picks.length === key.length;
      const done = result !== null;
      const chapters = task.sourceCardIds.map(id => voyage.cards.find(c => c.id === id)).filter(Boolean);
      const label = id => h(choices.find(c => c.id === id).label);
      const options = choices.map(({id}, i) => {
        const pos = picks.indexOf(id);
        const right = order ? key[i] === id : key.includes(id);
        return `<button class="answer" data-option="${h(id)}" aria-pressed="${pos >= 0}" ${done ? 'disabled data-result="'+(right ? 'correct' : pos >= 0 ? 'wrong' : '')+'"' : ''}>
          <b>${order ? pos < 0 ? '·' : pos + 1 : 'АБВГ'[i]}</b>${label(id)}</button>`;
      }).join("");
      const answer = ids => ids.map(id => {
        const letter="АБВГ"[choices.findIndex(c=>c.id===id)];
        return (order ? "" : letter+" · ")+label(id);
      }).join(" → ");
      const feedback = done ? `<div class="review-note" tabindex="-1" data-result="${result ? 'correct' : 'wrong'}">
        <strong>${result ? '✓ Верно!' : 'Есть ошибка'}</strong>
        ${result ? '' : `<p>× Твой ответ — ${answer(picks)}</p><p>✓ Правильно — ${answer(key)}</p>`}
        <p>${h(task.explanation)}</p></div>
        <div class="passages">${chapters.map((c, i) => `<button data-source="${i}" class="textlink">К рассказу «${h(c.title)}» →</button>`).join("")}</div>` : "";
      root.innerHTML = `<section class="quizbox" data-task="${index}">
        <div class="kicker">Задание ${index+1} из ${tasks.length}</div><h3 tabindex="-1">${h(task.prompt)}</h3>
        ${order && !done ? '<p class="mini">Нажимай на события по порядку. Повторное нажатие отменяет выбор.</p>' : ''}
        ${options}${feedback}
        <div class="bar"><button class="btn primary" data-submit ${ready ? '' : 'disabled'}>${done ? reviewing ? 'К итогам' : index+1 === tasks.length ? 'Показать итог' : 'Дальше →' : 'Проверить ответ'}</button>
        ${order && !done ? '<button class="btn" data-reset '+(picks.length ? '' : 'disabled')+'>Сбросить порядок</button>' : ''}</div>
        </section>`;
    }
    if (focus) root.querySelector(".review-note,h2,h3")?.focus({preventScroll:true});
  }
  root.onclick = e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-review")) {
      reviewing = true;
      index = Number(b.dataset.review);
      render();
      root.querySelector(".review-note").focus();
      return;
    }
    const task = tasks[index];
    if (!task) return;
    if (b.hasAttribute("data-source")) {
      const id = task.sourceCardIds[Number(b.dataset.source)];
      const chapter = voyage.cards.find(c => c.id === id);
      openReader(h(chapter.title), chapter.paragraphs.map(p => '<p>'+h(p)+'</p>').join(""));
      return;
    }
    if (b.hasAttribute("data-submit")) {
      if (task.result !== null) {
        index = reviewing ? tasks.length : index + 1;
        render();
        root.scrollIntoView({block:"nearest"});
      } else if (task.picks.length === task.correctAnswerIds.length) {
        task.result = matches(task.correctAnswerIds, task.picks);
        logPractice(voyage, index, task.result);
        if (task.kind === "tapOrder") task.choices.sort((a,b) => task.picks.indexOf(a.id)-task.picks.indexOf(b.id));
        render(false);
        root.querySelector(".review-note").focus();
      }
      return;
    }
    if (task.result !== null) return;
    const id = b.dataset.option;
    if (id) {
      if (task.kind !== "tapOrder") task.picks = [id];
      else if (task.picks.includes(id)) task.picks = task.picks.filter(x => x !== id);
      else task.picks.push(id);
    } else if (b.hasAttribute("data-reset")) task.picks = [];
    const pos = Array.from(root.querySelectorAll("button")).indexOf(b);
    render(false);
    const target = root.querySelectorAll("button")[pos];
    (target.disabled ? root.querySelector("button") : target).focus({preventScroll:true});
  };
  render(false);
}

export function openReader(title, body, photo = false) {
  const dialog = document.createElement("dialog");
  dialog.className = "reader-dialog" + (photo ? " photo-dialog" : "");
  dialog.setAttribute("aria-labelledby","dialog-label");
  dialog.innerHTML = `<div class="dialog-bar"><strong id="dialog-label">${title}</strong>
    ${photo ? '<button class="btn" data-enlarge aria-pressed="false">Увеличить</button>' : ''}
    <button class="btn primary" autofocus>${photo ? "Закрыть" : "К ответу"}</button></div><div class="dialog-body">${body}</div>`;
  document.body.append(dialog);
  dialog.querySelector(".primary").onclick = () => dialog.close();
  if (photo) dialog.querySelector("[data-enlarge]").onclick = e => {
    const large = dialog.classList.toggle("enlarged");
    e.target.textContent = large ? "Целиком" : "Увеличить";
    e.target.setAttribute("aria-pressed", large);
  };
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
}
