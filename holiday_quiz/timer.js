/*
  ТАЙМЕР В ПРАВОМ УГЛУ

  Круглый значок в правом верхнем углу (на телефоне — в правом нижнем).
  Нажмите на него мышкой или клавишу T (работает и с русской раскладкой) — таймер пойдёт.
  Нажали ещё раз — пауза, ещё раз — продолжит. Клавиша R или двойной клик — сбросить.
  Когда время выйдет, прозвенит «дзинь». Звук создаётся прямо в коде, отдельный файл не нужен.
  Таймер виден и поверх окна с вопросом, так что им удобно пользоваться во время ответа.

  ↓↓↓ ЗДЕСЬ МОЖНО ПОМЕНЯТЬ НАСТРОЙКИ ↓↓↓
*/
window.TIMER_CONFIG = {
  seconds: 30,          // длительность в секундах: 60 = 1 минута, 90 = полторы, 120 = две
  warnSeconds: 10,      // за сколько секунд до конца значок краснеет и пульсирует (0 — выключить)
  startKey: "KeyT",     // клавиша запуска/паузы: "KeyT" — T, "KeyP" — P, "KeyS" — S и т.д.
  resetKey: "KeyR",     // клавиша сброса
  dings: 3,             // сколько раз прозвенит «дзинь» в конце
  volume: 0.6           // громкость звонка от 0 (тихо) до 1 (максимум)
};
/* ↑↑↑ ДАЛЬШЕ ТРОГАТЬ НЕ НУЖНО ↑↑↑ */

