// Parsers and key plans checked against REAL Freebuff screens (tests/fixtures.json, copied from screen dumps).
const assert = require("assert"), fx = require("./fixtures.json"), D = require("../src/ui/drive.js");

// --- model picker (real screen: cards in dashed boxes, some scrolled off)
let m = D.parseModelPicker(fx.picker);
assert(m, "picker found");
assert.deepStrictEqual(m.cards.map((c) => c.name), ["Beam 1.0", "Nemotron 3.5 Lightning", "Glyph Cluster", "Solar Pro 4", "Solar Mini 4"], m.cards.map((c) => c.name));
assert(m.cards.every((c) => !c.selected), "none selected in this view");
m = D.parseModelPicker(fx.pickerSel);
assert.deepStrictEqual(m.cards.map((c) => [c.name, c.selected, c.paid, c.section.slice(0, 7)]),
  [["DeepSeek V4.1 Flash Fast", true, false, "PREMIUM"], ["DeepSeek V4.1 Flash", false, false, "PREMIUM"], ["GPT-6 Luna", false, true, "POWERFU"]]);
assert(/Recommended/.test(m.cards[0].detail), "detail line kept");

// --- footer shows the current model
assert.deepStrictEqual(D.footerModel(fx.chat), { name: "DeepSeek V4.1 Flash Fast", effort: "high" });

// --- input box: placeholder when empty, our text when typed, nothing while the questionnaire is open
assert.strictEqual(D.inputBoxText(fx.chat), "", "the empty-box hint is not typed text");
const typed = fx.chat.slice(); typed[typed.findIndex((r) => /Enter a coding task/.test(r))] = "│  привет.█" + " ".repeat(90) + "│";
assert(/привет\./.test(D.inputBoxText(typed)) && !/привет/.test(D.inputBoxText(fx.chat)), "typed text seen in the box");
assert.strictEqual(D.inputBoxText(fx.ask), "");

// --- questionnaire
const a = D.parseAskBox(fx.ask);
assert.strictEqual(a.qs.length, 3);
assert.deepStrictEqual(a.qs[0].opts.map((o) => o.l), ["Windows (webview2)", "Android", "Обе одинаково важны", "Пока только смотрю код"]);
assert(a.qs[0].expanded && !a.qs[1].expanded && a.qs[0].hasCustom && /go-webview2/.test(a.qs[0].opts[0].d), "expanded q1, custom option, description");
assert.strictEqual(a.qs[1].status, "(click to answer)");

// --- key plans, checked against a model of Freebuff's real key handling (ask-user/index.tsx)
function simulate(qs, tokens) {
  let q = 0, o = 0, exp = 0, submit = false, typing = false, text = "", done = false; const ans = qs.map(() => ({ single: null, multi: new Set(), custom: "" }));
  const open = (qi, oi) => { exp = qi; q = qi; o = oi; submit = false; typing = false; };
  for (const t of tokens) {
    if (done) throw new Error("keys after submit");
    if (typing) { if (t.startsWith("T:")) { ans[q].custom = t.slice(2); continue; } if (t === "E") { typing = false; if (!qs[q].multi) { if (q < qs.length - 1) open(q + 1, 0); else { submit = true; } } continue; } throw new Error("unexpected key while typing " + t); }
    if (submit) { if (t === "E") { done = true; continue; } if (t === "U") { submit = false; q = qs.length - 1; o = qs[q].opts.length; continue; } throw new Error("bad key at submit " + t); }
    const N = qs[q].opts.length;
    if (t === "D") { if (o < N) o++; else if (q < qs.length - 1) open(q + 1, 0); else submit = true; }
    else if (t === "U") { if (o > 0) o--; else if (q > 0) open(q - 1, qs[q - 1].opts.length); }
    else if (t === "E") {
      const custom = o === N;
      if (qs[q].multi) { if (custom) typing = true; else ans[q].multi.has(o) ? ans[q].multi.delete(o) : ans[q].multi.add(o); }
      else if (custom) { ans[q].single = null; typing = true; }
      else { ans[q].single = o; if (q < qs.length - 1) open(q + 1, 0); else { submit = true; } }
    } else throw new Error("unknown token " + t);
  }
  assert(done, "never reached Submit");
  return ans;
}
const qs = [{ opts: [1, 2, 3, 4], multi: false }, { opts: [1, 2, 3], multi: true }, { opts: [1, 2], multi: false }];
let r = simulate(qs, D.askPlan(qs, [{ single: 2 }, { multi: [0, 2] }, { single: 1 }]));
assert.deepStrictEqual([r[0].single, [...r[1].multi], r[2].single], [2, [0, 2], 1]);
r = simulate(qs, D.askPlan(qs, [{ custom: "my text" }, { multi: [1], custom: "also this" }, {}]));
assert.deepStrictEqual([r[0].custom, [...r[1].multi], r[1].custom, r[2].single], ["my text", [1], "also this", null]);
r = simulate(qs, D.askPlan(qs, [{}, {}, {}]));  // everything skipped still ends at Submit
assert.deepStrictEqual([r[0].single, r[1].multi.size, r[2].single], [null, 0, null]);
r = simulate(qs, D.askPlan(qs, [{ single: 0 }, {}, { single: 0 }]));
assert.deepStrictEqual([r[0].single, r[1].multi.size, r[2].single], [0, 0, 0]);
// busy / idle from the input hint (real idle screen; busy = the same screen with the hint Freebuff shows while it works)
const busyScreen = fx.chat.map((r) => r.replace("Enter a coding task or / for commands", "Add to the current task (/ for commands)"));
assert.deepStrictEqual([D.inputState(fx.chat), D.inputState(busyScreen), D.inputState(fx.ask), D.inputState(fx.picker)], ["idle", "busy", "unknown", "unknown"]);
assert.strictEqual(D.inputBoxText(busyScreen), "", "the working hint is not typed text either");
console.log("drive tests passed (real screens + key-plan simulation)");
