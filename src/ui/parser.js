/* E.F.B.U. screen parser.
 * Freebuff is a full-screen terminal app with no machine-readable output, so we read the
 * emulated screen and rebuild the conversation from it. Everything here is heuristic and
 * deliberately independent of the DOM so it can be unit-tested in Node (tests/parser.test.js). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.EFBU_Parser = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const HZ = "─━═┄┅┈┉╌╍\\-_", CORN = "┌┐└┘╭╮╰╯┏┓┗┛╔╗╚╝┬┴├┤┼", BAR = "│┃║┆┇┊┋╎╏|";
  const BORDERED = new RegExp("^\\s*[" + BAR + "] ?(.*?) ?[" + BAR + "]\\s*$");
  const BORDER_CH = new RegExp("[" + HZ + CORN + "]", "g");
  const PURE_BORDER = new RegExp("^[\\s" + HZ + CORN + BAR + "]*$");
  const STEP = /^\s*[●⏺◆◇▸▶►✓✔✗✘⚙⎿✻✶]\s+\S/;
  const LIST = /^\s*([-*•▪◦]|\d+[.)])\s+\S/;
  /* a row that is (almost) only border characters: top or bottom edge of a box */
  const isBorder = (r) => { const t = r.trim(); return t.length >= 12 && (t.match(BORDER_CH) || []).length >= t.replace(/\s/g, "").length * 0.8 && /[─━═┄┅┈┉╌╍]|-{4}/.test(t); };

  /* Lines that are never part of an answer. Users can add their own patterns in Settings. */
  const DEFAULT_FILTERS = [
    "\\bsponsored\\b", "^\\s*\\[?ad\\]?\\s*[:·|•-]", "\\bads?\\s+by\\b", "\\bhide ads?\\b", "\\bremove ads?\\b",
    "^\\s*[⠁-⣿◐◓◑◒✻✶✳✢·•*]\\s*(thinking|working|running|generating|loading|reading|searching)",
    "invite link", "invite a friend", "\\bAd \\[Report", "end session", "get the mobile app", "pick up any conversation", "session active", "\\d+(\\.\\d+)?K \\(\\d+%\\)", "freebuff\\.com", "refer friends", "day streak", "data for ai training", "\\bfor history\\b", "\\? for help", "/model to change", "enter a coding task", "[█▀▄▌▐]{4,}",
    "\\besc\\s+to\\s+(interrupt|cancel|stop)\\b", "\\bshift\\+tab\\b", "\\bctrl\\+[a-z]\\s+to\\b", "^\\s*\\?\\s+for shortcuts"
  ];
  const compile = (list) => list.map((s) => { try { return new RegExp(s, "i"); } catch (e) { return null; } }).filter(Boolean);

  const norm = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const stripLead = (s) => s.replace(/^[^\p{L}\p{N}]+/u, "").replace(/^(you|me|user)\s*:\s*/i, "");

  /* Split a screen into the part above the input box and the box itself.
   * The input box is the LAST pair of border rows (top edge + bottom edge, at most 12 rows apart);
   * the footer below it and everything from its top edge down is chrome. */
  function splitScreen(rows) {
    const r = rows.map((x) => x.replace(/\s+$/, ""));
    const edges = [];
    r.forEach((x, i) => { if (isBorder(x)) edges.push(i); });
    let top = -1;
    const lowHalf = edges.filter((i) => i >= r.length * 0.4);
    if (lowHalf.length) {
      const last = lowHalf[lowHalf.length - 1], prev = edges.filter((i) => i < last).pop();
      top = prev !== undefined && last - prev <= 12 && prev >= r.length * 0.3 ? prev : last;
    }
    return { content: top >= 0 ? r.slice(0, top) : r, boxTop: top };
  }

  /* Rebuilds a scrolling transcript from successive screen snapshots of one conversation turn.
   * Invariant: the last P.length entries of T mirror P (the previous content zone, footer excluded). */
  function bestShift(C, P, top) {
    let best = 0, bestScore = -1, nb = 0;
    for (let i = top; i < C.length; i++) if (C[i]) nb++;
    for (let s = 0; s < Math.max(1, P.length); s++) {
      let sc = 0;
      for (let i = top; i < C.length; i++) { const j = i + s; if (j >= P.length) break; if (C[i] && C[i] === P[j]) sc++; }
      if (sc > bestScore) { bestScore = sc; best = s; }
    }
    return { s: best, ok: bestScore >= Math.max(2, nb * 0.25) };
  }

  class Transcript {
    constructor(rows, opts) {
      this.filters = compile((opts && opts.filters) || DEFAULT_FILTERS);
      const c = this._clean(splitScreen(rows).content);
      this.T = c.slice(); this.P = c.slice(); this.Pfull = c.slice(); this.base = c.slice();
      this.top = c.length; // header rows that never scroll
      this.bot = 0; // footer rows (ad / status) that never scroll
      this.scrolled = false;
    }
    _clean(content) {
      // rows that are obviously chrome (spinners, ads, key hints) are blanked so they never enter the transcript
      return content.map((x) => (this.filters.some((f) => f.test(x)) ? "" : x));
    }
    push(rows) {
      const C = this._clean(splitScreen(rows).content);
      if (!C.length || !this.P.length) { this.Pfull = C; return; }
      let top = this.top;
      for (let i = 0; i < Math.min(top, C.length); i++) if (C[i] !== this.base[i]) { top = i; break; }
      top = Math.min(top, C.length);
      let Cc = C.slice(0, Math.max(top, C.length - this.bot));
      let r = bestShift(Cc, this.P, top);
      if (r.ok && r.s > 0) {
        this.scrolled = true;
        const Pf = this.Pfull;
        let k = 0;
        while (k < C.length - top && k < Pf.length && C[C.length - 1 - k] === Pf[Pf.length - 1 - k] && C[C.length - 1 - k] !== Pf[Pf.length - 1 - k + r.s]) k++;
        if (k > this.bot) {
          const d = k - this.bot;
          this.T.length = Math.max(0, this.T.length - d);
          this.P = this.P.slice(0, Math.max(0, this.P.length - d));
          this.bot = k;
          Cc = C.slice(0, Math.max(top, C.length - k));
          r = bestShift(Cc, this.P, top);
        }
        let t = 0;
        while (t < C.length && C[t] === Pf[t] && C[t] !== Pf[t + r.s]) t++;
        if (t < top) top = t;
      }
      const s = r.ok ? r.s : 0, P = this.P, w = this.T.length - P.length;
      for (let i = top; i < Cc.length && i + s < P.length; i++) if (Cc[i]) this.T[w + i + s] = Cc[i];
      for (let i = Math.max(top, P.length - s); i < Cc.length; i++) this.T.push(Cc[i]);
      this.top = top; this.P = Cc; this.Pfull = C;
    }
  }

  /* Clean lines, drop chrome and ads, and keep the lines that follow the user's message. */
  function answerLines(tr, sent, opts) {
    const filters = compile((opts && opts.filters) || DEFAULT_FILTERS);
    let lines = tr.T.slice();
    const sn = norm(stripLead(sent || ""));
    let start = -1, anchored = false;
    if (sn) {
      const key = sn.slice(0, 24);
      // prefer a line that STARTS with our message (the echo); only then accept one that merely contains it
      for (const loose of key.length >= 12 ? [false, true] : [false]) {
        for (let i = lines.length - 1; i >= 0 && !anchored; i--) {
          const l = norm(stripLead(lines[i].replace(BORDERED, "$1")));
          if (!l) continue;
          if (key.length >= 12 ? (loose ? l.includes(key) : l.startsWith(key)) : l === sn) { start = i; anchored = true; }
        }
        if (anchored) break;
      }
      if (anchored) {
        let j = start + 1;
        const bodyOf = (x) => norm(stripLead(x.replace(BORDERED, "$1")));
        while (j < lines.length && bodyOf(lines[j]) && sn.includes(bodyOf(lines[j])) && bodyOf(lines[j]).length > 2) j++;
        start = j - 1;
      }
    }
    if (!anchored) start = tr.base.length - 1;
    lines = lines.slice(start + 1);
    if (!tr.scrolled) { // short answers never scroll: rows still equal to the baseline (ad, status) are chrome
      const first = start + 1;
      while (lines.length) {
        const idx = first + lines.length - 1;
        const last = lines[lines.length - 1];
        if (!last.trim() || (idx < tr.base.length && tr.base[idx] === last)) lines.pop(); else break;
      }
    }
    const out = [];
    for (let x of lines) {
      if (PURE_BORDER.test(x) && x.trim()) continue;
      const m = x.match(BORDERED);
      if (m) x = m[1];
      if (filters.some((f) => f.test(x))) continue;
      out.push(x.replace(/\s+$/, ""));
    }
    while (out.length && !out[out.length - 1].trim()) out.pop();
    while (out.length && !out[0].trim()) out.shift();
    return { lines: out, anchored };
  }

  /* Turn hard-wrapped terminal lines back into paragraphs, lists, code blocks and step groups. */
  function toBlocks(lines, width) {
    const blocks = [];
    let para = null, code = null, fence = false;
    const flush = () => { if (para) { blocks.push({ t: "p", text: para.join(" ") }); para = null; } };
    const endCode = () => { if (code) { blocks.push({ t: "code", text: code.join("\n").replace(/\n+$/, "") }); code = null; } };
    const W = width || Math.max(40, ...lines.map((l) => l.length));
    lines.forEach((raw, idx) => {
      const line = raw.replace(/\t/g, "    ");
      if (/^\s*```/.test(line)) { flush(); if (fence) { endCode(); fence = false; } else { fence = true; code = []; } return; }
      if (fence) { code.push(line); return; }
      const indented = /^( {4,})\S/.test(line) && !LIST.test(line);
      if (indented && (code || !para || /[:]\s*$/.test(para[para.length - 1] || ""))) { flush(); code = code || []; code.push(line.slice(4)); return; }
      if (code && !line.trim()) { code.push(""); return; }
      endCode();
      if (!line.trim()) { flush(); return; }
      if (STEP.test(line)) {
        flush();
        const last = blocks[blocks.length - 1];
        const txt = line.replace(/^\s*[●⏺◆◇▸▶►✓✔✗✘⚙⎿✻✶]\s+/, "");
        if (last && last.t === "steps") last.items.push(txt); else blocks.push({ t: "steps", items: [txt] });
        return;
      }
      if (LIST.test(line)) { flush(); blocks.push({ t: "li", text: line.replace(/^\s*([-*•▪◦]|\d+[.)])\s+/, (m, g) => (/\d/.test(g) ? g + " " : "• ")) }); para = null; const b = blocks[blocks.length - 1]; para = null; b._open = true; return; }
      const lb = blocks[blocks.length - 1];
      if (lb && lb.t === "li" && lb._open && /^\s{2,}\S/.test(line)) { lb.text += " " + line.trim(); return; }
      if (lb && lb._open) lb._open = false;
      const trimmed = line.trim();
      if (para) {
        const prev = para[para.length - 1];
        const wrapped = prev.length >= W - 14 || (!/[.!?:;)]$/.test(prev) && /^[a-zа-яё]/.test(trimmed));
        if (wrapped) para.push(trimmed); else { flush(); para = [trimmed]; }
      } else para = [trimmed];
    });
    flush(); endCode();
    blocks.forEach((b) => delete b._open);
    return blocks;
  }

  function parseTurn(tr, sent, opts) {
    const a = answerLines(tr, sent, opts);
    return { blocks: toBlocks(a.lines, opts && opts.width), raw: a.lines.join("\n"), anchored: a.anchored };
  }

  return { Transcript, parseTurn, splitScreen, toBlocks, answerLines, DEFAULT_FILTERS, norm, isBorderRow: isBorder };
});
