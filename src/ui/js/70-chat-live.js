"use strict";
/* E.F.B.U. module 70-chat-live: screen sampling, chat-file updates, timers. Loaded in file-name order; modules share one global scope. */
function scheduleSample() { if (sampleT) return; sampleT = setTimeout(() => { sampleT = 0; doSample(); }, 140); }
function doSample() {
  const rows = readRows(), s = rows.join("\n").replace(/[▍█▌▏▎▊▋▄▀]/g, "");
  if (s !== screenSig) { screenSig = s; screenAt = performance.now(); }
  const st = EFBU_Drive.inputState(rows); rawFb = st;
  if (st === fbState) unkSince = 0;
  else if (fbState === "idle" && st === "unknown") {   // redraws, a blinking cursor, a menu for a moment: leaving "idle" has to persist before it counts
    if (!unkSince) unkSince = performance.now();
    if (performance.now() - unkSince >= 1200) { fbState = st; unkSince = 0; renderChat(false); } else setTimeout(scheduleSample, 1250 - (performance.now() - unkSince));
  } else { fbState = st; unkSince = 0; renderChat(false); }
  const po = !!EFBU_Drive.parseModelPicker(rows); if (po !== pickerOn) { pickerOn = po; gate = "?"; updateGate(); }   // a picker opened by hand in the console: the model button may read it
  const ga = st === "idle" || st === "busy" ? null : EFBU_Drive.gateAction(rows); if (ga !== gateNote) { gateNote = ga; renderChat(false); }
  const f = EFBU_Drive.footerModel(rows);
  if (f && (!modelInfo || modelInfo.name !== f.name || modelInfo.effort !== f.effort)) { modelInfo = f; updateModelChip(); }
  const box = EFBU_Drive.parseAskBox(rows);
  if (box) { if (view === "chat" && !driving && !askReading && canType()) { const sig = box.qs.map((q) => q.n + q.text).join("|"); if (!askLive || askLive.sig !== sig) readAsk(sig, box); } }
  else if (askLive && !askReading) { askLive = null; renderChat(false); }
  if (!turn) return;
  if (!turn.seen && turn.pre && EFBU_Parser.splitScreen(rows).content.some((r) => normT(r).includes(turn.pre))) turn.seen = true;
  if (fileMsgs) return; // exact data is available: no scraping
  try { turn.tr.push(rows); } catch (e) { return; }
  const res = EFBU_Parser.parseTurn(turn.tr, turn.sent, pOpts());
  if (res.raw !== turn.sig) { turn.sig = res.raw; turn.res = res; turn.anchored = res.anchored; turn.lastChange = performance.now(); if (turn.fb) renderChat(false); }
}
function finishScreenTurn(t) {
  t.working = false; t.fb = true; t.dur = Math.max(1, Math.round((t.lastChange - t.t0) / 1000));
  if (!t.sig) { t.dur = null; t.note = "noAnswer"; } else if (!t.anchored) t.note = "noAnchor";
  renderChat(false);
}
window.onChat = (g, list) => {
  if (!sess || g !== sess.token || !Array.isArray(list)) return;
  fileMsgs = list; fileAt = performance.now();
  if (turn && !turn.seen && list.some((m) => m.v === "user" && normT(m.text) === normT(turn.sent))) turn.seen = true;
  renderChat(false);
};
setInterval(() => {
  const now = performance.now();
  if (wantSend && !driving && gate !== "loading" && !wasWorking) { wantSend = false; if (msg.value.trim()) sendMsg(); }
  updateGate();
  // "working" is derived from activity (screen, chat file): re-evaluate it while nothing arrives, or a finished answer keeps its clock running
  if (wasWorking && fbState !== "busy" && ++quietTick % 3 === 0) renderChat(false);
  if (turn && !turn.seen && !turn.undelivered && !turn.queued && !driving && canType() && now - turn.t0 > 25000) { turn.undelivered = true; snd("err"); renderChat(false); }
  if (!fileMsgs) screenTurns.forEach((t) => {
    if (!t.working || t.undelivered) return;
    if (!t.fb && now - t.t0 > 45000) { t.fb = true; renderChat(false); }   // the chat file never showed up: fall back to the screen
    const silent = !t.sig && now - t.t0 < 150000, recent = now - t.lastChange < 2600; if (!(silent || recent) && t.fb) finishScreenTurn(t);
  });
  tickWorking();
}, 300);
chatEl().addEventListener("scroll", () => $("#tobottom").classList.toggle("on", !nearBottom() && view === "chat"));
$("#tobottom").onclick = () => scrollDown(true);