(function () {
  "use strict";
  const cfg = Object.assign({ seconds: 60, warnSeconds: 10, startKey: "KeyT", resetKey: "KeyR", dings: 3, volume: 0.6 }, window.TIMER_CONFIG || {});
  const TOTAL = Math.max(1, Number(cfg.seconds) || 60) * 1000;
  const CIRC = 2 * Math.PI * 34;

  // ---------- стили ----------
  const css = `
  .qt{position:fixed;top:14px;right:14px;z-index:100000;width:82px;height:82px;padding:0;border:0;border-radius:50%;cursor:pointer;
    font-family:Manrope,Arial,sans-serif;color:#3a2210;background:radial-gradient(circle at 35% 28%,#fff6d8,#f2d792 62%,#d8b25c);
    box-shadow:0 6px 18px #0000006a,0 0 0 2px #fff3c8 inset;transition:transform .15s,box-shadow .15s;-webkit-tap-highlight-color:transparent}
  .qt:hover{transform:scale(1.07);box-shadow:0 8px 22px #0000008a,0 0 0 2px #fff3c8 inset}
  .qt:focus-visible{outline:3px solid #fff;outline-offset:3px}
  .qt svg.ring{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
  .qt .track{fill:none;stroke:#7a122426;stroke-width:5}
  .qt .bar{fill:none;stroke:#0b5a46;stroke-width:5;stroke-linecap:round;stroke-dasharray:${CIRC.toFixed(2)};stroke-dashoffset:0}
  .qt .inner{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;pointer-events:none}
  .qt .ico{width:17px;height:17px;color:#7a1224}
  .qt .time{font-weight:800;font-size:18px;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
  .qt .key{position:absolute;right:-3px;bottom:-3px;min-width:21px;height:21px;padding:0 5px;border-radius:11px;background:#7a1224;color:#fff3c8;
    font-weight:800;font-size:11px;line-height:21px;text-align:center;border:2px solid #f2d792;pointer-events:none}
  .qt.paused .time{animation:qt-blink 1.1s steps(2,start) infinite}
  .qt.warn .bar{stroke:#c0152f}.qt.warn .time{color:#a30f26}
  .qt.warn{animation:qt-pulse .9s ease-in-out infinite}
  .qt.done{background:radial-gradient(circle at 35% 28%,#ffd9d9,#e5636f 62%,#a30f26);color:#fff;animation:qt-shake .5s ease-in-out 4}
  .qt.done .bar{stroke:transparent}.qt.done .ico{color:#fff}.qt.done .key{background:#fff3c8;color:#7a1224;border-color:#a30f26}
  @keyframes qt-blink{50%{opacity:.25}}
  @keyframes qt-pulse{50%{transform:scale(1.08)}}
  @keyframes qt-shake{0%,100%{transform:rotate(0)}20%{transform:rotate(-12deg)}40%{transform:rotate(12deg)}60%{transform:rotate(-8deg)}80%{transform:rotate(8deg)}}
  @media (max-width:800px){.qt{top:auto;bottom:14px;width:70px;height:70px}.qt .time{font-size:15px}.qt .ico{width:14px;height:14px}}
  @media (prefers-reduced-motion:reduce){.qt,.qt *{animation:none!important}}
  `;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  // ---------- разметка ----------
  const keyLabel = String(cfg.startKey || "").replace(/^Key/, "").replace(/^Digit/, "") || "T";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "qt";
  btn.innerHTML =
    '<svg class="ring" viewBox="0 0 80 80" aria-hidden="true"><circle class="track" cx="40" cy="40" r="34"/><circle class="bar" cx="40" cy="40" r="34"/></svg>' +
    '<span class="inner"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M9.5 2.5h5M12 2.5v3"/><circle cx="12" cy="14" r="7.5"/><path d="M12 14V9.5M12 14l3 2"/></svg>' +
    '<span class="time">0:00</span></span><span class="key" aria-hidden="true">' + keyLabel + "</span>";
  const bar = btn.querySelector(".bar");
  const timeEl = btn.querySelector(".time");

  // ---------- состояние ----------
  let state = "idle";          // idle | running | paused | done
  let remaining = TOTAL;       // мс
  let endAt = 0;
  let tickId = null;
  let audioCtx = null;

  const fmt = ms => {
    const s = Math.ceil(ms / 1000);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };

  function render() {
    timeEl.textContent = fmt(remaining);
    bar.style.strokeDashoffset = (CIRC * (1 - remaining / TOTAL)).toFixed(2);
    const warn = state === "running" && cfg.warnSeconds > 0 && remaining <= cfg.warnSeconds * 1000;
    btn.classList.toggle("paused", state === "paused");
    btn.classList.toggle("warn", warn);
    btn.classList.toggle("done", state === "done");
    const mins = fmt(TOTAL);
    const hint = {
      idle: "Запустить таймер " + mins,
      running: "Пауза",
      paused: "Продолжить",
      done: "Время вышло — нажмите, чтобы сбросить"
    }[state];
    btn.title = hint + " (клик или клавиша " + keyLabel + "; сброс — двойной клик или " + String(cfg.resetKey).replace(/^Key/, "") + ")";
    btn.setAttribute("aria-label", "Таймер: " + fmt(remaining) + ". " + hint);
  }

  // ---------- звук «дзинь» ----------
  function getAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) { audioCtx = null; }
    return audioCtx;
  }

  function ding(ctx, t0, vol) {
    // колокольчик: основной тон + несколько неточных обертонов, быстрый удар и плавное затухание
    const partials = [[1, 1], [2.76, 0.45], [5.4, 0.22], [8.93, 0.1]];
    const base = 1568; // нота соль 6
    partials.forEach(([mult, gain]) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = base * mult;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * gain), t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5 / Math.sqrt(mult));
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 1.7);
    });
  }

  function ringBell() {
    const ctx = getAudio();
    if (!ctx) return;
    const vol = Math.min(1, Math.max(0, Number(cfg.volume))) * 0.5;
    const n = Math.max(1, Math.round(Number(cfg.dings) || 1));
    const t = ctx.currentTime + 0.05;
    for (let i = 0; i < n; i++) ding(ctx, t + i * 0.85, vol);
  }

  // ---------- логика ----------
  function stopTick() { if (tickId) { clearInterval(tickId); tickId = null; } }

  function tick() {
    remaining = Math.max(0, endAt - Date.now());
    if (remaining <= 0) {
      stopTick();
      state = "done";
      remaining = 0;
      ringBell();
    }
    render();
  }

  function start() {
    getAudio(); // звук разрешается браузером только после клика/клавиши — подготавливаем его сразу
    if (state === "done") remaining = TOTAL;
    endAt = Date.now() + remaining;
    state = "running";
    stopTick();
    tickId = setInterval(tick, 200);
    render();
  }

  function pause() {
    remaining = Math.max(0, endAt - Date.now());
    stopTick();
    state = "paused";
    render();
  }

  function reset() {
    stopTick();
    state = "idle";
    remaining = TOTAL;
    render();
  }

  function toggle() {
    if (state === "running") pause();
    else if (state === "done") reset();
    else start();
  }

  btn.addEventListener("click", event => {
    // двойной клик = сброс; одиночный клик сработает дважды, поэтому игнорируем «второй» из пары
    if (event.detail === 2) { reset(); return; }
    toggle();
    btn.blur();
  });

  document.addEventListener("keydown", event => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const t = event.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (event.code === cfg.startKey) { event.preventDefault(); toggle(); }
    else if (event.code === cfg.resetKey) { event.preventDefault(); reset(); }
  });

  // ---------- таймер поверх окна с вопросом ----------
  // Открытое модальное окно блокирует всё, что вне его, поэтому на время вопроса значок переезжает внутрь окна.
  function place() {
    const open = document.querySelector("dialog[open]");
    const host = open || document.body;
    if (btn.parentNode !== host) host.appendChild(btn);
  }
  new MutationObserver(place).observe(document.documentElement, { attributes: true, attributeFilter: ["open"], subtree: true });

  document.body.appendChild(btn);
  render();
  place();
})();
