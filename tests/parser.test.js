// Run: node tests/parser.test.js   (needs: npm i @xterm/headless)
const assert = require("assert");
const { Terminal } = require("@xterm/headless");
const P = require("../src/ui/parser.js");

const COLS = 80, ROWS = 24, VIEW = 16; // chat area rows 2..17
function makeTui(opts) {
  const term = new Terminal({ cols: COLS, rows: ROWS, allowProposedApi: true });
  const convo = [];
  let input = "", spinner = "";
  const draw = () => {
    const view = convo.slice(-VIEW);
    const rows = [];
    rows.push("  FREEBUFF 0.2.38  ~/proj  GLM Flash", "");
    for (let i = 0; i < VIEW; i++) rows.push(view[i] || "");
    rows[opts.spinnerRow ?? 17] = spinner || rows[opts.spinnerRow ?? 17];
    rows[18] = opts.ad;
    rows.push("╭" + "─".repeat(COLS - 2) + "╮", "│ " + ("> " + input).padEnd(COLS - 4) + " │", "╰" + "─".repeat(COLS - 2) + "╯");
    rows.push("  esc to interrupt   shift+tab: mode");
    return "\x1b[H" + rows.map((r) => r.slice(0, COLS).padEnd(COLS)).join("\r\n");
  };
  const snap = () => { const b = term.buffer.active, out = []; for (let i = 0; i < ROWS; i++) out.push((b.getLine(i)?.translateToString(true)) || ""); return out; };
  const flush = () => new Promise((r) => term.write(draw(), r));
  term.write("\x1b[?1049h");
  return { convo, snap, flush, set: (i, sp) => { input = i ?? input; spinner = sp ?? spinner; } };
}

const wrap = (t, w = 70) => { const out = []; let l = ""; for (const wd of t.split(" ")) { if ((l + " " + wd).trim().length > w) { out.push(l); l = wd; } else l = (l + " " + wd).trim(); } if (l) out.push(l); return out; };

async function run(name, { sent, answer, ad, spinnerRow }) {
  const tui = makeTui({ ad, spinnerRow });
  tui.convo.push("Welcome to Freebuff. Type a task.", "", "> earlier question here", "Earlier answer, line one.", "Earlier answer, line two.", "");
  await tui.flush();
  const tr = new P.Transcript(tui.snap());
  tui.convo.push("> " + sent, "");
  await tui.flush(); tr.push(tui.snap());
  for (let k = 0; k < 4; k++) { tui.set(null, "⠋ thinking... " + k + "s"); await tui.flush(); tr.push(tui.snap()); }
  tui.set(null, "");
  for (const line of answer) { tui.convo.push(line); await tui.flush(); tr.push(tui.snap()); }
  const res = P.parseTurn(tr, sent, { width: 70 });
  return { res, text: res.blocks.map((b) => b.t + ":" + (b.text ?? b.items.join("|"))).join("\n") };
}

(async () => {
  const para = wrap("A string in Python is a sequence, so you can reverse it with slicing, which is short, fast and idiomatic for almost every case you will ever meet in practice.");
  const answer = [...para, "", "Options:", "- slicing with a negative step", "- the reversed() builtin joined together", "", "Example:", "", "    s = 'hello'", "    print(s[::-1])", "", "That prints olleh."];
  // 1) long answer that scrolls, known ad format
  let r = await run("scroll+ad", { sent: "explain how to reverse a string in python", answer, ad: "Ad · Acme DB - fast SQL for teams · acme.example" });
  console.log(r.text, "\n---");
  assert(r.res.anchored, "anchor found");
  assert(!/acme|thinking|esc to|earlier/i.test(r.res.raw), "no ad / spinner / old history leaked");
  assert(r.res.blocks[0].t === "p" && r.res.blocks[0].text.includes("idiomatic for almost every case"), "paragraph un-wrapped");
  assert(r.res.blocks.some((b) => b.t === "code" && b.text.includes("s[::-1]")), "code block found");
  assert(r.res.blocks.filter((b) => b.t === "li").length === 2, "two list items");
  // 2) unknown ad format, long answer (static footer detection)
  r = await run("unknown ad scroll", { sent: "explain how to reverse a string in python", answer, ad: "Try Zorp Cloud today, first month free" });
  assert(!/zorp/i.test(r.res.raw), "unknown static ad dropped while scrolling: " + r.res.raw);
  // 3) short answer, unknown ad, no scroll
  r = await run("short", { sent: "say hi", answer: ["Hi! How can I help?"], ad: "Try Zorp Cloud today, first month free" });
  assert.strictEqual(r.res.raw.trim(), "Hi! How can I help?", "short answer exact: " + JSON.stringify(r.res.raw));
  // 4) the answer quotes the question: the echo must still be the anchor
  r = await run("quote", { sent: "explain how to reverse a string in python", answer: ['You asked "explain how to reverse a string in python".', "", "Use slicing."], ad: "Ad · Acme DB - fast SQL" });
  assert(r.res.raw.startsWith('You asked'), "answer keeps its first line: " + JSON.stringify(r.res.raw));
  console.log("all parser tests passed");
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
