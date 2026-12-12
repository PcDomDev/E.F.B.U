"use strict";
/* E.F.B.U. module 95-wiring: toolbar, wiring, drop, mouse navigation, zoom, boot. Loaded in file-name order; modules share one global scope. */
/* toolbar */
$$("#seg-view button").forEach((b) => b.onclick = () => setView(b.dataset.v));
$("#b-new").onclick = () => { if (sess && sess.kind === "cli") restartSession(); };
$("#b-model").onclick = openModels;
$("#models-close").onclick = closeModels;
$("#models").addEventListener("mousedown", (e) => { if (e.target.id === "models") closeModels(); });
$("#b-ext").onclick = async () => {
  if (!sess || sess.kind !== "cli") return;
  const r = await api().openConsole(sess.path, set.cmd || "");
  toast(r && r.ok ? tr("consoleOpened") : tr("consoleErr"));
};

/* wiring */
$("#back").onclick = () => go("home");
$("#live-open").onclick = () => go("sess");
$("#live-stop").onclick = () => stopSession(true);
$("#install").onclick = installFb;
function addProject(p, startNow) {
  let e = set.projects.find((x) => x.path === p);
  if (!e) { e = { path: p, name: base(p), last: Date.now() }; set.projects.push(e); set.projects = set.projects.sort((a, b) => b.last - a.last).slice(0, 12); }
  e.last = Date.now(); persist(); renderHome();
  if (startNow && (info.found || set.cmd)) startProject(e);
}
$("#pick").onclick = async () => {
  if (!bridgeOK()) { modal(tr("bridgeT"), tr("bridgeX"), [{ label: tr("ok"), cls: "primary" }]); return; }
  const p = await api().pick(tr("openFolder"));
  if (!p || typeof p !== "string") return;
  if (p.startsWith("ERR:")) { modal(tr("pickErr"), "", [{ label: tr("ok"), cls: "primary" }]); return; }
  addProject(p, false);
};
/* drag a folder onto the window: the path comes from Python (window.onDropPaths), the overlay is ours */
window.onDropPaths = (ps) => { dv.classList.remove("on"); dragDepth = 0; if (ps && ps[0]) addProject(ps[0], true); };
let dragDepth = 0; const dv = $("#dropveil");
const hasFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
window.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; dv.classList.add("on"); });
window.addEventListener("dragover", (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; });
window.addEventListener("dragleave", (e) => { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dv.classList.remove("on"); });
window.addEventListener("drop", (e) => { e.preventDefault(); dragDepth = 0; dv.classList.remove("on"); });
/* mouse back / forward buttons and Alt+Left / Alt+Right: close overlays first, then move between screens */
const mouseNav = (e) => {
  if (e.button !== 3 && e.button !== 4) return;
  e.preventDefault(); e.stopPropagation();
  if (e.type === "mouseup") (e.button === 3 ? navBack : navForward)();
};
["mousedown", "mouseup", "auxclick"].forEach((t) => window.addEventListener(t, mouseNav, true));
document.addEventListener("keydown", (e) => {
  if (e.key === "F11") { e.preventDefault(); api().fullscreen(); return; }
  if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); navBack(); }
  else if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); navForward(); }
}, true);
$("#gear").onclick = () => $("#sheet").classList.add("on");
$("#sheet-close").onclick = () => $("#sheet").classList.remove("on");
$("#sheet").addEventListener("mousedown", (e) => { if (e.target.id === "sheet") $("#sheet").classList.remove("on"); });
$("#modal").addEventListener("mousedown", (e) => { if (e.target.id === "modal") $("#modal").classList.remove("on"); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if ($("#models").classList.contains("on")) closeModels(); else if ($("#modal").classList.contains("on")) $("#modal").classList.remove("on"); else if ($("#sheet").classList.contains("on")) $("#sheet").classList.remove("on"); } });
document.addEventListener("click", (e) => { if (e.target.closest("a")) e.preventDefault(); });
$$("#tabs button").forEach((b) => b.onclick = () => { $$("#tabs button").forEach((x) => x.classList.toggle("on", x === b)); $$(".pane").forEach((x) => x.classList.toggle("on", x.id === "p-" + b.dataset.p)); });
$$("#seg-theme button").forEach((b) => b.onclick = () => { set.theme = b.dataset.v; applyTheme(); persist(); });
$$("#seg-lang button").forEach((b) => b.onclick = () => { set.lang = b.dataset.v; applyLang(); persist(); });
$("#font-dn").onclick = () => { $("#in-font").value = Math.max(9, (+$("#in-font").value || 15) - 1); $("#in-font").dispatchEvent(new Event("input")); };
$("#font-up").onclick = () => { $("#in-font").value = Math.min(32, (+$("#in-font").value || 15) + 1); $("#in-font").dispatchEvent(new Event("input")); };
$("#in-font").addEventListener("input", (e) => { const v = Math.min(32, Math.max(9, +e.target.value || 15)); set.font = v; syncFont(true); persist(); });
function syncFont(fromInput) { if (!fromInput) $("#in-font").value = set.font; if (term) { term.options.fontSize = set.font; doFit(); } }
function syncSounds() { $("#t-sounds").classList.toggle("on", !!set.sounds); }
$("#t-sounds").onclick = () => { set.sounds = !set.sounds; syncSounds(); persist(); };
const flag = (id, key, after) => { const el = $(id); const sync = () => el.classList.toggle("on", !!set[key]); sync(); el.onclick = () => { set[key] = !set[key]; sync(); persist(); if (after) after(); }; };
const syncKeys = () => $("#composer").classList.toggle("showkeys", !!set.keysBtns);
flag("#t-keys", "keysBtns", syncKeys); flag("#t-open", "openThoughts", () => { chatDOM.clear(); col().textContent = ""; renderChat(false); }); syncKeys();
$$("#seg-send button").forEach((b) => { b.classList.toggle("on", b.dataset.v === set.sendMode); b.onclick = () => { set.sendMode = b.dataset.v; $$("#seg-send button").forEach((x) => x.classList.toggle("on", x === b)); persist(); }; });
$("#in-vol").value = set.volume;
$("#in-vol").addEventListener("input", (e) => { set.volume = +e.target.value; if (MASTER) MASTER.gain.value = set.volume / 100; persist(); });
$("#in-vol").addEventListener("change", () => snd("click"));
/* interface zoom: the real WebView2 zoom factor, like a browser (Ctrl + wheel, Ctrl + / - / 0) */
let zoomOk = false;
function showZoom() { $("#in-zoom").value = Math.round(set.zoom * 100); $("#zoom-val").textContent = Math.round(set.zoom * 100) + "%"; }
function setZoom(z) {
  z = Math.min(2, Math.max(.6, Math.round(z * 20) / 20)); set.zoom = z; showZoom(); persist();
  if (zoomOk) api().setZoom(z).then((ok) => { if (ok !== true) { zoomOk = false; toast(tr("zoomFail")); } }).catch(() => { zoomOk = false; });
}
$("#in-zoom").addEventListener("input", (e) => setZoom(+e.target.value / 100));
$("#zoom-reset").onclick = () => setZoom(1);
window.addEventListener("wheel", (e) => { if (!e.ctrlKey || !zoomOk) return; e.preventDefault(); setZoom(set.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });
document.addEventListener("keydown", (e) => {
  if (!e.ctrlKey || !zoomOk) return;
  if (e.key === "+" || e.key === "=") { e.preventDefault(); setZoom(set.zoom + .1); }
  else if (e.key === "-" || e.key === "_") { e.preventDefault(); setZoom(set.zoom - .1); }
  else if (e.key === "0") { e.preventDefault(); setZoom(1); }
}, true);
async function initZoom() { try { zoomOk = (await api().zoomOk()) === true; } catch (e) {} showZoom(); if (zoomOk && set.zoom !== 1) setTimeout(() => setZoom(set.zoom), 2500); } // the saved zoom is applied a little after start-up
let ct = 0;
$("#in-cmd").value = set.cmd || "";
$("#in-cmd").addEventListener("input", (e) => { set.cmd = e.target.value.trim(); persist(); clearTimeout(ct); ct = setTimeout(doProbe, 350); });
$("#in-filters").value = set.filters || "";
$("#in-filters").addEventListener("input", (e) => { set.filters = e.target.value; persist(); });
async function copyDump() {
  const rows = readRows(), sp = EFBU_Parser.splitScreen(rows);
  const d = { app: "E.F.B.U.", cols: term.cols, rows: term.rows, screen: rows, boxTop: sp.boxTop, diag: lastDiag };
  d.fileMsgs = fileMsgs; if (turn) d.turn = { sent: turn.sent, transcript: turn.tr.T, top: turn.tr.top, bot: turn.tr.bot, scrolled: turn.tr.scrolled, parsed: turn.sig, anchored: turn.anchored, seen: turn.seen };
  toast(await copyText(JSON.stringify(d, null, 1)) ? tr("dumpDone") : tr("consoleErr"));
}
$("#b-dump").onclick = copyDump; $("#models-dump").onclick = copyDump;
(function () {
  const host = $("#sw");
  ACCENTS.forEach((c) => { const b = document.createElement("button"); b.style.background = c; b.dataset.c = c; b.setAttribute("aria-label", c); b.onclick = () => { set.accent = c; applyTheme(); persist(); }; host.appendChild(b); });
  const l = document.createElement("label"), i = document.createElement("input"); i.type = "color"; i.value = /^#[0-9a-f]{6}$/i.test(set.accent) ? set.accent : "#7C9CFF";
  i.addEventListener("input", () => { set.accent = i.value; applyTheme(); }); i.addEventListener("change", () => { set.accent = i.value; applyTheme(); persist(); });
  l.appendChild(i); host.appendChild(l);
})();

/* boot */
initTerm(); syncFont(); syncSounds(); applyTheme(); applyLang(); showZoom();
if (window.pywebview && window.pywebview.api) { doProbe(); initZoom(); }
window.addEventListener("pywebviewready", () => { doProbe(); initZoom(); });
setTimeout(() => { if (!bridgeOK()) modal(tr("bridgeT"), tr("bridgeX"), [{ label: tr("ok"), cls: "primary" }]); }, 3000);
