"use strict";
/* E.F.B.U. module 80-models: model picker: open (click or keys), read, choose. Loaded in file-name order; modules share one global scope. */
/* model picker: drive Freebuff's /model screen and show its list here */
function updateModelChip() {
  const l = $("#model-lbl"); if (!l) return;
  l.textContent = modelInfo ? (modelInfo.name.length > 24 ? modelInfo.name.slice(0, 23) + "…" : modelInfo.name) : tr("model");
  $("#b-model").title = modelInfo ? tr("modelNow", { n: modelInfo.name + (modelInfo.effort ? " • " + modelInfo.effort : "") }) : tr("modelTip");
}
let modelList = null, modelPos = 0;
const pickerSel = () => { const m = EFBU_Drive.parseModelPicker(readRows()), c = m && m.cards.find((x) => x.selected); return c || null; };
const cardId = (c) => c.name + "|" + c.title;
let lastDiag = [];
const diag = (m) => { lastDiag.push(new Date().toISOString().slice(11, 19) + " " + m); if (lastDiag.length > 60) lastDiag.shift(); };
const boxText = () => EFBU_Drive.inputBoxText(readRows());
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/* Type "/cmd" the way a person does: the "/" opens Freebuff's command menu, which eats keys that follow too quickly, so pause after it.
   The menu hides the typed line on the screen, so success cannot be read back here: wait for the screen to settle instead. */
