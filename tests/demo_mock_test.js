// Feeds the demo's fake Freebuff through a real terminal emulator and the real parser.
const assert = require("assert");
const { Terminal } = require("@xterm/headless"), P = require("../src/ui/parser.js");
const { createMockTui } = require("../demo/mock.js");
(async () => {
  const size = { cols: 100, rows: 34 }, term = new Terminal({ cols: 100, rows: 34, allowProposedApi: true });
  const w = (s) => new Promise((r) => term.write(s, r));
  const snap = () => { const b = term.buffer.active, o = []; for (let i = 0; i < 34; i++) o.push(b.getLine(i)?.translateToString(true) || ""); return o; };
  const tui = createMockTui((s) => term.write(s), () => size);
  tui.boot(); await w("");
  const tr = new P.Transcript(snap());
  const sent = "how do I reverse a string in python?";
  tui.write(sent); tui.write("\r");
  for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 100)); await w(""); tr.push(snap()); }
  const res = P.parseTurn(tr, sent, { width: 90 });
  console.log(res.blocks.map((b) => b.t + ": " + (b.text ?? b.items.join(" | "))).join("\n"));
  assert(/slicing|reverse|demo answer|Ты спросил|You asked/.test(res.raw) && res.blocks.some((b) => b.t === "code"), "answer + code found");
  assert(!/invite|streak|training|Enter a coding|for history/i.test(res.raw), "promo / footer chrome leaked: " + res.raw);
  console.log("anchored:", res.anchored, "| ad leaked:", /acme/i.test(res.raw), "| spinner leaked:", /thinking/.test(res.raw));
  tui.stop(); process.exit(0);
})();
