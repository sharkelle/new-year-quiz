/* Логика игры. Вопросы и ответы находятся отдельно в data.js. */
(() => {
  // Если data.js сломан, check.js покажет красную плашку с подсказкой — а игра не упадёт с ошибкой.
  if (!window.GAME_DATA || !Array.isArray(window.GAME_DATA.rounds)) return;
  const roundIndex = (new URLSearchParams(location.search).get("round") === "2" || location.pathname.endsWith("round2.html")) ? 1 : 0;
  const categories = window.GAME_DATA.rounds[roundIndex];
  const specials = window.GAME_DATA.specials;
  const $ = (id) => document.getElementById(id);
  const board = $("board");
  const dialog = $("question-dialog");
  const USED_KEY = "holidayQuizUsed";
  function loadUsed() {
    try { return new Set((JSON.parse(localStorage.getItem(USED_KEY) || "{}"))[roundIndex] || []); } catch { return new Set(); }
  }
  function saveUsed() {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(USED_KEY) || "{}") || {}; } catch {}
    all[roundIndex] = [...state.used];
    try { localStorage.setItem(USED_KEY, JSON.stringify(all)); } catch {}
  }
  const state = {
    used: loadUsed(),
    teams: JSON.parse(localStorage.getItem("holidayQuizTeams") || '[{"name":"Команда 1","score":0},{"name":"Команда 2","score":0}]'),
    team: 0,
    current: null,
    specialDecks: {}
  };
  const specialPoints = { truth: 100, film: 200, music: 200, box: 300 };

  // Спецзадания в клетках поля зафиксированы (без случайности).
  // Клетка выглядит как обычный вопрос, стоимость берётся из строки.
  // Берутся из data.js (раздел specialCells): category/row/number там считаются с 1.
  const SPECIAL_CELLS = ((window.GAME_DATA.specialCells) || [[], []]).map(round => {
    const cells = {};
    (round || []).forEach(c => {
      if (c && c.type && specials[c.type] && specials[c.type].items && specials[c.type].items[c.number - 1]) cells[`${c.category - 1}-${c.row - 1}`] = { kind: c.type, item: c.number - 1 };
    });
    return cells;
  });
  // Задания, уже занятые клетками поля (обоих раундов), не выпадают в нижних дополнительных играх.
  function reserved(key) {
    const out = [];
    SPECIAL_CELLS.forEach(cells => Object.values(cells).forEach(c => { if (c.kind === key) out.push(c.item); }));
    return out;
  }
  function freshDecks() {
    const decks = {};
    Object.keys(specials).forEach(key => { decks[key] = reserved(key); });
    return decks;
  }
  state.specialDecks = freshDecks();
  const teamIcons = ["🎄","⭐","🎁","❄️","🦌","🔔","☃️","✨"];

  const specialSlots = new Map();
  function prepareSpecialSlots() {
    specialSlots.clear();
    Object.entries(SPECIAL_CELLS[roundIndex] || {}).forEach(([key, spec]) => specialSlots.set(key, spec));
  }
  function renderBoard() {
    board.replaceChildren();
    categories.forEach((category) => {
      const heading = document.createElement("div");
      heading.className = "category";
      heading.textContent = category.name;
      board.append(heading);
    });
    const maxRows = Math.max(...categories.map(c => c.questions.length));
    for (let row = 0; row < maxRows; row++) {
      categories.forEach((category, col) => {
        const key = `${col}-${row}`;
        const special = specialSlots.get(key);
        if (!category.questions[row] && !special) {
          const blank = document.createElement("div"); blank.className = "tile empty"; board.append(blank); return;
        }
        const points = (row + 1) * (roundIndex ? 200 : 100);
        const button = document.createElement("button");
        button.className = "tile";
        button.textContent = `${points}`;
        button.disabled = state.used.has(key);
        button.setAttribute("aria-label", `${category.name}, ${points}`);
        button.addEventListener("click", () => {
          if (special) openSpecialCell(col, row, key, special);
          else openQuestion(col, row, key);
        });
        board.append(button);
      });
    }
  }

  function renderTeams() {
    const container = $("teams");
    container.replaceChildren();
    state.teams.forEach((team, i) => {
      const card = document.createElement("div");
      card.className = "team" + (state.team === i ? " active" : "");
      card.title = "Нажмите, чтобы выбрать команду, которая отвечает";
      const icon = document.createElement("span");
      icon.textContent = teamIcons[i % teamIcons.length];
      const name = document.createElement("input");
      name.value = team.name;
      name.setAttribute("aria-label", `Название команды ${i + 1}`);
      name.addEventListener("input", () => {
        team.name = name.value;
        localStorage.setItem("holidayQuizTeams", JSON.stringify(state.teams));
        updateTurnLabel();
      });
      const score = document.createElement("b");
      score.textContent = team.score;
      const select = document.createElement("button");
      select.className = "team-select";
      select.textContent = "Ход";
      select.setAttribute("aria-label", `Выбрать ${team.name}`);
      select.addEventListener("click", () => { state.team = i; updateScoreboard(); });
      const remove = document.createElement("button");
      remove.className = "team-remove";
      remove.textContent = "×";
      remove.title = "Удалить команду";
      remove.setAttribute("aria-label", `Удалить ${team.name}`);
      remove.disabled = state.teams.length <= 2;
      remove.addEventListener("click", () => removeTeam(i));
      card.append(icon, name, score, select, remove);
      container.append(card);
    });
    updateTurnLabel();
  }

  function updateTurnLabel() {
    $("turn-label").textContent = `Отвечает: ${state.teams[state.team]?.name || "—"}`;
  }
  function updateScoreboard() { localStorage.setItem("holidayQuizTeams", JSON.stringify(state.teams)); renderTeams(); }

  const MUSIC_LIMIT_MS = 5000;
  let musicAudio = null;
  let musicTimer = null;
  function stopMusic() {
    clearTimeout(musicTimer);
    musicTimer = null;
    if (musicAudio) {
      musicAudio.pause();
      try { musicAudio.currentTime = 0; } catch {}
      musicAudio = null;
    }
  }

  function showDialog(kicker, question, answer, actions, note = "") {
    stopMusic();
    dialog.classList.remove("special-plate");
    $("dialog-kicker").textContent = kicker;
    $("dialog-question").textContent = question;
    $("dialog-media").replaceChildren();
    const answerBox = $("dialog-answer");
    answerBox.textContent = answer || "";
    answerBox.hidden = !answer;
    const actionBox = $("dialog-actions");
    actionBox.replaceChildren();
    actions.forEach(({label, kind = "", onClick}) => {
      const button = document.createElement("button");
      button.className = `btn ${kind}`;
      button.textContent = label;
      button.addEventListener("click", onClick);
      actionBox.append(button);
    });
    $("dialog-note").textContent = note;
    if (!dialog.open) dialog.showModal();
  }

  function openQuestion(categoryIndex, questionIndex, key) {
    const category = categories[categoryIndex];
    const [question, answer] = category.questions[questionIndex];
    const points = (questionIndex + 1) * (roundIndex ? 200 : 100);
    state.current = { key, points };
    showDialog(`${category.name} · ${points} баллов`, question, "", [
      {label:"Показать ответ", onClick:() => { $("dialog-answer").hidden = false; }},
      {label:`Верно · +${points}`, kind:"gold", onClick:() => finishQuestion(true)},
      {label:`Неверно · −${points}`, onClick:() => finishQuestion(false)}
    ], `Отвечает: ${state.teams[state.team].name}`);
    $("dialog-answer").textContent = answer;
  }

  function finishQuestion(correct) {
    if (!state.current) return;
    if (state.used.has(state.current.key)) { state.current = null; dialog.close(); return; }
    state.used.add(state.current.key);
    saveUsed();
    state.teams[state.team].score += correct ? state.current.points : -state.current.points;
    state.current = null;
    renderBoard();
    updateScoreboard();
    dialog.close();
  }

  function specialContent(key, index) {
    const [a, b, c] = specials[key].items[index];
    if (key === "box") return { prompt: `${a}: ${b}`, answer: c };
    if (key === "music") return { prompt: `Музыкальный фрагмент №${index + 1}`, answer: `${a}. ${b}` };
    return { prompt: a, answer: b };
  }

  // Медиа задания: кнопка ▶ для музыки; для фильма — необязательная картинка/видео (3-й элемент задания в data.js).
  function buildSpecialMedia(key, index) {
    if (key === "music") {
      const wrap = document.createDocumentFragment();
      const audio = new Audio();
      audio.preload = "auto";
      audio.src = `music/fragment-${index + 1}.mp3`;
      const play = document.createElement("button");
      play.className = "btn gold";
      play.textContent = "▶";
      play.setAttribute("aria-label", `Включить музыкальный фрагмент ${index + 1}`);
      const hint = document.createElement("span");
      hint.className = "media-hint";
      hint.hidden = true;
      hint.textContent = `Аудиофайл пока не добавлен: music/fragment-${index + 1}.mp3`;
      const halt = () => {
        clearTimeout(musicTimer);
        musicTimer = null;
        audio.pause();
        try { audio.currentTime = 0; } catch {}
      };
      audio.addEventListener("playing", () => {
        clearTimeout(musicTimer);
        musicTimer = setTimeout(halt, MUSIC_LIMIT_MS);
      });
      audio.addEventListener("timeupdate", () => { if (audio.currentTime >= MUSIC_LIMIT_MS / 1000) halt(); });
      audio.addEventListener("seeking", () => { if (audio.currentTime > MUSIC_LIMIT_MS / 1000) audio.currentTime = 0; });
      audio.addEventListener("pause", () => clearTimeout(musicTimer));
      audio.addEventListener("ended", () => clearTimeout(musicTimer));
      audio.addEventListener("error", () => { hint.hidden = false; });
      play.addEventListener("click", () => {
        if (musicAudio && musicAudio !== audio) { musicAudio.pause(); }
        clearTimeout(musicTimer);
        musicAudio = audio;
        audio.pause();
        try { audio.currentTime = 0; } catch {}
        audio.play().then(() => { hint.hidden = true; }).catch(() => { hint.hidden = false; });
      });
      wrap.append(play, hint);
      return wrap;
    }
    return null;
  }

  // Кадр/видео к «Угадай фильм» показывается только вместе с ответом.
  function buildFilmAnswerMedia(index) {
    const media = specials.film.items[index][2];
    if (!media || !media.src) return null;
    const el = document.createElement(media.type === "video" ? "video" : "img");
    el.className = "answer-media";
    el.src = media.src;
    if (media.type === "video") el.controls = true; else el.alt = "Кадр из фильма";
    return el;
  }

  // Песня в ответе: отрезок задаётся в music-config.js (start/end, end: null = до конца).
  function toSeconds(v) {
    if (typeof v === "number") return v;
    if (typeof v === "string" && v.trim()) {
      const parts = v.trim().split(":").map(Number);
      if (parts.every(n => !Number.isNaN(n))) return parts.reduce((acc, n) => acc * 60 + n, 0);
    }
    return null;
  }
  function buildAnswerPlayer(index) {
    const answers = (window.MUSIC_CONFIG && window.MUSIC_CONFIG.answer) || {};
    const cfg = answers[index + 1] || answers.default || {};
    const start = toSeconds(cfg.start) || 0;
    const end = toSeconds(cfg.end);
    const fadeCfg = toSeconds(cfg.fadeOut !== undefined ? cfg.fadeOut : (window.MUSIC_CONFIG || {}).fadeOut);
    const fadeLen = fadeCfg === null ? 3 : fadeCfg; // секунд плавного затухания в конце; 0 — без затухания
    const wrap = document.createElement("div");
    wrap.className = "dialog-media";
    const audio = new Audio();
    audio.preload = "auto";
    audio.src = `music/fragment-${index + 1}.mp3`;
    const play = document.createElement("button");
    play.className = "btn gold";
    const hint = document.createElement("span");
    hint.className = "media-hint";
    hint.hidden = true;
    hint.textContent = `Аудиофайл пока не добавлен: music/fragment-${index + 1}.mp3`;
    const idle = () => { play.textContent = "▶ Включить песню"; };
    idle();
    let raf = 0;
    // Плавное затухание и остановка в конце отрезка (для песни целиком — в конце файла).
    const tick = () => {
      raf = 0;
      if (audio.paused) return;
      const stopAt = end !== null ? end : (isFinite(audio.duration) ? audio.duration : null);
      if (stopAt !== null) {
        const left = stopAt - audio.currentTime;
        if (left <= 0) { audio.pause(); try { audio.currentTime = start; } catch {} return; }
        audio.volume = fadeLen > 0 ? Math.min(1, Math.max(0, left / fadeLen)) : 1;
      }
      raf = requestAnimationFrame(tick);
    };
    const reset = () => { cancelAnimationFrame(raf); raf = 0; audio.volume = 1; idle(); };
    audio.addEventListener("pause", reset);
    audio.addEventListener("ended", reset);
    audio.addEventListener("playing", () => {
      play.textContent = "⏸ Остановить";
      if (!raf) raf = requestAnimationFrame(tick);
    });
    audio.addEventListener("error", () => { hint.hidden = false; });
    play.addEventListener("click", () => {
      if (!audio.paused) { audio.pause(); return; }
      if (musicAudio && musicAudio !== audio) musicAudio.pause();
      clearTimeout(musicTimer);
      musicAudio = audio;
      try { audio.currentTime = start; } catch {}
      audio.volume = 1;
      audio.play().then(() => { hint.hidden = true; }).catch(() => { hint.hidden = false; });
    });
    wrap.append(play, hint);
    return wrap;
  }

  function openSpecialCell(col, row, key, spec) {
    const points = (row + 1) * (roundIndex ? 200 : 100);
    const special = specials[spec.kind];
    state.current = { key, points };
    // Сначала яркая плашка: «это нетипичный вопрос», затем сам вопрос.
    showDialog("✦ Внимание! Особое задание ✦", special.title, "", [
      {label:"Показать задание →", kind:"gold", onClick:() => showSpecialCellQuestion(spec, points)}
    ], `${special.intro} · ${points} баллов`);
    dialog.classList.add("special-plate");
    $("dialog-media").textContent = spec.kind === "box" ? "📦" : "⚖️";
  }

  function showSpecialCellQuestion(spec, points) {
    const { prompt, answer } = specialContent(spec.kind, spec.item);
    showDialog(`${points} баллов · ${specials[spec.kind].title}`, prompt, "", [
      {label:"Показать ответ", onClick:() => {
        const box = $("dialog-answer");
        box.hidden = false;
        if (spec.kind === "film" && !box.querySelector(".answer-media")) {
          const pic = buildFilmAnswerMedia(spec.item);
          if (pic) box.append(pic);
        }
      }},
      {label:`Верно · +${points}`, kind:"gold", onClick:() => finishQuestion(true)},
      {label:`Неверно · −${points}`, onClick:() => finishQuestion(false)}
    ], `Отвечает: ${state.teams[state.team].name}`);
    $("dialog-answer").textContent = answer;
    const extra = buildSpecialMedia(spec.kind, spec.item);
    if (extra) $("dialog-media").append(extra);
  }

  function drawSpecial(key) {
    const deck = state.specialDecks[key] || (state.specialDecks[key] = []);
    const items = specials[key].items;
    const available = items.map((_, i) => i).filter(i => !deck.includes(i));
    if (!available.length) return null;
    const index = available[Math.floor(Math.random() * available.length)];
    deck.push(index);
    return {index, item:items[index], remaining:available.length - 1};
  }

  function openSpecial(key) {
    const special = specials[key];
    const draw = drawSpecial(key);
    if (!draw) {
      showDialog("Раунд завершён", `В раунде «${special.title}» уже закончились вопросы.`, "Все задания этого раунда уже выпадали. Повторов не будет.", [
        {label:"Закрыть", kind:"gold", onClick:() => dialog.close()},
        {label:"Начать раунд заново", onClick:() => { state.specialDecks[key] = reserved(key); openSpecial(key); }}
      ]);
      return;
    }
    renderSpecialCard(key, draw);
  }

  function renderSpecialCard(key, draw) {
    stopMusic();
    const special = specials[key];
    const { prompt, answer } = specialContent(key, draw.index);
    $("dialog-kicker").textContent = `Праздничный спецраунд · ${special.title}`;
    $("dialog-question").textContent = prompt;
    const media = $("dialog-media");
    media.replaceChildren();
    const extra = buildSpecialMedia(key, draw.index);
    if (extra) media.append(extra);
    const answerBox = $("dialog-answer");
    answerBox.textContent = `Ответ: ${answer}`;
    answerBox.hidden = true;
    $("dialog-note").textContent = `Случайное задание · осталось в этом раунде после него: ${draw.remaining}`;
    const actions = $("dialog-actions");
    actions.replaceChildren();
    const reveal = document.createElement("button");
    reveal.className = "btn";
    reveal.textContent = "Показать ответ";
    reveal.addEventListener("click", () => {
      answerBox.hidden = false;
      if (key === "film" && !answerBox.querySelector(".answer-media")) {
        const pic = buildFilmAnswerMedia(draw.index);
        if (pic) answerBox.append(pic);
      }
      if (key === "music" && !answerBox.querySelector(".answer-player")) {
        const player = buildAnswerPlayer(draw.index);
        player.classList.add("answer-player");
        player.style.marginTop = "12px";
        player.style.marginBottom = "0";
        answerBox.append(player);
      }
    });
    const next = document.createElement("button");
    next.className = "btn gold";
    next.textContent = draw.remaining > 0 ? "Следующий случайный вопрос →" : "Завершить раунд";
    next.addEventListener("click", () => {
      const nextDraw = drawSpecial(key);
      if (nextDraw) renderSpecialCard(key, nextDraw);
      else showDialog("Раунд завершён", `Все задания раунда «${special.title}» использованы.`, "Повторений не было!", [
        {label:"Закрыть", kind:"gold", onClick:() => dialog.close()},
        {label:"Начать раунд заново", onClick:() => { state.specialDecks[key] = reserved(key); openSpecial(key); }}
      ]);
    });
    const points = specialPoints[key];
    let awarded = false;
    const correct = document.createElement("button");
    correct.className = "btn gold";
    correct.textContent = `Верно · +${points}`;
    correct.addEventListener("click", () => {
      if (awarded) return;
      awarded = true;
      correct.disabled = true;
      state.teams[state.team].score += points;
      updateScoreboard();
    });
    actions.append(reveal, correct, next);
    if (!dialog.open) dialog.showModal();
  }

  function removeTeam(index) {
    if (state.teams.length <= 2) return;
    const removedCurrent = state.team === index;
    state.teams.splice(index, 1);
    if (state.team > index) state.team--;
    else if (removedCurrent) state.team = Math.min(index, state.teams.length - 1);
    updateScoreboard();
  }

  $("add-team").addEventListener("click", () => {
    const number = state.teams.length + 1;
    state.teams.push({name:`Команда ${number}`, score:0});
    state.team = state.teams.length - 1;
    updateScoreboard();
    const inputs = $("teams").querySelectorAll("input");
    inputs[inputs.length - 1]?.focus();
    inputs[inputs.length - 1]?.select();
  });
  $("switch-team").addEventListener("click", () => {
    state.team = (state.team + 1) % state.teams.length;
    updateScoreboard();
  });
  $("reset").addEventListener("click", () => {
    if (!confirm("Начать новую игру? Счёт, использованные вопросы и порядок спецраундов обнулятся.")) return;
    state.used.clear();
    try { localStorage.removeItem(USED_KEY); } catch {}
    state.teams.forEach(team => team.score = 0);
    state.team = 0;
    state.specialDecks = freshDecks();
    saveUsed();
    prepareSpecialSlots();
    renderBoard();
    updateScoreboard();
  });
  $("fullscreen").addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch { alert("Полноэкранный режим недоступен в этом браузере."); }
  });
  document.querySelectorAll("[data-special]").forEach(button => button.addEventListener("click", () => openSpecial(button.dataset.special)));
  document.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", stopMusic);
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });

  prepareSpecialSlots();
  renderBoard();
  updateScoreboard();
})();
