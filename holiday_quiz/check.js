/*
  Проверка data.js. Если там ошибка, вверху страницы появится красная плашка с подсказкой.
  Подключается ПЕРВЫМ, до data.js — чтобы поймать ошибку синтаксиса (лишняя/пропущенная скобка, запятая, кавычка).
*/
(() => {
  const problems = [];
  let syntaxError = null;

  window.addEventListener("error", (e) => {
    if (e.filename && /data\.js/.test(e.filename)) {
      syntaxError = `строка ${e.lineno}, столбец ${e.colno}: ${e.message}`;
    }
  }, true);

  const isText = (v) => typeof v === "string" && v.trim() !== "";

  function validate(g) {
    if (!g || !Array.isArray(g.rounds)) { problems.push("В data.js не найден раздел rounds."); return; }
    if (g.rounds.length !== 2) problems.push(`Раундов должно быть 2, а сейчас ${g.rounds.length}.`);
    g.rounds.forEach((round, ri) => {
      if (!Array.isArray(round)) { problems.push(`Раунд ${ri + 1}: ожидается список категорий в [ ].`); return; }
      if (round.length !== 6) problems.push(`Раунд ${ri + 1}: категорий ${round.length}, а должно быть 6.`);
      round.forEach((cat, ci) => {
        const where = `Раунд ${ri + 1}, категория №${ci + 1}`;
        if (!cat || !isText(cat.name)) problems.push(`${where}: нет названия (name).`);
        if (!cat || !Array.isArray(cat.questions)) { problems.push(`${where}: нет списка questions.`); return; }
        if (cat.questions.length > 5) problems.push(`${where} («${cat.name}»): вопросов ${cat.questions.length}, а нужно не больше 5.`);
        cat.questions.forEach((qa, qi) => {
          if (!Array.isArray(qa) || !isText(qa[0]) || !isText(qa[1])) {
            problems.push(`${where} («${cat && cat.name}»), вопрос №${qi + 1}: должно быть ["Вопрос", "Ответ"] — оба текста непустые.`);
          }
        });
      });
    });
    const sp = g.specials || {};
    const need = { truth: 2, film: 2, music: 2, box: 3 };
    const names = { truth: "Правда или миф", film: "Угадай фильм", music: "Угадай мелодию", box: "Чёрный ящик" };
    Object.keys(need).forEach((k) => {
      const block = sp[k];
      if (!block || !Array.isArray(block.items)) { problems.push(`Спецзадания «${names[k]}»: нет раздела ${k} со списком items.`); return; }
      if (!isText(block.title)) problems.push(`«${names[k]}»: нет title.`);
      block.items.forEach((it, i) => {
        if (!Array.isArray(it) || it.slice(0, need[k]).some((x) => !isText(x))) {
          problems.push(`«${names[k]}», задание №${i + 1}: нужно ${need[k]} непустых текста в кавычках.`);
        }
      });
    });
    (g.specialCells || []).forEach((round, ri) => {
      (round || []).forEach((c, i) => {
        const where = `Раунд ${ri + 1}, спрятанное задание №${i + 1} (specialCells)`;
        const list = c && sp[c.type] && sp[c.type].items;
        if (!c || !list) { problems.push(`${where}: type должен быть "truth" или "box".`); return; }
        if (!(c.category >= 1 && c.category <= 6)) problems.push(`${where}: category должна быть от 1 до 6.`);
        if (!(c.row >= 1 && c.row <= 5)) problems.push(`${where}: row должна быть от 1 до 5.`);
        if (!list[c.number - 1]) problems.push(`${where}: задания №${c.number} в разделе «${names[c.type]}» нет (всего ${list.length}).`);
      });
    });
  }

  function show() {
    if (!window.GAME_DATA) {
      problems.unshift("Файл data.js не загрузился: в нём синтаксическая ошибка"
        + (syntaxError ? ` (${syntaxError})` : " (подробности — в консоли браузера, клавиша F12)")
        + ". Чаще всего это лишняя или пропущенная скобка ] } , запятая или кавычка рядом с последней правкой.");
    } else {
      try { validate(window.GAME_DATA); } catch (err) { problems.push("Не удалось проверить data.js: " + err.message); }
    }
    if (!problems.length) return;
    const box = document.createElement("div");
    box.setAttribute("role", "alert");
    box.style.cssText = "position:relative;z-index:50;max-width:1100px;margin:14px auto;padding:16px 22px;border-radius:18px;background:#fff1f0;color:#7a1224;border:2px solid #c0392b;font:600 14px/1.5 Manrope,Arial,sans-serif;box-shadow:0 10px 30px #0006";
    const title = document.createElement("div");
    title.style.cssText = "font-size:16px;font-weight:800;margin-bottom:6px";
    title.textContent = "⚠ В файле data.js нужно кое-что поправить";
    const list = document.createElement("ul");
    list.style.cssText = "margin:0;padding-left:20px";
    problems.slice(0, 12).forEach((p) => { const li = document.createElement("li"); li.textContent = p; list.append(li); });
    box.append(title, list);
    document.body.prepend(box);
  }

  document.addEventListener("DOMContentLoaded", show);
})();
