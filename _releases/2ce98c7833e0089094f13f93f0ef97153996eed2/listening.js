// Keep the browser player as a fallback. Narrow native controls leave too little room to seek.
(() => {
  const audio = document.getElementById('listeningAudio');
  const bar = document.getElementById('listeningControls');
  if (!audio || !bar || typeof audio.play !== 'function') return;
  const play = bar.querySelector('[data-listen=play]');
  const time = bar.querySelector('time');
  const seek = bar.querySelector('input');
  const mute = bar.querySelector('[data-listen=mute]');
  const narrow = matchMedia('(max-width: 560px)');
  function clock(s) {
    return Number.isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '–:––';
  }
  function render() {
    const known = Number.isFinite(audio.duration) && audio.duration > 0;
    const paused = audio.paused || audio.ended;
    play.setAttribute('aria-label', paused ? 'Воспроизвести запись' : 'Пауза');
    play.dataset.paused = String(paused);
    mute.setAttribute('aria-label', audio.muted ? 'Включить звук' : 'Выключить звук');
    mute.dataset.muted = String(audio.muted);
    time.textContent = clock(audio.currentTime) + ' / ' + clock(audio.duration);
    seek.disabled = !known;
    seek.max = known ? audio.duration : 1;
    seek.value = known ? audio.currentTime : 0;
    seek.setAttribute('aria-valuetext', time.textContent);
  }
  function layout() {
    bar.hidden = !narrow.matches;
    audio.hidden = narrow.matches;
    if (narrow.matches) render();
  }
  play.addEventListener('click', async () => {
    if (!audio.paused) { audio.pause(); return; }
    try { await audio.play(); }
    catch (err) {
      if (err.name !== 'AbortError' && audio.hasAttribute('src')) document.getElementById('audioFailure').hidden = false;
    }
  });
  mute.addEventListener('click', () => { audio.muted = !audio.muted; });
  seek.addEventListener('input', () => {
    if (Number.isFinite(audio.duration)) audio.currentTime = seek.valueAsNumber;
  });
  for (const name of ['loadedmetadata', 'durationchange', 'emptied', 'volumechange', 'play', 'pause', 'timeupdate', 'ended']) {
    audio.addEventListener(name, () => { if (!bar.hidden) render(); });
  }
  document.getElementById('retryListening').addEventListener('click', () => { if (!bar.hidden) play.focus(); });
  narrow.addEventListener('change', layout);
  layout();
})();
