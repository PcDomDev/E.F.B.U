// Integration: the real page logic (app.js + parser + drive) against a simulated Freebuff terminal UI.
const assert = require("assert"), fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom"), { Sim } = require("./sim.js");
let h = fs.readFileSync(path.join(__dirname, ".built.html"), "utf8");
const i0 = h.indexOf("<script>"), i1 = h.indexOf("</script>", i0);
const stub = `window.Terminal=class{constructor(o){this.options=o;this.cols=116;this.rows=40;this.modes={sendFocusMode:true,bracketedPasteMode:false,get mouseTrackingMode(){return window.__sim.mouseOn?"any":"none"}};this.buffer={active:{baseY:0,getLine:i=>({translateToString:()=>(window.__sim.rows()[i]||"")})}}}loadAddon(){}open(){}attachCustomKeyEventHandler(){}onData(f){window.__od=f}onResize(){}onWriteParsed(f){window.__wp=f}write(){}reset(){}focus(){}scrollToBottom(){}hasSelection(){}};window.FitAddon={FitAddon:class{fit(){}}};window.ResizeObserver=class{observe(){}};`;
h = h.slice(0, i0) + "<script>" + stub + h.slice(i1);
const j0 = h.indexOf("<script>", h.indexOf(stub) + stub.length), j1 = h.indexOf("</script>", j0);
h = h.slice(0, j0) + "<script>" + h.slice(j1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function boot(sim) {
  const errs = [], vc = new VirtualConsole(); vc.on("jsdomError", (e) => errs.push(e.message));
  const calls = [];
  const dom = new JSDOM(h, { runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
    w.__sim = sim; w.HTMLElement.prototype.scrollTo = function () {}; w.AudioContext = undefined;
    const ping = () => w.__wp && w.__wp();
    const MAP = { "\x1b[A": "U", "\x1b[B": "D", "\r": "E", "\x1b": "ESC", "\t": "TAB" };
    w.pywebview = { api: { probe: async () => ({ found: true, path: "x", npm: true }), save: async () => true, pick: async () => "C:\\p\\proj", copy: async () => true, fullscreen: async () => true,
      start: async () => { calls.push("start"); setTimeout(() => { w.onData(1, "x"); ping(); }, 20); return { ok: true }; }, install: async () => ({ ok: true }), resize: async () => {}, stop: async () => true, openConsole: async () => ({ ok: true }),
      write: async (d) => { calls.push("w:" + JSON.stringify(d)); if (MAP[d]) sim.key(MAP[d]); else if (/^\x1b\[(<|M)/.test(d)) sim.mouse(d); else if (d === "\x1b[I") sim.focused = true; else if (d === "\x1b[O") sim.focused = false; else for (const ch of d) sim.text(ch); ping(); },
      typeText: async (t, p, e, gap) => { calls.push("type:" + t + "@" + (gap || 3)); for (const ch of t) { await sleep(gap || 3); sim.text(ch, Date.now()); } ping(); if (e) { sim.key("E"); ping(); } return true; } } };
    w.__S = { projects: [{ path: "C:\\p\\proj", name: "proj", last: 1 }], lang: "en" };
  } });
  const w = dom.window; await sleep(150);
  w.document.querySelector(".proj .go").click(); await sleep(300);
  return { w, $: (s) => w.document.querySelector(s), $$: (s) => [...w.document.querySelectorAll(s)], errs, calls };
}

(async () => {
  // 1) sending: Freebuff ignores the first Enter, the app must notice the text is still in the box and press again
  let sim = new Sim({ ignoreEnters: 1 }), t = await boot(sim);
  t.$("#msg").value = "hello there friend"; t.$("#send").click();
  await sleep(4200);
  assert(sim.convo.some((l) => /hello there friend/.test(l)), "message was submitted: " + JSON.stringify(sim.convo));
  assert(sim.enters >= 2, "Enter pressed again after the first one was ignored: " + sim.enters);
  assert(!t.$(".msg.err"), "no delivery error");
  assert(!t.$(".think") || t.$(".msg.bot.working"), "no stray thinking dots");
  console.log("send: Enter retried until the input box emptied (" + sim.enters + " Enters)");

  // 1b) the terminal widget loses focus (you click into the chat box): the "focus lost" report must never reach Freebuff, which would then ignore typed keys
  sim = new Sim(); t = await boot(sim);
  t.w.__od("\x1b[O"); await sleep(50);
  assert(sim.focused && !t.calls.some((c) => c === 'w:"\\u001b[O"'), "focus-out report dropped");
  t.$("#msg").value = "after a focus change"; t.$("#send").click(); await sleep(3500);
  assert(sim.convo.some((l) => /after a focus change/.test(l)), "message arrived: " + JSON.stringify(sim.convo));
  // 1c) Freebuff was already told it is unfocused (older state): the app tells it focused again before typing
  sim = new Sim({ unfocused: true }); t = await boot(sim);
  t.$("#msg").value = "was unfocused"; t.$("#send").click(); await sleep(3500);
  assert(sim.convo.some((l) => /was unfocused/.test(l)), "message arrived although Freebuff started unfocused: " + JSON.stringify(sim.convo));
  // 1d) Freebuff ignores typed keys no matter what: no Enter on an empty box, the text goes back into the input, the chat says so
  sim = new Sim({ deaf: true }); t = await boot(sim);
  t.$("#msg").value = "nobody hears me"; t.$("#send").click(); await sleep(7000);
  assert(sim.enters === 0 && t.$(".msg.err") && t.$("#msg").value === "nobody hears me", "undelivered is reported, text restored, no stray Enter: " + sim.enters);
  // 1e) a slash command whose "/" is lost: it is retried, "history" is never typed without its slash
  sim = new Sim({ dropSlash: true }); t = await boot(sim);
  t.$("#msg").value = "/history"; t.$("#msg").dispatchEvent(new t.w.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); await sleep(5000);
  assert(sim.ran === "/history" && !sim.convo.some((l) => /history/.test(l)), "ran /history with its slash: " + sim.ran + " " + JSON.stringify(sim.convo));
  console.log("send: focus reports, deaf Freebuff, lost slash handled");

  // 2) model picker: read the list from Freebuff's screen, pick one, verify through the footer
  sim = new Sim(); t = await boot(sim);
  t.$("#b-model").click();
  for (let i = 0; i < 60 && !t.$$("#mlist .mrow").length; i++) await sleep(200);
  const rows = t.$$("#mlist .mrow");
  assert.strictEqual(rows.length, sim.cards.length, "all cards listed: " + rows.length);
  assert(/DeepSeek V4.1 Flash Fast/.test(rows[0].textContent) && rows[0].classList.contains("cur"), "current model marked");
  assert(rows[3].classList.contains("paid"), "paid plan marked");
  rows[5].click();
  for (let i = 0; i < 40 && sim.model !== "Beam 1.0"; i++) await sleep(200);
  assert.strictEqual(sim.model, "Beam 1.0", "model switched in Freebuff: " + sim.model);
  assert.strictEqual(sim.mode, "chat", "picker closed");
  await sleep(400); assert(/Beam 1.0/.test(t.$("#model-lbl").textContent), "toolbar shows the new model: " + t.$("#model-lbl").textContent);
  assert((sim.enterLog || []).every((x) => !(x.startsWith("/") && !/\s/.test(x))), "Enter was never pressed inside the open slash menu: " + JSON.stringify(sim.enterLog));
  console.log("model picker: listed", rows.length, "models, switched to", sim.model);

  // 2a) the user already opened the list in the console: nothing may be typed or erased, the list is simply read
  sim = new Sim({ startPicker: true }); t = await boot(sim);
  t.$("#b-model").click();
  for (let i = 0; i < 80 && !t.$$("#mlist .mrow").length; i++) await sleep(200);
  assert.strictEqual(t.$$("#mlist .mrow").length, sim.cards.length, "list read from an already open picker: " + t.$$("#mlist .mrow").length);
  assert(!t.calls.some((c) => c.startsWith("type:")) && !t.calls.some((c) => c === 'w:"\x7f"'), "nothing typed or erased while the picker was open: " + t.calls.filter((c) => !c.startsWith("w:\"\\x1b[")).join(" | "));
  console.log("model picker: read an already open list without typing");
  // 2b) Freebuff ignores the first Enters after "/model" (this is what failed on the real machine): must still open
  sim = new Sim({ ignoreEnters: 2 }); t = await boot(sim);
  t.$("#b-model").click();
  for (let i = 0; i < 90 && !t.$$("#mlist .mrow").length; i++) await sleep(200);
  assert.strictEqual(t.$$("#mlist .mrow").length, sim.cards.length, "list read although the first Enters were ignored (" + sim.enters + " Enters)");
  console.log("model picker: opened after", sim.enters, "Enters");
  // 2b') typed too fast the first time: the box has garbage, so it must clear it and retype slower
  sim = new Sim(); sim.minGap = 100; t = await boot(sim);
  t.$("#b-model").click();
  for (let i = 0; i < 100 && !t.$$("#mlist .mrow").length; i++) await sleep(200);
  assert.strictEqual(t.$$("#mlist .mrow").length, sim.cards.length, "retyped slower and opened: " + t.calls.filter((c) => c.startsWith("type:")));
  assert(t.calls.filter((c) => c.startsWith("type:model")).length >= 2, "needed more than one typing attempt");
  console.log("model picker: retyped slower after the menu ate keys");
  assert(!(sim.enterLog || []).some((x) => /mcp/.test(x)), "never pressed Enter on a wrong completion: " + JSON.stringify(sim.enterLog));
  // 2b'') Freebuff's footer line is a button: with mouse tracking on, one click opens the picker, nothing is typed
  sim = new Sim({ mouse: true }); t = await boot(sim);
  t.$("#b-model").click();
  for (let i = 0; i < 60 && !t.$$("#mlist .mrow").length; i++) await sleep(200);
  assert.strictEqual(t.$$("#mlist .mrow").length, sim.cards.length, "list read after the footer click");
  assert.strictEqual(sim.clicks, 1, "opened by exactly one click on the footer: " + sim.clicks);
  assert(!t.calls.some((c) => c.startsWith("type:")), "nothing was typed: " + t.calls.filter((c) => c.startsWith("type:")));
  console.log("model picker: opened by a click on Freebuff's footer");
  // 2c) it never opens: a clear message plus a way to send me the dump, and the typed text is removed again
  sim = new Sim({ ignoreEnters: 99 }); t = await boot(sim);
  t.$("#b-model").click();
  for (let i = 0; i < 200 && t.$("#models-dump").hidden; i++) await sleep(200);
  assert(!t.$("#models-dump").hidden && /Console|Консоль/.test(t.$("#models-sub").textContent), "failure explained, dump button shown: " + t.$("#models-sub").textContent);
  console.log("model picker: failure path shows a message and the dump button");

  // 3) questionnaire: appears in the chat as a form, answers are sent with the right keys
  sim = new Sim(); t = await boot(sim);
  sim.startAsk([{ q: "Which platform?", multi: false, opts: [{ l: "Windows", d: "desktop" }, { l: "Android", d: "" }, { l: "Both", d: "" }] }, { q: "What matters?", multi: true, opts: [{ l: "Speed", d: "" }, { l: "Looks", d: "" }, { l: "Tests", d: "" }] }, { q: "How to act?", multi: false, opts: [{ l: "Ask first", d: "" }, { l: "Decide myself", d: "" }] }]);
  t.w.__wp();
  for (let i = 0; i < 60 && !t.$$(".askc .opt").length; i++) await sleep(200);
  const card = t.$(".askc"); assert(card, "questionnaire shown in chat");
  assert.strictEqual(t.$$(".askc button.opt").length, 8, "options are clickable: " + t.$$(".askc button.opt").length);
  assert(sim.q === 0 && sim.o === 0 && !sim.sub, "focus restored to question 1 after reading");
  const opts = t.$$(".askc button.opt");
  opts[1].click();                    // q1: Android
  opts[3].click(); opts[5].click();   // q2: Speed + Tests
  const inp = t.$$(".askc input")[2]; inp.value = "something else"; inp.dispatchEvent(new t.w.Event("input"));   // q3: custom text
  t.$(".askc .btn.primary").click();
  for (let i = 0; i < 60 && sim.mode === "ask"; i++) await sleep(200);
  assert(sim.submitted, "answers submitted");
  assert.deepStrictEqual([sim.submitted[0].single, [...sim.submitted[1].multi], sim.submitted[2].custom], [1, [0, 2], "something else"], JSON.stringify(sim.submitted, (k, v) => v instanceof Set ? [...v] : v));
  await sleep(400); assert(!t.$(".askc"), "form gone after submit");
  console.log("questionnaire: answered from the chat");
  assert(!t.errs.length, "page errors: " + t.errs); process.exit(0);
})().catch((e) => { console.error("FAIL", e.message); process.exit(1); });
