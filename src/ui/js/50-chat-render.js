"use strict";
/* E.F.B.U. module 50-chat-render: composer gate, building and rendering chat items. Loaded in file-name order; modules share one global scope. */
/* the composer and the model button stay locked until Freebuff has really loaded (its input box is on the screen) */
function updateGate() {
  const cli = !!sess && sess.kind === "cli" && sess.state !== "ended";
  const g = !cli ? "off" : (fbState === "idle" || fbState === "busy" || askLive || driving || modelList) ? "ready" : "loading";
  const slow = g === "loading" && performance.now() - sessAt > 20000;
  if (g === gate && slow === gateSlow && gate !== "?") return;
  gate = g; gateSlow = slow;
  const lock = g === "loading", m = $("#msg");
  $("#composer").classList.toggle("loading", lock);
  m.disabled = lock || !canType(); $("#send").disabled = lock;
  m.placeholder = lock ? tr(gateNote ? "gateNote" : slow ? "fbLoadingSlow" : "fbLoading", { a: gateNote || "" }) : tr("composerPh");
  setComposerMode(wasWorking);
  if (g === "ready" && view === "chat" && document.activeElement !== m && !document.activeElement.closest?.("#settings,.modal")) focusInput();
}
function setComposerMode(busy) {
  const b = $("#send"); b.classList.toggle("stop", busy); b.title = tr(busy ? "stopTip" : "send");
  const m = $("#b-model"); m.disabled = busy || (gate === "loading" && !pickerOn); m.title = gate === "loading" && !pickerOn ? tr("fbLoading") : busy ? tr("modelBusy") : (modelInfo ? tr("modelNow", { n: modelInfo.name + (modelInfo.effort ? " • " + modelInfo.effort : "") }) : tr("modelTip"));
}
function buildItem(it) {
  if (it.role === "user") {
    const el = mk("div", "msg user"), cp = mk("button", "ib ucp"), colEl = mk("div", "ucol"); cp.innerHTML = ic("copy", "s"); cp.title = tr("copy");
    cp.onclick = async () => { if (await copyText(it.text)) toast(tr("copied")); };
    colEl.append(mk("div", "bubble" + (it.failed ? " failed" : "") + (it.queued ? " queued" : ""), it.text));
    if (it.queued) colEl.append(mk("div", "qbadge", tr("queued")));
    el.append(cp, colEl); return el;
  }
  if (it.role === "err") {
    const el = mk("div", "msg err"), box = mk("div", "note2", it.text);
    if (it.action === "gate") { const b = mk("button", "btn ghost sm", tr("pressEnter")); b.style.marginTop = "8px"; b.onclick = () => api().write("\r"); box.append(mk("br"), b); }
    if (it.action === "enter") { const b = mk("button", "btn ghost sm", tr("pressEnter")); b.style.marginTop = "8px"; b.onclick = pressEnterAgain; box.append(mk("br"), b); }
    el.append(box); return el;
  }
  const el = mk("div", "msg bot" + (it.working ? " working" : ""));
  el.innerHTML = `<div class="mark">F</div><div class="mbody"><div class="who">Freebuff</div><div class="content"></div>${it.working ? '<div class="think"><span class="dots"><i></i><i></i><i></i></span><span class="tt"></span></div>' : ""}<div class="mfoot"></div></div>`;
  const host = el.querySelector(".content");
  if (it.role === "ask") { host.append(askCard("live:" + it.ask.sig, it.ask, true)); return el; }
  const B = it.blocks || [], isP = (b) => b.k === "think" || b.k === "tool" || b.k === "agent";
  // in the order Freebuff produced them, like a Claude chat: a run of thoughts/steps is one collapsible group,
  // and text stays visible where it was written (it never moves into a group or gets replaced when steps follow)
  let gi = 0;
  for (let i = 0; i < B.length;) {
    const b = B[i];
    if (isP(b)) { let j = i; while (j < B.length && isP(B[j])) j++; host.append(processGroup(it, B.slice(i, j), gi++, j >= B.length)); i = j; continue; }
    if (b.k === "text") { const d = mk("div", "md"); renderMd(d, b.text); host.append(d); }
    else if (b.k === "ask") host.append(askCard(it.key + ":a" + i, b, false));
    i++;
  }
  const fupBlock = [...B].reverse().find((b) => b.k === "followups");
  if (fupBlock && it.lastBot && !it.working) host.append(followupsEl(fupBlock));
  const last = B[B.length - 1];
  const phase = !B.length ? "work" : last.k === "text" ? "write" : last.k === "think" ? "think" : "work";
  const foot = el.querySelector(".mfoot");
  if (!it.working) {
    if (it.time) foot.append(mk("span", "", tr("worked", { s: fmtTime(it.time) })));
    const plain = blocksPlain(B);
    if (plain) { const cp = mk("button", "ib"); cp.innerHTML = ic("copy", "s"); cp.title = tr("copy"); cp.onclick = async () => { if (await copyText(plain)) toast(tr("copied")); }; foot.append(cp); }
    if (it.note) foot.after(mk("div", "note2", tr(it.note)));
    if (!foot.childNodes.length) foot.remove();
  } else { el.dataset.t0 = it.t0 || Date.now(); el.dataset.phase = phase; foot.remove(); }
  return el;
}
const itemSig = (it) => JSON.stringify([it.role, it.text, it.action, it.blocks, it.ask, !!it.working, !!it.lastBot, it.time, it.note, !!it.failed, !!it.queued, lang, askUI[it.key] && askUI[it.key].err, !!(askUI["live:" + (it.ask && it.ask.sig)] || {}).busy]);