async function typeCommand(cmd, gap) {
  for (let k = 0; k < 3; k++) {
    await api().typeText(cmd[0], false, false, 0);
    if (await waitFor(() => rawFb !== "idle" || /^\//.test(normT(boxText())), 1500, 100)) break;   // the menu hides the idle hint
    diag("the / did not arrive (try " + (k + 1) + ")");
    if (k === 2) return false;                                  // never type "history" without its slash
    await focusIn(); await sleep(300);
  }
  await sleep(450);
  await api().typeText(cmd.slice(1), false, false, gap || 90);
  await waitQuiet(400, 3000); diag("typed " + cmd); return true;
}
/* Freebuff's footer line ("Model · folder · /model to change") is one big button: a mouse click on it opens the model list.
   No typing, no slash menu, no timing games. Needs Freebuff's mouse tracking to be on (it is a full-screen mouse-aware app). */
async function clickFooter() {
  const rows = readRows(), i = rows.findIndex((r) => /\/model to change/.test(r));
  if (i < 0 || !term.modes || !term.modes.mouseTrackingMode || term.modes.mouseTrackingMode === "none") { diag("footer click unavailable (row " + i + ", mouse " + (term.modes && term.modes.mouseTrackingMode) + ")"); return false; }
  const x = rows[i].search(/\S/) + 2, y = i + 1;                       // inside the first word of the line (1-based cell coordinates)
  const send = (b, up) => api().write(mouseSgr ? "\x1b[<" + b + ";" + x + ";" + y + (up ? "m" : "M") : "\x1b[M" + String.fromCharCode(32 + (up ? 3 : b), 32 + x, 32 + y));
  await send(35); await sleep(80); await send(0); await sleep(80); await send(0, true);
  diag("clicked the footer at " + x + "," + y + (mouseSgr ? " (sgr)" : " (legacy)")); return true;
}
/* Open the list: first the click, then the keyboard. Keyboard: the "/" first, a pause, the rest slowly; Tab (or a space) closes the command
   menu and turns the text into "/model " without running whatever else the menu highlights; only when the input box really shows
   "/model" is Enter pressed (again, if Freebuff ignores it). Every step is verified by the screen, never by guessing. */
async function openPicker(isOpen) {
  if (isOpen()) return true;                                  // already open (maybe the user opened it): type nothing
  if (await clickFooter() && await waitFor(isOpen, 2500)) { diag("opened by click"); return true; }
  const typedOk = () => /^\/model\s*[▍█▌▏▎▊▋|]?\s*$/i.test(normT(boxText())), clear = () => press(Array(12).fill("BS"), 20);
  for (let a = 0; a < 3 && !isOpen(); a++) {
    await clear(); await sleep(200);                           // start from an empty input
    if (!(await typeCommand("/model", [90, 160, 260][a]))) { await clear(); continue; }
    await press(["TAB"], 60); await waitQuiet(300, 2000);
    if (!typedOk()) { await api().typeText(" ", false, false, 0); await waitQuiet(300, 2000); }
    if (!typedOk()) { diag("typed line is not /model: " + JSON.stringify(boxText())); continue; }   // typed too fast: wipe it, retype slower
    for (let e = 0; e < 4 && !isOpen(); e++) { await api().write("\r"); diag("Enter " + (e + 1) + " (keyboard attempt " + (a + 1) + ")"); if (await waitFor(isOpen, 1500)) return true; }
  }
  if (!isOpen()) await clear();                                // leave the input clean
  return isOpen();
}
/* one key press, then wait for the screen to settle and read the selected card (retrying a frame that cannot be read, e.g. mid-redraw) */
async function stepPicker(k) {
  await press([k], 110); await waitFor(() => performance.now() - screenAt > 120, 700, 30);
  for (let r = 0; r < 6; r++) { const n = pickerSel(); if (n) return n; await sleep(150); }
  return null;
}
async function readPickerList() {
  await waitQuiet(500, 4000);
  let cur = null; for (let r = 0; r < 8 && !cur; r++) { cur = pickerSel(); if (!cur) await sleep(250); }
  for (let g = 0; g < 40 && cur; g++) {                // walk to the top of the list
    const n = await stepPicker("U"); if (!n) { cur = (await stepPicker("D")) || cur; break; } const same = cardId(n) === cardId(cur); cur = n; if (same) break;
  }
  const list = []; let sec = "";
  for (let g = 0; g < 60 && cur; g++) {                // then step down through every card
    if (list.some((x) => cardId(x) === cardId(cur))) break;
    sec = cur.section || sec; list.push(Object.assign({}, cur, { section: sec }));
    const n = await stepPicker("D"); if (!n) { await press(["U"], 110); await sleep(150); break; } cur = n;   // (falling off the list onto the toggle below is handled above: step back onto the last card)
  }
  return list;
}
async function openModels() {
  if (!canType() || !sess || sess.kind !== "cli" || driving) return;
  if (wasWorking) { toast(tr("modelBusy")); return; }
  if (fbState !== "idle" && !EFBU_Drive.parseModelPicker(readRows())) { toast(tr(gateNote ? "gateNote" : "fbLoading", { a: gateNote || "" })); return; }
  driving = true; const box = $("#models"); $("#mlist").textContent = ""; $("#models-sub").textContent = tr("modelsLoading"); $("#models-dump").hidden = true; box.classList.add("on");
  const isOpen = () => !!EFBU_Drive.parseModelPicker(readRows());
  try {
    if (!(await openPicker(isOpen))) throw new Error("the picker did not open");
    diag("picker open");
    let list = await readPickerList();
    if (list.length < 3) { diag("only " + list.length + " cards, reading again"); await sleep(1200); list = await readPickerList(); }   // the catalog may still be loading
    diag("cards read: " + list.length);
    if (!list.length) throw new Error("no selected card found");
    modelList = list; modelPos = list.length - 1; renderModels();
  } catch (e) {
    diag("failed: " + e.message); $("#models-sub").textContent = tr("modelsFail"); $("#models-dump").hidden = false;
    if (isOpen()) await press(["ESC"], 100);
  }
  driving = false;
}
function renderModels() {
  const host = $("#mlist"); host.textContent = ""; $("#models-sub").textContent = tr("modelsSub");
  let sec = null;
  modelList.forEach((c, i) => {
    if (c.section !== sec) { sec = c.section; if (sec) host.append(mk("div", "msec", sec.replace(/\s+·\s+.*$/, ""))); }
    const row = mk("button", "mrow" + (modelInfo && modelInfo.name === c.name ? " cur" : "") + (c.paid ? " paid" : "")), t = mk("div", "mt");
    t.append(mk("div", "mname", c.title), mk("div", "mdet", c.paid ? tr("paidPlan") : c.detail));
    row.append(t); if (modelInfo && modelInfo.name === c.name) row.append(mk("span", "mcur", "✓"));
    row.onclick = () => { if (!c.paid) chooseModel(i); }; host.append(row);
  });
}
async function chooseModel(i) {
  if (driving || !modelList) return; driving = true; $("#models").classList.remove("on");
  const d = i - modelPos, toks = []; for (let k = 0; k < Math.abs(d); k++) toks.push(d > 0 ? "D" : "U"); toks.push("E");
  await press(toks, 110);
  let ok = false; for (let k = 0; k < 20 && !ok; k++) { await sleep(200); const f = EFBU_Drive.footerModel(readRows()); ok = !!f && f.name === modelList[i].name; }
  toast(ok ? tr("modelChanged", { n: modelList[i].name }) : tr("modelFailed")); modelList = null; driving = false; scheduleSample();
}
async function closeModels() { $("#models").classList.remove("on"); if (modelList && !driving) { driving = true; await press(["ESC"], 100); driving = false; modelList = null; } }
