"use strict";
/* E.F.B.U. module 30-chat-model: chat model: markdown, screen fallback, chatModel(), thought groups. Loaded in file-name order; modules share one global scope. */
/* chat: the conversation is read from Freebuff's own chat file (exact). The screen parser is only the
   fallback for when that file cannot be found. Everything below renders one model list either way. */
const chatEl = () => $("#chat"), col = () => $("#chatcol");
const nearBottom = () => { const c = chatEl(); return c.scrollHeight - c.scrollTop - c.clientHeight < 90; };
function scrollDown(smooth) { const c = chatEl(); c.scrollTo({ top: c.scrollHeight, behavior: smooth ? "smooth" : "auto" }); }
const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fileMsgs = null, fileAt = 0, screenAt = 0, screenSig = "", pending = [], screenTurns = [], turn = null, turnSeq = 0, wasWorking = false;
let askLive = null, askReading = false, driving = false, modelInfo = null, fbState = "unknown"; // fbState: Freebuff's input hint says busy / idle
let rawFb = "unknown", unkSince = 0, quietTick = 0, pickerOn = false, gate = "?", gateSlow = false, gateNote = null, sessAt = 0, lastSendAt = 0, wantSend = false, mouseSgr = false;   // gate: "loading" until Freebuff shows its input box
const chatDOM = new Map(), openState = {}, askUI = {}, t0Map = {};
const idTime = (id) => { const m = String(id).match(/(\d{12,14})/); return m ? +m[1] : 0; };   // "user-1796302583606" -> epoch ms
const stableT0 = (key, ts) => (t0Map[key] = t0Map[key] || ts || Date.now());                   // a running timer never restarts on re-render
const KEYS = { U: "\x1b[A", D: "\x1b[B", E: "\r", TAB: "\t", ESC: "\x1b", BS: "\x7f" };
async function press(tokens, gap) { // operate Freebuff's own UI with key presses; "T:text" types text
  for (const t of tokens) { if (t.startsWith("T:")) await api().typeText(t.slice(2), false, false); else await api().write(KEYS[t]); await sleep(gap || 90); }
}

