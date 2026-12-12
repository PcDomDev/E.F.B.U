// Smoke test of the page logic in jsdom with a mocked terminal and Python bridge.
// Run via: npm test   (needs: npm install)
const assert = require("assert");
const { JSDOM, VirtualConsole } = require("jsdom"), fs = require("fs");
let h = fs.readFileSync(process.env.HTML || require("path").join(__dirname, ".built.html"), "utf8");
const i0 = h.indexOf("<script>"), i1 = h.indexOf("</script>", i0);
const stub = `window.__scr=Array(24).fill("");window.Terminal=class{constructor(o){this.options=o;this.cols=80;this.rows=24;this.buffer={active:{baseY:0,getLine:i=>({translateToString:()=>window.__scr[i]||""})}}}loadAddon(){}open(){}attachCustomKeyEventHandler(){}onData(){}onResize(){}onWriteParsed(f){window.__wp=f}write(s){window.__wp&&window.__wp()}reset(){}focus(){}scrollToBottom(){}hasSelection(){return false}};window.FitAddon={FitAddon:class{fit(){}}};window.ResizeObserver=class{observe(){}};`;
h = h.slice(0, i0) + "<script>" + stub + h.slice(i1);   // replace the xterm bundle (first script) with the stub
const j0 = h.indexOf("<script>", h.indexOf(stub) + stub.length), j1 = h.indexOf("</script>", j0);
h = h.slice(0, j0) + "<script>window.FitAddon=window.FitAddon;" + h.slice(j1);  // drop addon-fit bundle
const errs = [], vc = new VirtualConsole(); vc.on("jsdomError", e => errs.push(e.message));
const calls = [];
const dom = new JSDOM(h, { runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
  w.pywebview = { api: { probe: async () => ({ found: true, path: "C:\\npm\\freebuff.cmd", npm: true }), save: async () => true, pick: async () => "D:\\P\\shiny",
    start: async (...a) => { calls.push("start " + a.slice(0, 3).join("|")); return { ok: true }; }, install: async () => ({ ok: true }), copy: async t => { calls.push("copy " + t.slice(0, 20)); return true; },
    write: async d => { calls.push("write " + JSON.stringify(d)); if (d === "\r" && w.__typed) { w.__typed = ""; w.__scr[21] = "│  Enter a coding task or / for commands".padEnd(79) + "│"; w.__wp && w.__wp(); } },
    typeText: async (t, p, e) => { calls.push("type " + t.slice(0, 12)); w.__typed = (w.__typed || "") + t; w.__scr[21] = ("│  " + w.__typed.slice(-60)).padEnd(79) + "│"; w.__wp && w.__wp(); return true; }, fullscreen: async () => { calls.push("fullscreen"); return true; }, openUrl: async (u) => { calls.push("url:" + u); return true; }, zoomOk: async () => true, setZoom: async (z) => { calls.push("zoom:" + z); return true; }, resize: async () => {}, stop: async () => true, openConsole: async () => ({ ok: true }) } };
  w.HTMLElement.prototype.scrollTo = function () {}; w.AudioContext = undefined; } });
