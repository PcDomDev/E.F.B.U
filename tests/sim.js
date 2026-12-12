// A small simulated Freebuff terminal UI (input box, /model picker, ask_user questionnaire).
// Key handling follows Freebuff's source; screens use the same layout as the real dumps.
class Sim {
  constructor(o = {}) {
    this.cols = 116; this.rows_n = 40; this.mode = "chat"; this.input = ""; this.convo = []; this.enters = 0; this.ignoreEnters = o.ignoreEnters || 0; this.mouseOn = !!o.mouse; this.focused = !o.unfocused; this.deaf = !!o.deaf; this.dropSlash = !!o.dropSlash;
    this.model = "DeepSeek V4.1 Flash Fast"; this.effort = "high"; this.focus = 0; this.submitted = null; this.busy = false;
    if (o.startPicker) { this.mode = "picker"; }
    this.cards = [["PREMIUM · Strongest price-to-performance models", "DeepSeek V4.1 Flash Fast", "high · Fastest · Images", "Free · Recommended"], ["", "DeepSeek V4.1 Flash", "high · Steady speed · Images", "Free"], ["", "Muse Spark 1.3", "high · Falls back when busy", "Free"],
      ["POWERFUL · Frontier models like GPT-6.1 Sol and more", "GPT-6 Luna", "high · Strong all-around · Images", "Paid plan"], ["", "Muse Ember", "medium · Meta · fast", "Paid plan"],
      ["STANDARD · Free and low-cost models", "Beam 1.0", "high · Reflection · coding · New", "May use data for AI training"], ["", "Nemotron 3.5 Lightning", "high · Fast", "May use data for AI training"], ["", "Solar Pro 4", "· Upstage flagship · Promotional", "May use data for AI training"]].map(([sec, n, t, d]) => ({ sec, n, t, d }));
  }
  startAsk(qs) { this.mode = "ask"; this.qs = qs; this.q = 0; this.o = 0; this.exp = 0; this.sub = false; this.typing = false; this.ans = qs.map(() => ({ single: null, multi: new Set(), custom: "" })); }
  text(ch, ts = Date.now()) {
    // after "/" Freebuff shows a command menu that eats keys typed faster than ~30 ms apart (like on the real machine)
    if (this.mode === "chat" && (!this.focused || this.deaf)) return;   // Freebuff ignores typed keys while its terminal is reported unfocused
    if (this.mode === "chat" && this.dropSlash && ch === "/" && !this.input) { this.dropSlash = false; return; }
    if (this.mode === "chat") {
      if (ch === "\x7f") { this.input = this.input.slice(0, -1); this.lastTs = ts; return; }
      if (this.input.startsWith("/") && this.lastTs && ts - this.lastTs < (this.minGap || 30)) { this.lastTs = ts; return; }
      this.input += ch; this.lastTs = ts;
    } else if (this.mode === "ask" && this.typing) this.ans[this.q].custom += ch; }
  mouse(d) {   // legacy ("\x1b[M" + 3 chars) or SGR ("\x1b[<b;x;yM|m") reports; the footer line is one big button that opens the picker
    let b, x, y, up;
    const m = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])$/.exec(d);
    if (m) { b = +m[1]; x = +m[2]; y = +m[3]; up = m[4] === "m"; } else { b = d.charCodeAt(3) - 32; x = d.charCodeAt(4) - 32; y = d.charCodeAt(5) - 32; up = b === 3; }
    if (!this.mouseOn || b > 3 && b < 32) return;
    if (!up && b === 0) { this.down = y; return; }
    if (up && this.down === y && this.mode === "chat" && /\/model to change/.test(this.rows()[y - 1] || "")) { this.mode = "picker"; this.focus = this.cards.findIndex((c) => c.n === this.model); this.clicks = (this.clicks || 0) + 1; }
    this.down = 0;
  }
  key(k) {
    if (this.mode === "chat") {
      if (k === "TAB") {   // Freebuff's source: Tab completes the highlighted command into "/model " without running it
        if (this.input.startsWith("/") && !/\s/.test(this.input)) { const first = ["/mcp", "/model", "/new", "/history", "/help"].find((c) => c.startsWith(this.input)); if (first) this.input = first + " "; }
        return;
      }
      if (k === "E" && (!this.focused || this.deaf)) return;
      if (k === "E") {
        this.enters++; (this.enterLog = this.enterLog || []).push(this.input); if (this.ignoreEnters > 0) { this.ignoreEnters--; return; }
        const menuOpen = this.input.startsWith("/") && !/\s/.test(this.input);
        if (menuOpen) { // Enter inside the open slash menu runs the HIGHLIGHTED entry (the first match), not the typed text
          const first = ["/mcp", "/model", "/new", "/history", "/help"].find((c) => c.startsWith(this.input));
          this.input = ""; if (first === "/model") { this.mode = "picker"; this.focus = this.cards.findIndex((c) => c.n === this.model); } else if (first) this.ran = first;
        }
        else if (this.input.trim() === "/model") { this.mode = "picker"; this.focus = this.cards.findIndex((c) => c.n === this.model); this.input = ""; }
        else if (/^\/(history|new|help|mcp)$/.test(this.input.trim())) { this.ran = this.input.trim(); this.input = ""; }   // the router trims, so "/history " is the command too
        else if (this.input) { this.convo.push("  [04:5" + this.convo.length + "]", "  " + this.input, ""); this.input = ""; }
      }
    } else if (this.mode === "picker") {
      const n = this.cards.length;
      if (k === "ESC") this.mode = "chat";
      else if (k === "U") this.focus = this.focus === n ? n - 1 : Math.max(0, this.focus - 1);
      else if (k === "D") this.focus = Math.min(n, this.focus + 1);          // n = the "Show fewer" toggle, not a card
      else if (k === "E" && this.focus < n) { this.model = this.cards[this.focus].n; this.mode = "chat"; }
    } else if (this.mode === "ask") this.askKey(k);
  }
  askKey(k) {
    const qs = this.qs, N = () => qs[this.q].opts.length, open = (qi, oi) => { this.exp = qi; this.q = qi; this.o = oi; this.sub = false; this.typing = false; };
    if (this.typing) { if (k === "E") { this.typing = false; if (!qs[this.q].multi) { if (this.q < qs.length - 1) open(this.q + 1, 0); else this.sub = true; } } return; }
    if (this.sub) { if (k === "E") { this.submitted = this.ans; this.mode = "chat"; } else if (k === "U") { this.sub = false; this.q = qs.length - 1; this.o = N(); } return; }
    if (k === "ESC") { this.submitted = null; this.mode = "chat"; return; }
    if (k === "D") { if (this.o < N()) this.o++; else if (this.q < qs.length - 1) open(this.q + 1, 0); else this.sub = true; }
    else if (k === "U") { if (this.o > 0) this.o--; else if (this.q > 0) open(this.q - 1, qs[this.q - 1].opts.length); }
    else if (k === "E") {
      const a = this.ans[this.q], custom = this.o === N();
      if (qs[this.q].multi) { if (custom) this.typing = true; else a.multi.has(this.o) ? a.multi.delete(this.o) : a.multi.add(this.o); }
      else if (custom) { a.single = null; this.typing = true; }
      else { a.single = this.o; if (this.q < qs.length - 1) open(this.q + 1, 0); else this.sub = true; }
    }
  }
  rows() {
    const C = this.cols, R = this.rows_n, out = [], pad = (t) => t.padEnd(C);
    const box = (lines, title) => { out.push("╭" + (title ? "─".repeat(40) + " " + title + " " : "").padEnd(C - 2, "─") + "╮"); lines.forEach((l) => out.push("│" + l.padEnd(C - 2) + "│")); out.push("╰" + "─".repeat(C - 2) + "╯"); };
    if (this.mode === "picker") {
      const lines = []; let fl = 0;
      this.cards.forEach((c, i) => {
        if (c.sec) lines.push(c.sec, "");
        if (i === this.focus) fl = lines.length;
        const sel = i === this.focus;
        lines.push("┌" + "─".repeat(60) + "┐", "│ " + (sel ? "› " : "  ") + c.n + " • " + c.t, "│    " + c.d, "└" + "─".repeat(60) + "┘");
      });
      lines.push(this.focus === this.cards.length ? "↑ Show fewer  ◄" : "↑ Show fewer");
      out.push(..." ".repeat(12).split("").map(() => ""));
      out.push(" ↑↓ choose model · Tab reasoning · Enter select · Esc cancel");
      const start = Math.max(0, Math.min(fl - 3, Math.max(0, lines.length - 20))), view = lines.slice(start, start + 20);
      out.push(...view);
    } else if (this.mode === "ask") {
      out.push("", "  Сейчас покажу…", "");
      const L = [""];
      this.qs.forEach((q, qi) => {
        const ex = this.exp === qi; L.push((ex ? "▼ " : "▶ ") + (qi + 1) + ". " + q.q);
        if (ex) { q.opts.forEach((o, oi) => { const on = q.multi ? this.ans[qi].multi.has(oi) : this.ans[qi].single === oi; L.push("     " + (q.multi ? (on ? "☑" : "☐") : (on ? "●" : "○")) + " " + o.l); if (o.d) L.push("       " + o.d); }); L.push("     " + (q.multi ? "☐" : "○") + " Custom"); }
        else L.push("   ↳ (click to answer)");
        L.push("");
      });
      L.push("╭──────────╮", "│  Submit  │    ↑↓ navigate • Enter select", "╰──────────╯");
      box(L, "Some questions for you");
    } else {
      out.push(" ███████████ Freebuff", "", " ┌" + "─".repeat(60) + "┐", " │ 3 day streak" + " ".repeat(48) + "│", " └" + "─".repeat(60) + "┘", "");
      out.push(...this.convo);
    }
    while (out.length < R - 8) out.push("");
    if (this.mode === "chat") out.length = R - 8;
    out.length = Math.min(out.length, R - 8 + (this.mode === "chat" ? 0 : 0));
    if (this.mode === "chat") {
      out.push(" 14.9K (1%)");
      if (this.input.startsWith("/") && !/\s/.test(this.input)) {
        // the slash menu replaces the input box (this is what hid the typed text from the app on the real machine)
        out.push("  > " + this.input + "█");
        ["/model  Change the model", "/new  New chat", "/history  Chat history", "/help  Help"].filter((l) => l.split(" ")[0].startsWith(this.input)).forEach((l) => out.push("  " + l));
      } else out.push("╭" + "─".repeat(C - 2) + "╮", "│" + " ".repeat(C - 2) + "│", "│  " + (this.input ? this.input + "█" : (this.busy ? "Add to the current task (/ for commands)" : "Enter a coding task or / for commands")).padEnd(C - 5) + "│", "│" + " ".repeat(C - 2) + "│", "╰" + "─".repeat(C - 2) + "╯");
    }
    const all = out.slice(0, R - 2); while (all.length < R - 2) all.push("");
    all.push(" " + this.model + " • " + this.effort + " · ~\\Downloads\\projects · /model to change · Chat: New chat", " ← for history · ? for help");
    return all.map((r) => r.slice(0, C));
  }
}
module.exports = { Sim };