function inline(el, text) {
  text.split(/(`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()\[\]]*[^\s<>()\[\].,;:!?'"»]|\*\*\*[^*\n]+\*\*\*|~~[^~\n]+~~|\*\*(?!\*)[^\n]+?\*\*|__[^_\n]+__|\*[^*\s][^*\n]*\*)/g).forEach((p) => {
    if (!p) return;
    let m;
    if (p.length > 2 && p[0] === "`" && p.endsWith("`")) el.append(mk("code", "in", p.slice(1, -1)));
    else if ((m = p.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/))) el.append(link(m[2], m[1]));
    else if (/^https?:\/\//.test(p)) el.append(link(p, p));
    else if (p.length > 6 && p.startsWith("***") && p.endsWith("***")) { const b = mk("b"), i = mk("i"); inline(i, p.slice(3, -3)); b.append(i); el.append(b); }
    else if (p.length > 4 && p.startsWith("~~") && p.endsWith("~~")) { const d = mk("del"); inline(d, p.slice(2, -2)); el.append(d); }
    else if (p.length > 4 && (p.startsWith("**") && p.endsWith("**") || p.startsWith("__") && p.endsWith("__"))) { const b = mk("b"); inline(b, p.slice(2, -2)); el.append(b); }
    else if (p.length > 2 && p[0] === "*" && p.endsWith("*")) { const i = mk("i"); inline(i, p.slice(1, -1)); el.append(i); }
    else el.append(p);
  });
}
function link(url, label) { const a = mk("a", "lnk", label); a.href = "#"; a.dataset.url = url; a.title = url; return a; }
document.addEventListener("click", async (e) => {
  const a = e.target.closest("a.lnk"); if (!a) return;
  e.preventDefault(); e.stopPropagation();
  let ok = false; try { ok = (await api().openUrl(a.dataset.url)) === true; } catch (x) {}
  if (!ok) toast(tr("linkFail"));
}, true);
function codeCard(text, lang) {
  const c = mk("div", "code"), pre = mk("pre", "", text), cp = mk("button", "ib cp"); cp.innerHTML = ic("copy", "s"); cp.title = tr("copy");
  cp.onclick = async () => { if (await copyText(text)) toast(tr("copied")); };
  if (lang) c.append(mk("span", "lang", lang));
  c.append(pre, cp); return c;
}
/* a small, safe markdown subset (everything goes through textContent) */
function renderMd(host, text) {
  const L = String(text).replace(/\r\n/g, "\n").split("\n"); let i = 0;
  const isBlock = (l) => /^\s*```/.test(l) || /^#{1,4}\s/.test(l) || /^\s*>/.test(l) || /^\s*([-*+]|\d+[.)])\s+/.test(l) || /^\s*\|.*\|\s*$/.test(l) || /^\s*([-*_])(\s*\1){2,}\s*$/.test(l);
  while (i < L.length) {
    const l = L[i];
    if (/^\s*```/.test(l)) { const lang = l.trim().slice(3).trim(), buf = []; i++; while (i < L.length && !/^\s*```/.test(L[i])) buf.push(L[i++]); i++; host.append(codeCard(buf.join("\n"), lang)); continue; }
    if (!l.trim()) { i++; continue; }
    const h = l.match(/^(#{1,4})\s+(.*)$/);
    if (h) { const e = mk("div", "h h" + h[1].length); inline(e, h[2]); host.append(e); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { host.append(mk("hr")); i++; continue; }
    if (/^\s*>/.test(l)) { const buf = []; while (i < L.length && /^\s*>/.test(L[i])) buf.push(L[i++].replace(/^\s*>\s?/, "")); const q = mk("blockquote"); inline(q, buf.join("\n")); host.append(q); continue; }
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < L.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(L[i + 1]) && /-/.test(L[i + 1])) {
      const row = (x) => x.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = row(l); i += 2; const rows = []; while (i < L.length && /^\s*\|.*\|\s*$/.test(L[i])) rows.push(row(L[i++]));
      const wrap = mk("div", "tbl"), t = mk("table"), th = mk("tr"); head.forEach((c) => { const x = mk("th"); inline(x, c); th.append(x); }); t.append(th);
      rows.forEach((r) => { const tr_ = mk("tr"); r.forEach((c) => { const x = mk("td"); inline(x, c); tr_.append(x); }); t.append(tr_); }); wrap.append(t); host.append(wrap); continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
      while (i < L.length && /^\s*([-*+]|\d+[.)])\s+/.test(L[i])) {
        const m = L[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/), d = mk("div", "li" + (/\d/.test(m[2]) ? " num" : ""));
        d.style.marginLeft = Math.min(3, Math.floor(m[1].length / 2)) * 16 + "px";
        const tk = !/\d/.test(m[2]) && m[3].match(/^\[([ xX])\]\s+(.*)$/);   // task list: "- [x] done", "- [ ] todo"
        if (tk) { d.classList.add("task"); d.append(mk("span", "chk" + (tk[1] === " " ? "" : " on"))); inline(d, tk[2]); }
        else { if (/\d/.test(m[2])) d.dataset.n = m[2]; inline(d, m[3]); }
        host.append(d); i++;
      }
      continue;
    }
    const buf = [l]; i++; while (i < L.length && L[i].trim() && !isBlock(L[i])) buf.push(L[i++]);
    const p = mk("p"); inline(p, buf.join("\n")); host.append(p);
  }
}
const fmtTime = (t) => !t ? "" : lang === "ru" ? String(t).replace(/(\d+)h/, "$1 ч").replace(/(\d+)m/, "$1 мин").replace(/(\d+)s/, "$1 с") : String(t);
const secText = (n) => n < 60 ? n + "s" : Math.floor(n / 60) + "m" + (n % 60 ? " " + (n % 60) + "s" : "");
const normT = (s) => EFBU_Parser.norm(String(s || ""));

/* screen fallback: turn the parser's blocks into the same block kinds the chat file gives */
function screenBlocks(res) {
  const out = []; let md = [];
  const flush = () => { if (md.length) { out.push({ k: "text", text: md.join("\n\n") }); md = []; } };
  (res ? res.blocks : []).forEach((b) => {
    if (b.t === "steps") { flush(); b.items.forEach((x) => out.push({ k: "tool", sum: x })); }
    else if (b.t === "code") md.push("```\n" + b.text + "\n```");
    else if (b.t === "li") md.push(b.text.startsWith("• ") ? "- " + b.text.slice(2) : b.text);
    else md.push(b.text);
  });
  flush(); return out;
}
const blocksPlain = (blocks) => (blocks || []).filter((b) => b.k === "text").map((b) => b.text).join("\n\n");
const userText = (t) => String(t || "").replace(/\r\n?/g, "\n");

function chatModel() {
  const items = [], now = performance.now(), ended = !sess || sess.state === "ended";
  if (fileMsgs) {
    const lastIdx = fileMsgs.length - 1; let fileUserTs = 0, pendUserTs = 0;
    fileMsgs.forEach((m, idx) => {
      if (m.v === "user") { items.push({ key: "f" + m.id, role: "user", text: userText(m.text) }); fileUserTs = idTime(m.id) || Date.parse(m.ts) || fileUserTs; }
      else if (m.v === "ai") {
        let blocks = m.blocks || [];
        if (!blocks.length && idx < lastIdx) return; // mode dividers and other empty records
        if (askLive) blocks = blocks.filter((b) => !(b.k === "ask" && !b.done)); // the live card below replaces it
        items.push({ key: "f" + m.id, role: "bot", blocks, done: m.done === true, time: m.time });
      }
      else if (m.v === "error") items.push({ key: "f" + m.id, role: "err", text: m.err });
    });
    // Is Freebuff working? The input box hint is the source of truth ("Add to the current task" = running,
    // "Enter a coding task" = idle). The chat file's "complete" flag is only used when the hint is not visible.
    const lastFile = items[items.length - 1];
    const fileBusy = !!lastFile && lastFile.role === "bot" && !lastFile.done;
    // hint not visible ("unknown"): it only counts as working while something still moves (the screen animates and the chat file
    // is re-saved every ~5 s while Freebuff works); a finished answer that was never flagged "complete" must not keep the clock running
    let busy = !ended && !askLive && (fbState === "busy" || (fbState === "unknown" && fileBusy && (now - screenAt < 4000 || now - fileAt < 7000)));
    const markLast = busy && fileBusy;
    if (markLast) { lastFile.working = true; lastFile.t0 = stableT0(lastFile.key, fileUserTs); }
    if (busy && !markLast) items.push({ key: "wait", role: "bot", blocks: [], working: true, t0: stableT0("wait:" + (lastFile ? lastFile.key : "x"), fileUserTs) });
    const fu = {};
    fileMsgs.forEach((m) => { if (m.v === "user") { const k = normT(m.text); fu[k] = (fu[k] || 0) + 1; } });
    const cnt = {};
    pending.forEach((p) => {
      const k = normT(p.text); cnt[k] = (cnt[k] || 0) + 1;
      if ((fu[k] || 0) < cnt[k]) { items.push({ key: p.key, role: "user", text: p.text, failed: !!p.failed, queued: !!p.queued && busy }); pendUserTs = Math.max(pendUserTs, p.at); }
    });
    const last = items[items.length - 1];
    if (!ended && !askLive && !busy && last && last.role === "user" && !last.failed && now - lastSendAt < 8000) items.push({ key: "wait", role: "bot", blocks: [], working: true, t0: stableT0("wait:" + last.key, pendUserTs || fileUserTs) });
    const lb = items.map((x) => x.role).lastIndexOf("bot");
    if (lb >= 0 && !items[lb].working) items[lb].lastBot = true;   // the last answer also shows Freebuff's follow-up suggestions
  } else {
    screenTurns.forEach((t) => {
      items.push({ key: "u" + t.id, role: "user", text: t.sent, failed: !!t.undelivered });
      if (!t.undelivered) items.push({ key: "b" + t.id, role: "bot", blocks: t.fb || ended ? screenBlocks(t.res) : [], working: t.working && !ended, time: t.dur != null ? secText(t.dur) : "", note: t.note, t0: Date.now() - (now - t.t0), done: !t.working });
    });
  }
  if (askLive) items.push({ key: "ask-live", role: "ask", ask: askLive });
  if (gateNote && !ended) items.push({ key: "gate", role: "err", text: tr("gateNote", { a: gateNote }), action: "gate" });
  if (turn && turn.undelivered) items.push({ key: "nd" + turn.id, role: "err", text: turn.stuck ? tr("noSubmit") : tr("noDelivery"), action: turn.stuck ? "enter" : "" });
  return items;
}

/* Claude-style: ONE collapsed header ("Ran 8 steps") over a card of rows (thoughts, steps, short notes).
   Each row with details opens on its own. It is open while Freebuff works, and closes when the answer is done. */
const firstLine = (t) => { const l = String(t || "").split("\n").map((x) => x.trim()).find(Boolean) || ""; return l.length > 110 ? l.slice(0, 109) + "…" : l; };
function processGroup(it, blocks, gi, tail) {
  const gk = it.key + ":g" + gi, nTool = blocks.some((b) => b.k === "tool" || b.k === "agent") ? blocks.filter((b) => b.k === "tool" || b.k === "agent" || b.k === "think").length : 0;   // "N steps" counts every row inside
  const open = openState[gk] !== undefined ? openState[gk] : (!!set.openThoughts || (!!it.working && tail));
  const wrap = mk("div", "pgw"), head = mk("button", "pgh" + (open ? " open" : "")), body = mk("div", "pgb" + (open ? " open" : "")), card = mk("div", "pg");
  head.innerHTML = `<span class="pgl"></span>${ic("chev", "s")}`;
  head.querySelector(".pgl").textContent = nTool ? tr("ranN", { n: nTool }) : tr("thoughts");
  const row = (label, detail, idx, mono) => {
    const r = mk("div", "pr"), k = it.key + ":r" + gi + "_" + idx;
    if (!detail) { r.classList.add("static"); r.append(mk("div", "prt", label)); return r; }
    const h = mk("button", "prh"); h.innerHTML = `<span class="prt"></span>${ic("chev", "s")}`; h.querySelector(".prt").textContent = label;
    const d = mk("div", "prd"), di = mk("div", "prdi" + (mono ? " mono" : ""), detail); d.append(di);
    if (openState[k]) r.classList.add("open");
    h.onclick = () => { openState[k] = !openState[k]; r.classList.toggle("open", !!openState[k]); };
    r.append(h, d); return r;
  };
  blocks.forEach((b, i) => {
    if (b.k === "think") { const l = firstLine(b.text); card.append(row(l, b.text.trim().length > l.length + 2 ? b.text : "", i, false)); }
    else if (b.k === "tool") card.append(row(b.sum, b.out || "", i, true));
    else if (b.k === "agent") card.append(row(b.name + (b.status === "running" ? " …" : ""), (b.sub || []).join("\n"), i, true));
    else if (b.k === "text") { const r = mk("div", "pr note md"); renderMd(r, b.text); card.append(r); }
  });
  const inner = mk("div"); inner.append(card); body.append(inner);
  head.onclick = () => { const o = !head.classList.contains("open"); openState[gk] = o; head.classList.toggle("open", o); body.classList.toggle("open", o); };
  wrap.append(head, body); return wrap;
}
