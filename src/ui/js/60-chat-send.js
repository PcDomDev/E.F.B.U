"use strict";
/* E.F.B.U. module 60-chat-send: sending messages and slash commands. Loaded in file-name order; modules share one global scope. */
/* sending: type it like a keyboard, press Enter until Freebuff's input box is empty again */
const boxHasMsg = (t) => { const n = normT(boxText()); return !!n && (n.includes(t.pre) || (!!t.tail && n.includes(t.tail))); };
function beginTurn(text) {
  const id = ++turnSeq, now = performance.now();
  const queued = wasWorking; // (sending is blocked while Freebuff works, but a race can still queue it)
  pending.push({ key: "p" + id, text, at: Date.now(), queued });
  const nm = normT(text).replace(/^[^\p{L}\p{N}]+/u, "");
  turn = { id, sent: text, tr: new EFBU_Parser.Transcript(readRows(), pOpts()), t0: now, lastChange: now, sig: "", res: null, anchored: true, seen: false, working: true, dur: null, note: null, fb: false, queued,
    pre: nm.slice(0, 14), tail: nm.slice(-14) };
  screenTurns.push(turn); renderChat(true); return turn;
}
/* tell Freebuff its terminal is focused (only if it asked for focus reports), so it accepts typed keys */
async function focusIn() { if (term.modes && term.modes.sendFocusMode) await api().write("\x1b[I"); }
/* wait until Freebuff shows its input box (it may still be starting up or waiting for a confirmation) */
async function waitReady(ms) { for (let w = 0; w < ms && fbState !== "idle" && fbState !== "busy"; w += 150) await sleep(150); return fbState === "idle" || fbState === "busy"; }
async function waitFor(cond, ms, step) { step = step || 100; for (let w = 0; w < ms; w += step) { if (cond()) return true; await sleep(step); } return !!cond(); }
async function waitQuiet(ms, max) { for (let w = 0; w < max && performance.now() - screenAt < ms; w += 100) await sleep(100); }
const sent = (t) => t.seen || fbState === "busy";                       // Freebuff took it: echoed, saved, or it is now working
function undelivered(t, v) {                                              // the text goes back into the input so nothing is lost
  t.undelivered = true; t.stuck = boxHasMsg(t); const p = pending[pending.length - 1]; if (p) p.failed = true; snd("err");
  const m = $("#msg"); if (m && !m.value) { m.value = v; autosize(); }
}
async function submitText(v, t) {
  driving = true;
  try {
    if (!(await waitReady(12000))) { diag("Freebuff is not ready: " + fbState); undelivered(t, v); driving = false; renderChat(false); return; }
    const bp = !!(term.modes && term.modes.bracketedPasteMode), paste = bp && (v.length > 150 || v.includes("\n"));
    const typeIt = async () => { await api().typeText(v, paste, false); return waitFor(() => rawFb !== "idle" || boxHasMsg(t), 1500, 100); };   // typed text hides the idle hint
    let got = await typeIt();                                           // long text goes in as ONE paste (like Ctrl+V), short text key by key
    if (!got) { diag("the typed text did not arrive, retrying after a focus-in"); await waitQuiet(400, 1500); if (fbState === "idle" && !boxHasMsg(t)) { await focusIn(); await sleep(300); got = await typeIt(); } else got = true; }
    if (!got) { diag("Freebuff ignores typed keys"); undelivered(t, v); driving = false; renderChat(false); return; }
    diag("typed " + v.length + " chars as " + (paste ? "a paste" : "keys") + ", in box: " + boxHasMsg(t));
    await waitQuiet(500, 5000);                                         // let Freebuff finish digesting it before Enter
    await api().write("\r"); diag("Enter 1");
    for (let i = 0; i < 4 && !sent(t) && !gateNote; i++) {
      await waitFor(() => sent(t) || gateNote, 2200);
      if (sent(t) || gateNote) break;
      if (!boxHasMsg(t) && !paste) break;                               // the box is empty and nothing happened: nothing left to press
      await api().write("\r"); diag("Enter " + (i + 2));
    }
    await waitFor(() => sent(t) || gateNote, 6000, 200);                // did Freebuff react at all?
    diag("result: seen=" + t.seen + " busy=" + (fbState === "busy") + " note=" + gateNote + " text still in box=" + boxHasMsg(t));
    if (!sent(t) && !gateNote) undelivered(t, v);                       // waiting for Freebuff's own confirmation (gateNote) is not a failure
  } catch (e) { undelivered(t, v); diag("error: " + e.message); }
  driving = false; renderChat(false);
}
async function pressEnterAgain() {
  if (!turn || driving) return; driving = true;
  await api().write("\r"); turn.undelivered = false; const p = pending[pending.length - 1]; if (p) p.failed = false; renderChat(false);
  for (let w = 0; w < 6000 && !sent(turn); w += 200) await sleep(200);
  if (!sent(turn)) { turn.undelivered = true; turn.stuck = boxHasMsg(turn); if (p) p.failed = true; }
  driving = false; renderChat(false);
}
const NEW_CMDS = ["/new", "/n", "/clear", "/c", "/reset"];
/* a slash command typed in the chat input: /model opens our list, /new starts a new chat, the rest go to Freebuff */
async function runSlash(text) {
  const parts = text.trim().split(/\s+/), cmd = parts[0].toLowerCase(), args = parts.slice(1).join(" ");
  if (cmd === "/model") { openModels(); return; }
  if (NEW_CMDS.includes(cmd)) { restartSession(); return; }
  driving = true; setView("console"); toast(tr("cmdSent"));   // the result of these commands shows in the console
  try {
    if (!(await waitReady(12000))) { toast(tr("fbLoading")); driving = false; return; }
    if (!(await typeCommand(cmd))) { diag("command not typed: " + cmd); toast(tr("noDelivery")); }
    else {
      await api().typeText(args ? " " + args : " ", false, false, 30); await sleep(300); await api().write("\r");
      for (let i = 0; i < 2; i++) { await sleep(1000); if (!normT(boxText()).includes(normT(cmd))) break; await api().write("\r"); }
    }
  } catch (e) {}
  driving = false;
}
function interruptRun() { if (!canType()) return; api().write("\x1b"); toast(tr("stopping")); snd("click"); }   // Esc interrupts a running answer in Freebuff