function renderChat(forceBottom) {
  const c = col(); if (!c) return;
  const stick = nearBottom() || forceBottom, items = chatModel(), keep = new Set();
  const working = items.some((it) => it.working);
  if (wasWorking && !working && items.length) snd("ready");
  wasWorking = working; setComposerMode(working); updateGate();
  c.querySelector(".chatempty")?.remove();
  items.forEach((it) => {
    keep.add(it.key);
    const sig = itemSig(it); let rec = chatDOM.get(it.key);
    if (!rec || rec.sig !== sig) {
      const el = buildItem(it);
      if (rec) { el.classList.add("nofx"); rec.el.replaceWith(el); }
      chatDOM.set(it.key, rec = { el, sig });
    }
  });
  const order = items.map((it) => chatDOM.get(it.key).el), cur = [...c.children].filter((e) => e.classList.contains("msg"));
  if (order.length !== cur.length || order.some((e, i) => e !== cur[i])) order.forEach((e) => c.appendChild(e));
  for (const [k, rec] of chatDOM) if (!keep.has(k)) { rec.el.remove(); chatDOM.delete(k); }
  c.classList.toggle("isempty", !items.length);
  if (!items.length && sess && sess.kind === "cli") {
    const e = mk("div", "chatempty"); e.innerHTML = `<div class="mark">F</div><b></b><span class="s1"></span><br><small class="s2"></small>`;
    e.querySelector("b").textContent = tr("emptyT"); e.querySelector(".s1").textContent = tr("emptyS", { n: sess.name }); e.querySelector(".s2").textContent = tr("emptyHint"); c.appendChild(e);
  }
  tickWorking();
  if (stick) scrollDown(!!forceBottom);
}
function resetChat() { fbState = "unknown"; gate = "?"; gateNote = null; sessAt = performance.now(); wantSend = false; fileMsgs = null; pending = []; screenTurns = []; turn = null; wasWorking = false; askLive = null; askReading = false; driving = false; chatDOM.clear(); for (const k in t0Map) delete t0Map[k]; for (const k in openState) delete openState[k]; for (const k in askUI) delete askUI[k]; col().textContent = ""; }
function rebuildChat() { chatDOM.clear(); col().textContent = ""; renderChat(false); }
function tickWorking() {
  $$(".msg.bot.working").forEach((el) => {
    const n = Math.max(0, Math.floor((Date.now() - (+el.dataset.t0 || Date.now())) / 1000)), ph = el.dataset.phase, tt = el.querySelector(".tt");
    if (tt) tt.textContent = (ph === "write" ? tr("writing") : ph === "think" ? tr("thinking") : tr("working")) + " " + n + "s";
  });
}
