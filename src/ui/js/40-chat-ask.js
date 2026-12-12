"use strict";
/* E.F.B.U. module 40-chat-ask: Freebuff's questionnaire (ask_user) cards. Loaded in file-name order; modules share one global scope. */
/* the questionnaire: from Freebuff's chat file once answered, from its screen while it is open */
function askAnswered(b, qi, label) {
  const a = (b.ans || []).find((x) => x.i === qi); if (!a) return false;
  return a.sel === label || (a.sels || []).includes(label);
}
function askCard(key, b, live) {
  const c = mk("div", "askc"), st = askUI[key] || (askUI[key] = { ans: b.qs.map(() => ({ single: null, multi: [], custom: "" })), busy: false, err: "" });
  c.append(mk("b", "", tr("askT")));
  const interactive = live && !b.reading && !st.busy;
  if (live && b.reading) { c.append(mk("div", "q", tr("askReading"))); c.append(mk("div", "dots", "")); c.lastChild.innerHTML = "<i></i><i></i><i></i>"; return c; }
  b.qs.forEach((q, qi) => {
    c.append(mk("div", "q", q.q));
    const box = mk("div", "opts"), a = st.ans[qi] || (st.ans[qi] = { single: null, multi: [], custom: "" });
    const refresh = () => [...box.children].forEach((el, oi) => el.classList.toggle("on", q.multi ? a.multi.includes(oi) : a.single === oi));
    q.opts.forEach((o, oi) => {
      const label = typeof o === "string" ? o : o.l, desc = typeof o === "string" ? "" : o.d;
      const el = mk(interactive ? "button" : "span", "opt" + (!live && askAnswered(b, qi, label) ? " on" : "")); el.textContent = label; if (desc) el.title = desc;
      if (interactive) el.onclick = () => {
        if (q.multi) { a.multi = a.multi.includes(oi) ? a.multi.filter((x) => x !== oi) : [...a.multi, oi]; } else { a.single = a.single === oi ? null : oi; a.custom = ""; if (inp) inp.value = ""; }
        refresh();
      };
      box.append(el);
    });
    c.append(box);
    var inp = null;
    if (interactive) { inp = mk("input", "input sm"); inp.placeholder = tr("customAns"); inp.value = a.custom; inp.oninput = () => { a.custom = inp.value; if (!q.multi && inp.value) { a.single = null; refresh(); } }; c.append(inp); refresh(); }
    else if (!live) { const x = (b.ans || []).find((y) => y.i === qi); if (x && x.other) box.append(mk("span", "opt on", x.other)); }
  });
  if (st.err) c.append(mk("div", "note2", st.err));
  if (interactive) {
    const row = mk("div", "row2"), go = mk("button", "btn primary sm", tr("askSubmit")), skip = mk("button", "btn ghost sm", tr("askSkip"));
    go.onclick = () => submitAsk(key, b); skip.onclick = () => skipAsk(key); row.append(go, skip); c.append(row);
  } else if (live && st.busy) c.append(mk("div", "q", tr("askSending")));
  else if (!b.done) { const g = mk("button", "btn ghost sm", tr("askGo")); g.onclick = () => setView("console"); c.append(g); }
  return c;
}
async function submitAsk(key, b) {
  const st = askUI[key]; if (!st || driving) return;
  st.busy = true; st.err = ""; driving = true; renderChat(false);
  try {
    const plan = EFBU_Drive.askPlan(b.qs.map((q) => ({ opts: q.opts, multi: q.multi })), st.ans);
    await press(plan, 100);
    for (let i = 0; i < 30; i++) { await sleep(200); if (!EFBU_Drive.parseAskBox(readRows())) { askLive = null; break; } }
    if (askLive) st.err = tr("askFail");
  } catch (e) { st.err = tr("askFail"); }
  driving = false; st.busy = false; renderChat(true);
}
async function skipAsk(key) { if (driving) return; driving = true; await press(["ESC"], 100); await sleep(500); driving = false; scheduleSample(); }
/* open questionnaire on the screen: read every question's options by stepping through them, then come back */
async function readAsk(sig, first) {
  if (askReading || driving) return;
  askReading = true; driving = true;
  askLive = { sig, reading: true, qs: first.qs.map((q) => ({ q: q.text, opts: [], multi: false })) }; renderChat(true);
  try {
    await press(Array(24).fill("U"), 35); // back to question 1, option 1
    const qs = [];
    for (let qi = 0; qi < first.qs.length; qi++) {
      let b = null;
      for (let t = 0; t < 20; t++) { await sleep(110); b = EFBU_Drive.parseAskBox(readRows()); if (b && b.qs[qi] && b.qs[qi].expanded) break; }
      if (!b || !b.qs[qi]) throw new Error("ask");
      const q = b.qs[qi]; qs.push({ q: q.text, opts: q.opts.map((o) => ({ l: o.l, d: o.d })), multi: q.multi });
      await press(Array(q.opts.length + 1).fill("D"), 70);
    }
    await press(Array(qs.reduce((n, q) => n + q.opts.length + 1, 0) + 3).fill("U"), 35);
    askLive = { sig, qs };
  } catch (e) { askLive = null; }
  driving = false; askReading = false; renderChat(true);
}

function followupsEl(fu) {
  const w = mk("div", "fups");
  fu.items.forEach((x) => {
    const b = mk("button", "fup"); b.innerHTML = '<span class="fa">→</span><span class="fl"></span>'; b.querySelector(".fl").textContent = x.l; b.title = x.p;
    b.onclick = () => { if (wasWorking) { toast(tr("stopFirst")); return; } msg.value = x.p; autosize(); sendMsg(); };   // sendMsg waits its turn if the app is still busy
    w.append(b);
  });
  return w;
}
