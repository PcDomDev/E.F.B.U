"use strict";
/* E.F.B.U. module 20-shell: terminal, navigation, home screen, probe. Loaded in file-name order; modules share one global scope. */
/* terminal (it is both the Console view and the source the chat parser reads) */
function doFit() { try { fit.fit(); } catch (e) {} }
function initTerm() {
  const o = { fontFamily: '"JetBrains Mono","Cascadia Mono",Consolas,"Courier New",monospace', fontSize: set.font, lineHeight: 1.2, cursorBlink: true, cursorStyle: "bar", cursorWidth: 2, allowTransparency: true, scrollback: 6000, allowProposedApi: true, theme: termTheme() };
  if (/Win/.test(navigator.platform)) o.windowsPty = { backend: "conpty", buildNumber: 22621 };
  term = new Terminal(o); fit = new FitAddon.FitAddon(); term.loadAddon(fit); term.open($("#term"));
  term.attachCustomKeyEventHandler((e) => {
    if (e.type === "keydown" && e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "c" && term.hasSelection()) { copyText(term.getSelection()); term.clearSelection(); return false; }
    return true;
  });
  if (term.parser && term.parser.registerCsiHandler) {
    term.parser.registerCsiHandler({ prefix: "?", final: "h" }, (p) => { if ([].concat(p).includes(1006)) mouseSgr = true; return false; });   // Freebuff asked for SGR mouse reports
    term.parser.registerCsiHandler({ prefix: "?", final: "l" }, (p) => { if ([].concat(p).includes(1006)) mouseSgr = false; return false; });
  }
  // Freebuff turns on focus reports (ESC[?1004h) and stops accepting typed keys while the terminal says it is unfocused (a paste still
  // works, which is why only some messages arrived). "Focused" is dropped too: it switches on a blinking cursor, which makes the screen flicker.
  term.onData((d) => { if (d === "\x1b[O" || d === "\x1b[I") return; if (canType()) api().write(d); });
  term.onResize((s) => { if (canType()) api().resize(s.cols, s.rows); });
  if (term.onWriteParsed) term.onWriteParsed(scheduleSample);
  new ResizeObserver(() => { cancelAnimationFrame(rf); rf = requestAnimationFrame(doFit); }).observe($("#term"));
  doFit();
}
function readRows() { const b = term.buffer.active, o = []; for (let i = 0; i < term.rows; i++) { const l = b.getLine(b.baseY + i); o.push(l ? l.translateToString(true) : ""); } return o; }
const pOpts = () => ({ filters: EFBU_Parser.DEFAULT_FILTERS.concat((set.filters || "").split("\n").map((s) => s.trim()).filter(Boolean)), width: Math.max(40, term.cols - 8) });

/* navigation */
let fwd = null;
function go(n) {
  if (n === "home" && nav === "sess") fwd = sess && sess.state !== "ended" ? "sess" : null;
  if (n === "sess") fwd = null;
  nav = n;
  $("#s-home").classList.toggle("on", n === "home"); $("#s-home").classList.toggle("left", n !== "home");
  $("#s-sess").classList.toggle("on", n === "sess");
  document.body.classList.toggle("insess", n === "sess");
  if (n === "sess") requestAnimationFrame(() => { doFit(); focusInput(); });
  else if (sess && sess.state === "ended") { sess = null; renderHome(); renderLive(); }
  renderLive();
}
function navBack() {
  if ($("#modal").classList.contains("on")) { $("#modal").classList.remove("on"); return; }
  if ($("#sheet").classList.contains("on")) { $("#sheet").classList.remove("on"); return; }
  if (nav === "sess") go("home");
}
function navForward() {
  if ($("#modal").classList.contains("on") || $("#sheet").classList.contains("on")) return;
  if (nav === "home" && fwd === "sess" && sess && sess.state !== "ended") go("sess");
}
function setView(v) {
  view = v;
  $("#chat").classList.toggle("on", v === "chat"); $("#termcard").classList.toggle("on", v === "console");
  $("#s-sess").classList.toggle("view-console", v === "console");
  $$("#seg-view button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  if (v === "console") { doFit(); if (canType()) term.focus(); $("#tobottom").classList.remove("on"); hidePop(); } else { focusInput(); scheduleSample(); }
}
function focusInput() { if (!canType()) return; if (view === "console") term.focus(); else $("#msg").focus(); }

/* home */
function renderHome() {
  const L = $("#plist"); L.innerHTML = "";
  const ps = [...set.projects].sort((a, b) => b.last - a.last);
  $("#empty").style.display = ps.length ? "none" : "";
  let k = 0;
  ps.forEach((p) => {
    const live = sess && sess.kind === "cli" && sess.path === p.path && sess.state !== "ended";
    const el = document.createElement("div"); el.className = "proj";
    if (!seen.has(p.path)) { seen.add(p.path); el.classList.add("in"); el.style.animationDelay = (k++ * 40) + "ms"; }
    el.innerHTML = `<div class="fi">${ic("folder")}</div><div class="pmain"><div class="pname"></div><div class="ppath"></div></div><button class="btn primary sm go"></button><button class="ib flat rm">${ic("x", "s")}</button>`;
    el.querySelector(".pname").textContent = p.name || base(p.path);
    el.querySelector(".ppath").textContent = p.path; el.title = p.path;
    const g = el.querySelector(".go"); g.textContent = live ? tr("open") : tr("start"); g.disabled = !live && !info.found && !set.cmd;
    const rm = el.querySelector(".rm"); rm.title = tr("remove");
    g.onclick = (e) => { e.stopPropagation(); startProject(p); };
    el.onclick = () => { if (!g.disabled) startProject(p); };
    rm.onclick = (e) => { e.stopPropagation(); set.projects = set.projects.filter((x) => x.path !== p.path); persist(); renderHome(); };
    L.appendChild(el);
  });
}
function renderLive() {
  const on = !!sess && sess.state !== "ended" && nav === "home";
  $("#w-live").classList.toggle("on", on);
  if (sess) { $("#live-name").textContent = sess.name; $("#live-stat").textContent = sess.state === "starting" ? tr("starting") : tr("liveSub"); }
}
function renderMiss() { $("#w-miss").classList.toggle("on", !info.found && !set.cmd); $("#miss-sub").textContent = tr("missSub"); }
function setStatus() {
  if (!sess) return;
  $("#tname").textContent = sess.name;
  const st = sess.state;
  $("#tstat").textContent = st === "starting" ? tr("starting") : st === "running" ? tr("running") : tr("ended");
  $("#tdot").className = "dot " + (st === "running" ? "run" : st === "ended" ? (sess.bad ? "bad" : "end") : "");
  $("#composer").classList.toggle("off", st === "ended");
  $("#msg").disabled = st === "ended" || gate === "loading";
  gate = "?"; updateGate();
  $("#s-sess").classList.toggle("inst", sess.kind === "install");
}
async function doProbe() {
  try { const r = await api().probe(set.cmd || ""); if (r && typeof r === "object") info = r; } catch (e) {}
  $("#cmd-hint").textContent = info.path ? tr("found2", { p: info.path }) : tr("cmdHint");
  renderMiss(); renderHome();
}
