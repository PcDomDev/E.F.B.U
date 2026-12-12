/* E.F.B.U. screen helpers that go beyond reading chat: they understand Freebuff's questionnaire (ask_user),
 * its model picker and its input box, and plan the key presses to operate them. The key rules were read
 * from Freebuff's open source (cli/src/components/ask-user, freebuff-model-selector). Pure functions, no DOM. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./parser.js"));
  else root.EFBU_Drive = factory(root.EFBU_Parser);
})(typeof self !== "undefined" ? self : this, function (P) {
  "use strict";
  const BAR = /^[\s│┃║┆┇┊┋╎╏|]+|[\s│┃║┆┇┊┋╎╏|]+$/g;
  const inner = (r) => r.replace(BAR, "");
  const isEdge = (r) => /^\s*[╭╰┌└┏┗╔╚]/.test(r) && /[─━═┄┅┈┉╌╍]{3,}/.test(r);

  /* ---------- the input box (what is typed but not sent yet) ---------- */
  function rawBoxText(rows) {
    if (rows.some((r) => /Some questions for you/i.test(r))) return null;
    const sp = P.splitScreen(rows);
    if (sp.boxTop < 0) return null;
    const out = [];
    for (let i = sp.boxTop + 1; i < rows.length; i++) {
      if (isEdge(rows[i]) || P.isBorderRow && P.isBorderRow(rows[i])) break;
      const t = inner(rows[i]); if (t) out.push(t);
    }
    return out.join(" ");
  }
  const PLACEHOLDER = /^\S{0,2}\s?(nter a coding task|Enter a coding task|a coding task|dd to the current task|Add to the current task|to the current task)/i;   // matched by the tail: a blinking cursor can cover the first letter
  function inputBoxText(rows) {
    const txt = rawBoxText(rows);
    return txt === null || PLACEHOLDER.test(txt) ? "" : txt; // the empty-box hint is not typed text
  }
  /* The input box's hint tells whether Freebuff is working: "Add to the current task" while it runs,
   * "Enter a coding task" when it is idle. Anything else (typed text, questionnaire, menus) is unknown. */
  function inputState(rows) {
    const txt = rawBoxText(rows);
    if (txt === null) return "unknown";
    if (/^\S{0,2}\s?(dd to the current task|Add to the current task|to the current task)/i.test(txt)) return "busy";
    if (/^\S{0,2}\s?(nter a coding task|Enter a coding task|a coding task)/i.test(txt)) return "idle";
    return "unknown";
  }

  /* ---------- footer: "DeepSeek V4.1 Flash Fast • high · ~\proj · /model to change · Chat: ..." ---------- */
  function footerModel(rows) {
    const r = rows.find((x) => /\/model to change/.test(x)); if (!r) return null;
    const first = r.trim().split(/\s+[·]\s+/)[0] || "", m = first.split(/\s+•\s+/);
    return m[0] ? { name: m[0].trim(), effort: (m[1] || "").trim() } : null;
  }

  /* ---------- the questionnaire ("Some questions for you") ---------- */
  function parseAskBox(rows) {
    const i0 = rows.findIndex((r) => /Some questions for you/i.test(r));
    if (i0 < 0) return null;
    const qs = []; let q = null, opt = null;
    for (let i = i0 + 1; i < rows.length; i++) {
      if (/^\s*[╰└┗╚]/.test(rows[i])) break;
      const t = inner(rows[i]); if (!t) continue;
      let m;
      if ((m = t.match(/^([▼▶▸▾])\s*(\d+)\.\s*(.+)$/))) { q = { n: +m[2], text: m[3].trim(), expanded: m[1] === "▼" || m[1] === "▾", opts: [], multi: false, hasCustom: false, status: "" }; qs.push(q); opt = null; continue; }
      if (!q) continue;
      if ((m = t.match(/^([○●◯◉☐☑])\s+(.+)$/))) {
        const multi = m[1] === "☐" || m[1] === "☑"; if (multi) q.multi = true;
        if (/^Custom\b/i.test(m[2])) { q.hasCustom = true; opt = null; } else { opt = { l: m[2].trim(), d: "", on: m[1] === "●" || m[1] === "☑" }; q.opts.push(opt); }
        continue;
      }
      if ((m = t.match(/^↳\s*(.*)$/))) { q.status = m[1]; continue; }
      if (/^Submit\b|navigate|Close ✕|^╭|^╰/.test(t) || /^[╭╰│]/.test(t)) continue;
      if (opt && q.expanded) opt.d = (opt.d ? opt.d + " " : "") + t;
    }
    return qs.length ? { qs, titleRow: i0 } : null;
  }

  /* Key plan that answers the questionnaire. Focus starts on question 1, option 1 (expanded).
   * Rules (from Freebuff): Down past the last option (incl. "Custom") opens the next question, or the Submit
   * button after the last one; Enter on a single-select option picks it and moves on by itself; Enter on a
   * multi-select option only toggles; Enter on Custom starts typing, Enter again finishes. Enter on Submit sends.
   * tokens: U D E, and "T:text". ans[i] = { single: idx|null, multi: [idx], custom: "text"|"" } */
  function askPlan(qs, ans) {
    const out = [];
    qs.forEach((q, qi) => {
      const N = q.opts.length, a = (ans && ans[qi]) || {}; let cur = 0;
      const go = (t) => { while (cur < t) { out.push("D"); cur++; } while (cur > t) { out.push("U"); cur--; } };
      const custom = (a.custom || "").trim();
      if (q.multi) {
        const pick = [...(a.multi || [])].sort((x, y) => x - y);
        pick.forEach((t) => { go(t); out.push("E"); });
        if (custom) { go(N); out.push("E", "T:" + custom, "E"); }
        go(N); out.push("D"); // past the last option: next question, or Submit
      } else if (custom) { go(N); out.push("E", "T:" + custom, "E"); }
      else if (a.single != null) { go(a.single); out.push("E"); }
      else { go(N); out.push("D"); } // skipped
    });
    out.push("E"); // Submit
    return out;
  }

  /* ---------- the model picker ("↑↓ choose model · Tab reasoning · Enter select · Esc cancel") ---------- */
  function parseModelPicker(rows) {
    const h = rows.findIndex((r) => /choose model/i.test(r)); if (h < 0) return null;
    const cards = []; let section = "", i = h + 1;
    while (i < rows.length) {
      const r = rows[i], t = r.trim();
      if (!t) { i++; continue; }
      if (/^[A-Z][A-Z ]{3,}\s+·\s+\S/.test(t) && !/^[┌╭│╎]/.test(t)) { section = t; i++; continue; }
      if (P.isBorderRow(r) && /^\s*[┌╭┏╔]/.test(r)) {
        const body = []; let j = i + 1;
        while (j < rows.length && !(P.isBorderRow(rows[j]) && /^\s*[└╰┗╚]/.test(rows[j]))) { const x = inner(rows[j]); if (x) body.push(x); j++; }
        if (j >= rows.length) break; // card cut off by the bottom of the screen
        if (body.length) {
          const sel = /^[›>]\s*/.test(body[0]), title = body[0].replace(/^[›>]\s*/, ""), m = title.match(/^(.+?)\s+[•·]\s+(.*)$/);
          const detail = body.slice(1).join(" · "), all = title + " " + detail;
          cards.push({ name: (m ? m[1] : title).trim(), title, detail, selected: sel, section, paid: /Paid plan/i.test(all), free: /\bFree\b/.test(all) });
        }
        i = j + 1; continue;
      }
      i++;
    }
    return cards.length ? { cards } : null;
  }

  /* Freebuff's own confirmation screens (session admission) name the key they wait for: "Enter: confirm and send", "Enter: retry" ... */
  function gateAction(rows) {
    for (const r of rows) { const m = r.match(/Enter:\s*(confirm and send|take over|retry|choose another model)/i); if (m) return m[1].toLowerCase(); }
    return null;
  }

  return { inputBoxText, inputState, footerModel, parseAskBox, askPlan, parseModelPicker, gateAction };
});