const w = dom.window, $ = s => w.document.querySelector(s), $$all = s => [...w.document.querySelectorAll(s)], sleep = ms => new Promise(r => setTimeout(r, ms));
const screen = (lines) => { const r = Array(24).fill(""); lines.forEach((l, i) => r[i] = l); r[20] = "╭" + "─".repeat(78) + "╮"; r[21] = "│  Enter a coding task or / for commands".padEnd(79) + "│"; r[22] = "╰" + "─".repeat(78) + "╯"; w.__scr = r; w.__wp(); };
(async () => {
  await sleep(100);
  console.log("brand:", $(".brand").textContent, "| h1:", $("h1").textContent, "| credit:", $(".credit").textContent.trim(), "| theme:", w.document.documentElement.dataset.theme);
  $(".proj .go").click(); await sleep(50);
  console.log("session view:", w.document.body.classList.contains("insess"), "| chat on:", $("#chat").classList.contains("on"), "| empty hint:", !!$(".chatempty"));
  // Freebuff has not loaded yet (no input box on the screen): the composer and the model button are locked, nothing can be sent
  w.__scr = Array(24).fill(""); w.__scr[0] = "Welcome to Freebuff"; w.onData(1, "x"); await sleep(400);
  assert($("#msg").disabled && $("#send").disabled && $("#b-model").disabled, "composer and model button locked until Freebuff shows its input box");
  assert(/load|загруж/i.test($("#msg").placeholder), "placeholder explains why: " + $("#msg").placeholder);
  $("#msg").disabled = false; $("#msg").value = "too early"; $("#send").click(); await sleep(60);
  assert(!calls.some((c) => c.startsWith("type ")) && !$$all(".msg.user").length, "nothing is typed or shown while Freebuff has not loaded");
  $("#msg").value = "";
  screen(["Welcome to Freebuff", "", "Ad · Acme Cloud - fast hosting"]);
  w.onData(1, "x"); await sleep(400);
  assert(!$("#msg").disabled && !$("#send").disabled && !$("#b-model").disabled, "everything unlocks once the input box appears");
  $("#msg").value = "how do I reverse a string?"; $("#send").click(); await sleep(80);
  assert(w.document.querySelectorAll(".msg").length === 2, "bubble + thinking placeholder: " + w.document.querySelectorAll(".msg").length);
  assert($(".msg.bot.working .think"), "thinking row shown while waiting for the answer");
  assert(!$("#chatcol").textContent.includes("Acme"), "screen junk is not shown while waiting for the chat file");
  w.onChat(1, [{ id: "user-1796302583606", v: "user", text: "how do I reverse a string?", ts: "13:56" }, { id: "ai-1796302585663-x", v: "ai", done: true, time: "2s", blocks: [{ k: "text", text: "ok" }] }]);  // Freebuff saved it
  await sleep(5500);
  // exact mode: Freebuff's own chat file arrives (thoughts, steps, answer, time)
  w.onChat(1, [{ id: "u1", v: "user", text: "how do I reverse a string?", ts: new Date().toISOString() },
    { id: "a1", v: "ai", done: true, time: "12s", blocks: [{ k: "think", text: "Slicing is the idiomatic way." }, { k: "tool", sum: "Read main.py" }, { k: "text", text: "Use **slicing**:\n\n```python\ns[::-1]\n```\n\n- fast\n- short\n\nSee [Python docs](https://docs.python.org/3/) or https://example.com/x." }] }]);
  await sleep(40);
  assert(w.document.querySelectorAll(".msg").length === 2, "file messages replace the screen guess: " + w.document.querySelectorAll(".msg").length);
  assert($$all(".pgw").length === 1 && !$(".pgh").classList.contains("open"), "ONE work group, closed when done");
  assert(/Ran 2 steps|Выполнено шагов: 2/.test($(".pgh").textContent), "header counts every row (a thought and a step): " + $(".pgh").textContent);
  $(".pgh").click(); assert($(".pgh").classList.contains("open") && $(".pgb").classList.contains("open"), "opens on click");
  assert($$all(".pg .pr").length === 2, "a row per thought and step: " + $$all(".pg .pr").length); $(".pgh").click(); assert(!$(".pgb").classList.contains("open"), "and closes again");
  assert($$all("a.lnk").length === 2, "links rendered: " + $$all("a.lnk").length); $("a.lnk").click(); await sleep(30);
  assert(calls.includes("url:https://docs.python.org/3/"), "link opens through Python");
  assert($(".msg.user .ucp"), "copy button on the user's message"); $(".msg.user .ucp").click(); await sleep(30);
  assert(!$("#b-stop"), "no header Stop button");
  assert(!$(".composer").classList.contains("showkeys"), "Esc / Ctrl+C hidden by default"); $("#t-keys").click(); assert($(".composer").classList.contains("showkeys"), "and switchable on in settings");
  w.dispatchEvent(new w.WheelEvent("wheel", { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true })); await sleep(20);
  assert(calls.some((c) => c.startsWith("zoom:1.1")), "Ctrl + wheel zooms the interface: " + calls.filter((c) => c.startsWith("zoom")));
  assert(!$(".think"), "no thinking dots once the answer is complete");
  assert($(".md b") && $(".code pre").textContent === "s[::-1]" && $$all(".md .li").length === 2, "markdown: bold, code, list");
  assert(/12/.test($(".mfoot").textContent), "Freebuff's own time shown: " + $(".mfoot").textContent);
  assert(!/invite|acme/i.test($("#chatcol").textContent), "no chrome in the chat");
  // like a Claude chat: runs of thoughts/steps are separate groups, and text stays where it was written (nothing moves or gets replaced)
  w.onChat(1, [{ id: "u1", v: "user", text: "how do I reverse a string?", ts: new Date().toISOString() },
    { id: "a1", v: "ai", done: true, time: "9s", blocks: [{ k: "think", text: "plan" }, { k: "text", text: "NARRATION between steps" }, { k: "tool", sum: "Read x" }, { k: "text", text: "FINAL ANSWER text" }, { k: "tool", sum: "suggest followups" }] }]);
  await sleep(40);
  const order = [...$(".msg.bot .content").children].map((e) => e.className.split(" ")[0]).join(",");
  assert(order === "pgw,md,pgw,md,pgw", "groups and text alternate in the order they were written: " + order);
  const mds = $$all(".msg.bot .content > .md").map((e) => e.textContent);
  assert(/NARRATION/.test(mds[0]) && /FINAL ANSWER/.test(mds[1]) && !/NARRATION|FINAL/.test($$all(".pg")[0].textContent), "text stays outside the groups, in place: " + mds.join(" | "));
  // inline formatting: bold-italic, strike-through, formatting inside bold, task lists with checkboxes; "N steps" counts every row
  w.onChat(1, [{ id: "u1", v: "user", text: "fmt", ts: new Date().toISOString() },
    { id: "a1", v: "ai", done: true, blocks: [{ k: "think", text: "why" }, { k: "tool", sum: "Run x" }, { k: "text", text: "***bold italic*** ~~gone~~ **bold `code`** *it*\n\n- [x] done\n- [ ] todo\n- plain" }] }]);
  await sleep(40);
  const md = $(".msg.bot .md");
  assert(md.querySelector("b > i") && md.querySelector("del") && md.querySelector("b > code.in") && md.querySelector("i"), "bold-italic, strike, code inside bold: " + md.innerHTML);
  assert(md.querySelectorAll(".li.task").length === 2 && md.querySelectorAll(".chk.on").length === 1 && md.querySelectorAll(".chk").length === 2 && !/\[x\]|\[ \]/.test(md.textContent), "task list shows checkboxes: " + md.textContent);
  assert(/2/.test($(".pgh .pgl").textContent), "a group with a thought and a step says 2 steps: " + $(".pgh .pgl").textContent);
  $("#font-up").click(); assert($("#in-font").value === "16", "own stepper changes the font size: " + $("#in-font").value);
  // Freebuff's input hint is the source of truth for "working": Stop replaces Send, sending and the model button are blocked
  const setHint = (h) => { w.__scr[21] = ("│  " + h).padEnd(79) + "│"; w.__wp(); };
  const now = new Date().toISOString();
  await sleep(1800); // the earlier message's typing + Enter check has to be finished
  setHint("Add to the current task (/ for commands)");
  w.onChat(1, [{ id: "u1", v: "user", text: "how do I reverse a string?", ts: now }, { id: "a1", v: "ai", done: null, blocks: [{ k: "think", text: "working on it" }] }]);
  await sleep(350);
  assert($$all(".msg.bot.working").length === 1, "the busy answer shows its working row");
  const t0a = $(".msg.bot.working").dataset.t0; await sleep(40);
  w.onChat(1, [{ id: "u1", v: "user", text: "how do I reverse a string?", ts: "13:56" }, { id: "a1", v: "ai", done: null, blocks: [{ k: "think", text: "working on it" }, { k: "tool", sum: "Read x" }] }]);
  await sleep(40);
  assert($(".msg.bot.working").dataset.t0 === t0a, "working timer does not restart when the answer re-renders: " + t0a + " vs " + $(".msg.bot.working").dataset.t0);
  assert($("#send").classList.contains("stop") && $("#b-model").disabled, "Send became Stop, the model button is disabled");
  $("#msg").value = "second one"; $("#send").click(); await sleep(60);
  assert(calls.includes('write "\\u001b"'), "Stop sends Esc to Freebuff: " + calls.filter((c) => c.startsWith("write")).join(" "));
  $("#msg").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); await sleep(60);
  assert($("#msg").value === "second one" && !$(".bubble.queued") && !$$all(".bubble").some((e) => /second one/.test(e.textContent)), "Enter does not send while Freebuff works");
  // the file says "incomplete" but the screen shows an idle input (limits reached, stopped...): no endless spinner
  setHint("Enter a coding task or / for commands"); await sleep(350);
  assert($$all(".msg.bot.working").length === 0 && !$("#send").classList.contains("stop") && !$("#b-model").disabled, "idle screen ends the working state");
  // the clock must stop with the answer: no hint on the screen, nothing moving, chat file silent and never flagged "complete"
  setHint(""); w.onChat(1, [{ id: "u1", v: "user", text: "how do I reverse a string?", ts: now }, { id: "a1", v: "ai", done: null, blocks: [{ k: "text", text: "Done." }] }]);
  await sleep(1700); assert($$all(".msg.bot.working").length === 1, "still counted as working right after activity");
  await sleep(8200); assert($$all(".msg.bot.working").length === 0 && !$(".think"), "a finished, silent answer stops its clock by itself");
  setHint("Enter a coding task or / for commands"); await sleep(300);
  // a blinking cursor / short redraws (the screen alternates every 250 ms) must not make the composer or the clock flicker
  for (let k = 0; k < 14; k++) {
    setHint(k % 2 ? "Enter a coding task or / for commands" : ""); await sleep(250);
    assert(!$("#msg").disabled && !$("#b-model").disabled && !$$all(".msg.bot.working").length, "no flicker while the screen alternates (step " + k + ")");
  }
  setHint("▍nter a coding task or / for commands"); await sleep(300);
  assert(!$("#msg").disabled, "a cursor glyph over the first letter of the hint still reads as idle");
  setHint("Enter a coding task or / for commands"); await sleep(300);
  // follow-up suggestions become buttons under the last answer
  w.onChat(1, [{ id: "u1", v: "user", text: "how do I reverse a string?", ts: now }, { id: "a1", v: "ai", done: true, time: "4s", blocks: [{ k: "text", text: "Done." }, { k: "followups", items: [{ l: "Run tests", p: "Run npm test and report" }, { l: "Check demo", p: "Build the demo" }] }] }]);
  await sleep(40);
  assert($$all(".fup").length === 2 && !/suggest/i.test($("#chatcol").textContent), "two follow-up buttons, no 'suggest followups' step");
  // slash palette in the input
  $("#msg").value = "/he"; $("#msg").dispatchEvent(new w.Event("input")); await sleep(20);
  assert(!$("#slashpop").hidden && $$all("#slashpop .sl").length === 1 && /\/help/.test($("#slashpop").textContent), "palette filters by what is typed");
  $("#msg").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })); await sleep(20);
  assert($("#msg").value === "/help " && $("#slashpop").hidden, "Tab picks the command: " + JSON.stringify($("#msg").value));
  $("#msg").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); await sleep(1500);
  assert(calls.includes("type /") && calls.includes("type help") && $("#termcard").classList.contains("on"), "a slash command is typed (\"/\" first, then the rest) and the console opens: " + calls.filter((c) => c.startsWith("type")).join(" | "));
  $$all(".fup")[0].click(); await sleep(60);
  console.log("busy / stop / follow-ups / slash checks passed");
  $("#seg-view [data-v=console]").click(); await sleep(20);
  console.log("console on:", $("#termcard").classList.contains("on"));
  $("#b-ext").click(); await sleep(20); $("#b-model").click(); await sleep(20); $("#b-dump").click(); await sleep(20);
  $("#seg-view [data-v=chat]").click();
  $("#b-new").click(); await sleep(80);
  console.log("after new chat msgs:", w.document.querySelectorAll(".msg").length);
  // F11 asks Python for fullscreen
  w.document.dispatchEvent(new w.KeyboardEvent("keydown", { key: "F11", bubbles: true, cancelable: true })); await sleep(20);
  assert(calls.includes("fullscreen"), "F11 -> fullscreen");
  // mouse back/forward buttons: overlays close first, then screens move
  const mb = (type, button) => w.dispatchEvent(new w.MouseEvent(type, { button, bubbles: true, cancelable: true }));
  assert(w.document.body.classList.contains("insess"), "in session before back");
  $("#gear").click(); mb("mouseup", 3); await sleep(20);
  assert(!$("#sheet").classList.contains("on") && w.document.body.classList.contains("insess"), "back closes settings, not the page");
  mb("mouseup", 3); await sleep(20); assert(!w.document.body.classList.contains("insess"), "back leaves the session screen");
  mb("mouseup", 4); await sleep(20); assert(w.document.body.classList.contains("insess"), "forward returns to the session");
  // dropping a folder while another session runs asks first; dropping with no session opens it
  w.onDropPaths(["D:\\Dropped\\proj"]); await sleep(40); assert($("#modal").classList.contains("on"), "swap modal on drop");
  $("#m-btns .btn.primary").click(); await sleep(120);
  assert(calls.some((c) => c.startsWith("start") && c.includes("Dropped")), "dropped folder started");
  console.log("nav + drop checks passed");
  w.document.querySelector('#seg-theme [data-v="light"]').click(); w.document.querySelector('#seg-lang [data-v="en"]').click();
  console.log("lang en h1:", $("h1").textContent, "| chat tab:", $("#seg-view [data-v=chat]").textContent);
  console.log("calls:", calls.filter(c => !c.startsWith("write")).join(" ; "));
  console.log("errors:", errs.length ? errs : "none");
  process.exit(errs.length ? 1 : 0);
})();
