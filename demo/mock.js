/* Demo-only fake "Freebuff": draws a small full-screen terminal app (header, chat area, ad, input box)
   so the real E.F.B.U. UI and parser can be tried in a plain browser. No AI, no network. */
function createMockTui(emit, getSize, getLang, onSave) {
  const ru = () => (getLang ? getLang() : "en") === "ru";
  let convo = [], input = "", spin = "", timers = [], busy = false;
  const wrap = (t, w) => { const o = []; let l = ""; for (const x of t.split(" ")) { if ((l + " " + x).trim().length > w) { o.push(l); l = x; } else l = (l + " " + x).trim(); } if (l) o.push(l); return o; };
  const later = (ms, f) => { const id = setTimeout(f, ms); timers.push(id); };
  // Layout copied from a real Freebuff screen: logo and a dashed promo box at the top, messages below
  // them (top-anchored, scrolling when full), a dashed input box, two footer lines.
  const LOGO = ["██████   ██        ██████ ██████ ██     ██ ██████ ██████", "██       ██        ██     ██     ██     ██ ██  ██ ██", "█████    ██        ████   ████   █████  ██ ██  ██ ████", "██       ██        ██     ██     ██  ██ ██ ██  ██ ██", "██       ██████    ██████ ██████ █████  ████   ██ ██"];
  const PROMO = (C) => { const w = 44, line = (t) => "╎ " + t.padEnd(w - 4) + " ╎"; return ["┌" + "╌".repeat(w - 2) + "┐", line("1 day streak"), line("May use data for AI training"), line(""), line("✦ Refer friends → earn hours:"), line(""), line("Copy invite link  Learn More ↵"), "└" + "╌".repeat(w - 2) + "┘"]; };
  function draw() {
    const { cols: C, rows: R } = getSize(), area = Math.max(4, R - 9);
    const all = [...LOGO, "", ...PROMO(C), "", ...convo];
    const view = all.length > area ? all.slice(all.length - area) : all;
    const rows = view.slice();
    while (rows.length < area) rows.push("");
    if (spin) rows[area - 1] = spin;
    const inner = Math.max(10, C - 6), dash = "╌".repeat(C - 2);
    rows.push("┌" + dash + "┐", "╎" + " ".repeat(C - 2) + "╎", "╎ " + (input ? "> " + input : (busy ? "Add to the current task (/ for commands)" : "Enter a coding task or / for commands")).slice(-inner).padEnd(C - 3) + "╎", "╎" + " ".repeat(C - 2) + "╎", "└" + dash + "┘");
    rows.push("DeepSeek V4.1 Flash · high · ~\\project · /model to change · Chat: New chat", "← for history · ? for help");
    emit("\x1b[H" + rows.slice(0, R).map((r) => r.slice(0, C).padEnd(C)).join("\r\n"));
  }
  function reply(text) {
    const C = getSize().cols, w = Math.max(30, C - 10), short = text.length > 50 ? text.slice(0, 50) + "..." : text;
    if (ru()) {
      const L = ["● Прочитал README.md", "● Просмотрел 12 файлов", ""];
      L.push(...wrap('Ты спросил: "' + short + '". Это демо-ответ: он показывает, как E.F.B.U. превращает экран терминала в чат, без рекламы и без спиннера.', w), "");
      L.push("Что важно:", "- ответ собирается из того, что видно на экране", "- код распознаётся и получает кнопку копирования", "- выдели любой текст и нажми «Спросить об этом»", "", "Пример:", "", "    def reverse(s):", "        return s[::-1]", "", "Всё, попробуй кнопки на панели сверху.");
      return L;
    }
    const L = ["● Read README.md", "● Searched 12 files", ""];
    L.push(...wrap('You asked: "' + short + '". This is a demo answer, written to show how E.F.B.U. turns the terminal screen into a chat, with the ad and the spinner left out.', w), "");
    L.push("Things to know:", "- the answer is rebuilt from what is on the screen", "- code is detected and gets a copy button", "- select any text and press Ask about this", "", "Example:", "", "    def reverse(s):", "        return s[::-1]", "", "That is all, try the buttons in the toolbar.");
    return L;
  }
  // what Freebuff itself would save to its chat file (the real app reads that file)
  const saved = [], save = () => { if (onSave) onSave(JSON.parse(JSON.stringify(saved))); };
  function replyMd(text) {
    const short = text.length > 60 ? text.slice(0, 60) + "..." : text;
    return ru()
      ? 'Ты спросил: "' + short + '". Это демо-ответ: настоящий **E.F.B.U.** читает чат из файла самого Freebuff, поэтому тут нет рекламы, времени и мусора из консоли.\n\nЧто важно:\n\n- мысли открываются и закрываются кликом\n- код получает кнопку копирования\n- выдели текст и нажми «Спросить об этом»\n\n```python\ndef reverse(s):\n    return s[::-1]\n```\n\nВсё, попробуй кнопки на панели сверху.'
      : 'You asked: "' + short + '". This is a demo answer: the real **E.F.B.U.** reads the chat from Freebuff\'s own file, so there is no ad, no clock and no console noise here.\n\nGood to know:\n\n- thoughts open and close with a click\n- code gets a copy button\n- select text and press Ask about this\n\n```python\ndef reverse(s):\n    return s[::-1]\n```\n\nThat is all, try the buttons in the toolbar.';
  }
  function submit() {
    const text = input.trim(); input = "";
    if (!text || text[0] === "/") { draw(); return; } // slash commands (like /model) are not part of the demo
    const C = getSize().cols, e = wrap(text, Math.max(20, C - 8));
    e.forEach((l, i) => convo.push((i ? "  " : "> ") + l)); convo.push("");
    let n = 0; busy = true; draw();
    const tick = () => { spin = "⠋ thinking... " + (n++) + "s"; draw(); };
    tick(); for (let k = 1; k <= 2; k++) later(k * 1000, tick);
    const lines = reply(text), t0 = Date.now(), id = "m" + t0;
    saved.push({ id: "u" + id, v: "user", text, ts: new Date(t0).toISOString() }); later(500, save);
    const ai = { id, v: "ai", done: false, blocks: [] };
    later(1100, () => { saved.push(ai); ai.blocks.push({ k: "think", text: ru() ? "Пользователь спрашивает: «" + text + "». Нужно коротко объяснить и показать пример кода. Сначала загляну в README." : 'The user asks: "' + text + '". I should explain briefly and show a code example. Let me look at the README first.' }); save(); });
    later(1800, () => { ai.blocks.push({ k: "tool", sum: "Read README.md" }, { k: "tool", sum: "Search: reverse" }); save(); });
    later(2300 + lines.length * 150, () => { busy = false; draw(); ai.blocks.push({ k: "text", text: replyMd(text) }); ai.blocks.push({ k: "followups", items: [{ l: ru() ? "Покажи пример ещё раз" : "Show the example again", p: ru() ? "Покажи пример ещё раз" : "Show the example again" }] }); ai.done = true; ai.time = Math.max(1, Math.round((Date.now() - t0) / 1000)) + "s"; save(); });
    later(2300, () => { spin = ""; lines.forEach((l, i) => later(i * 150, () => { convo.push(l); draw(); })); });
  }
  return {
    boot() { emit("\x1b[?1049h\x1b[2J"); draw(); },
    draw,
    write(d) {
      if (d === "\r") submit();
      else if (d === "\x03") { input = ""; draw(); }
      else if (d === "\x7f") { input = input.slice(0, -1); draw(); }
      else if (d.startsWith("\x1b[200~")) { input += d.replace(/\x1b\[20[01]~/g, "").replace(/\s+/g, " "); draw(); }
      else if (d[0] !== "\x1b") { input += d; draw(); }
    },
    stop() { timers.forEach(clearTimeout); timers = []; }
  };
}
if (typeof module === "object") module.exports = { createMockTui };
