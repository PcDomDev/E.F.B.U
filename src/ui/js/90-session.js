"use strict";
/* E.F.B.U. module 90-session: quote, slash palette, sessions, composer input. Loaded in file-name order; modules share one global scope. */
/* quote selected text into the composer */
let quote = "", pst = 0;
const pop = $("#askpop");
function hidePop() { pop.classList.remove("on"); }
function updatePop() {
  const sel = window.getSelection(), txt = sel && sel.toString().trim();
  if (!txt || !sel.rangeCount || nav !== "sess" || view !== "chat" || !chatEl().contains(sel.anchorNode) || !canType()) { hidePop(); return; }
  const r = sel.getRangeAt(0).getBoundingClientRect(); quote = txt;
  pop.style.left = Math.min(Math.max(r.left + r.width / 2, 90), innerWidth - 90) + "px"; pop.style.top = Math.max(8, r.top - 48) + "px";
  pop.classList.add("on");
}
document.addEventListener("selectionchange", () => { clearTimeout(pst); pst = setTimeout(updatePop, 140); });
chatEl().addEventListener("scroll", hidePop);
pop.onmousedown = (e) => e.preventDefault();
pop.onclick = () => {
  const q = quote.split("\n").map((l) => "> " + l).join("\n");
  msg.value = (msg.value.trim() ? msg.value.replace(/\s+$/, "") + "\n\n" : "") + q + "\n\n";
  autosize(); hidePop(); window.getSelection().removeAllRanges(); msg.focus(); msg.setSelectionRange(msg.value.length, msg.value.length);
};

/* session control */
function modal(title, text, btns) {
  $("#m-title").textContent = title; $("#m-text").textContent = text;
  const h = $("#m-btns"); h.innerHTML = "";
  btns.forEach((b) => { const e = mk("button", "btn " + (b.cls || "ghost"), b.label); e.onclick = () => { $("#modal").classList.remove("on"); if (b.fn) b.fn(); }; h.appendChild(e); });
  $("#modal").classList.add("on");
}
function showEnd(kind, title, sub) {
  const b = $("#e-badge"); b.className = "badge " + kind;
  b.innerHTML = ic(kind === "ok" ? "check" : kind === "bad" ? "alert" : "stop");
  $("#e-title").textContent = title; $("#e-sub").textContent = sub || "";
  const h = $("#e-btns"); h.innerHTML = "";
  const add = (label, cls, fn) => { const e = mk("button", "btn " + cls, label); e.onclick = fn; h.appendChild(e); };
  if (sess && sess.kind === "install" && kind === "ok") add(tr("back"), "primary", () => go("home"));
  else { add(tr("back"), "ghost", () => go("home")); add(tr("restart"), "primary", restartSession); }
  $("#endveil").classList.add("on");
}
async function startProject(p) {
  if (sess && sess.state !== "ended") {
    if (sess.kind === "cli" && sess.path === p.path) { go("sess"); return; }
    modal(tr("swapT"), tr("swapX", { n: sess.name }), [{ label: tr("swapGo"), cls: "primary", fn: async () => { await stopSession(true); startProject(p); } }, { label: tr("cancel") }]);
    return;
  }
  p.last = Date.now(); persist();
  begin({ kind: "cli", path: p.path, name: p.name || base(p.path) });
}
async function begin(s) {
  const token = ++tokenSeq;
  sess = Object.assign({ token, state: "starting", bad: false }, s);
  resetChat();
  $("#endveil").classList.remove("on");
  term.reset(); setStatus(); setView(s.kind === "install" ? "console" : "chat"); renderChat(false); go("sess"); doFit();
  const r = s.kind === "install" ? await api().install(token, term.cols, term.rows) : await api().start(token, s.path, set.cmd || "", term.cols, term.rows);
  if (token !== sess?.token) return;
  if (!r || !r.ok) { sess.state = "ended"; sess.bad = true; setStatus(); snd("err"); showEnd("bad", tr("sessEnded"), r && r.err === "nodir" ? tr("noDir") : tr(r && r.err === "noApi" ? "noApi" : "sessEnded")); return; }
  setTimeout(() => { if (sess && sess.token === token && sess.state === "starting") { sess.state = "running"; setStatus(); renderLive(); } }, 900);
  focusInput();
}
async function stopSession(silent) {
  if (!sess || sess.state === "ended") return;
  const s = sess; s.stopping = true; s.state = "ended";
  screenTurns.forEach((t) => { if (t.working && !t.undelivered) finishScreenTurn(t); });
  await api().stop();
  setStatus(); renderLive(); renderHome();
  if (!silent && nav === "sess") showEnd("mute", tr("stoppedT"), "");
}
function restartSession() {
  if (!sess) return;
  const s = { kind: sess.kind, path: sess.path, name: sess.name };
  (async () => { if (sess.state !== "ended") await stopSession(true); begin(s); })();
}
window.onData = (g, s) => {
  if (!sess || g !== sess.token) return;
  term.write(s);
  if (sess.state === "starting") { sess.state = "running"; setStatus(); renderLive(); snd("ready"); }
};
window.onExit = async (g, code) => {
  if (!sess || g !== sess.token || sess.stopping) return;
  const wasInstall = sess.kind === "install";
  sess.state = "ended"; sess.bad = code !== 0 && code !== null; setStatus(); renderLive(); renderHome();
  doSample(); screenTurns.forEach((t) => { if (t.working && !t.undelivered) finishScreenTurn(t); }); renderChat(false);
  if (wasInstall) { await doProbe(); const ok = code === 0 && info.found; snd(ok ? "ready" : "err"); showEnd(ok ? "ok" : "bad", tr(ok ? "instDone" : "instFail"), ok ? "" : tr("exitCode", { c: code })); return; }
  if (code === 0 || code === null) { snd("pop"); showEnd("ok", tr("sessEnded"), ""); }
  else { snd("err"); showEnd("bad", tr("sessEnded"), tr("exitCode", { c: code })); }
};
function installFb() {
  if (!info.npm) { modal(tr("missing"), tr("needNpm"), [{ label: tr("ok"), cls: "primary" }]); return; }
  begin({ kind: "install", path: "", name: tr("installing") });
}

/* composer */
const msg = $("#msg");
function autosize() { msg.style.height = "auto"; msg.style.height = Math.min(msg.scrollHeight, 140) + "px"; $("#send").classList.toggle("has", !!msg.value.trim()); }
async function sendMsg() {
  if (!canType() || sess.kind !== "cli") return;
  if (gate === "loading") { toast(tr(gateNote ? "gateNote" : "fbLoading", { a: gateNote || "" })); return; }
  if (driving) { if (msg.value.trim()) { wantSend = true; toast(tr("sendSoon")); } return; }   // sent by itself as soon as Freebuff is free
  if (wasWorking) { toast(tr("stopFirst")); return; }
  const v = msg.value.replace(/\r\n/g, "\n").replace(/\s+$/, "");
  const b = $("#send"); b.classList.remove("sent"); void b.offsetWidth; b.classList.add("sent"); snd("send");
  if (!v.trim()) { await api().write("\r"); return; }
  if (/^\/\S*(\s.*)?$/.test(v) && !v.includes("\n")) { msg.value = ""; autosize(); hideSlash(); runSlash(v); return; }
  const t = beginTurn(v); sess.sentAt = Date.now(); lastSendAt = performance.now();
  msg.value = ""; autosize();
  submitText(v, t); // types it key by key, then presses Enter until Freebuff's input box is empty
}
const SL = [["/model", ["Выбрать модель", "Choose the model"]], ["/new", ["Новый чат", "New chat"]], ["/history", ["История чатов", "Chat history"]], ["/usage", ["Расход и лимиты", "Usage and limits"]],
  ["/help", ["Справка", "Help"]], ["/compact", ["Сжать контекст", "Compact the context"]], ["/plan", ["Составить план", "Make a plan"]], ["/review", ["Проверить изменения", "Review the changes"]],
  ["/init", ["Файл с правилами проекта", "Project rules file"]], ["/interview", ["Уточнить задачу вопросами", "Clarify the task with questions"]], ["/todo", ["Список задач", "Todo list"]],
  ["/copy", ["Копировать последний ответ", "Copy the last answer"]], ["/export", ["Экспорт чата", "Export the chat"]], ["/reasoning", ["Уровень рассуждений", "Reasoning effort"]],
  ["/theme:toggle", ["Тема самого Freebuff", "Freebuff's own theme"]], ["/diagnostics", ["Диагностика", "Diagnostics"]], ["/logout", ["Выйти из аккаунта", "Log out"]], ["/exit", ["Закрыть Freebuff", "Exit Freebuff"]]];
const slashPop = $("#slashpop"); let slashItems = [], slashSel = 0;
function hideSlash() { slashPop.hidden = true; slashItems = []; }
function markSlash() { [...slashPop.children].forEach((b, i) => b.classList.toggle("on", i === slashSel)); const cur = slashPop.children[slashSel]; if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" }); }
function showSlash() {
  const v = msg.value.toLowerCase();
  if (!canType() || !sess || sess.kind !== "cli" || !/^\/[\w:-]*$/.test(v)) { hideSlash(); return; }
  slashItems = SL.filter(([c]) => c.startsWith(v)); if (!slashItems.length) { hideSlash(); return; }
  slashSel = Math.min(slashSel, slashItems.length - 1); slashPop.textContent = "";
  slashItems.forEach(([c, d], i) => {
    const b = mk("button", "sl"); b.append(mk("b", "", c), mk("span", "", d[lang === "ru" ? 0 : 1]));
    b.onmousedown = (e) => { e.preventDefault(); slashSel = i; pickSlash(); }; b.onmouseenter = () => { slashSel = i; [...slashPop.children].forEach((x, j) => x.classList.toggle("on", j === i)); }; slashPop.append(b);
  });
  slashPop.hidden = false; markSlash();
}
function pickSlash() { const it = slashItems[slashSel]; if (!it) return; msg.value = it[0] + " "; autosize(); hideSlash(); msg.focus(); }
msg.addEventListener("input", () => { autosize(); snd("tap"); slashSel = 0; showSlash(); });
msg.addEventListener("blur", () => setTimeout(hideSlash, 150));
msg.addEventListener("keydown", (e) => {
  if (!slashPop.hidden) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); slashSel = (slashSel + (e.key === "ArrowDown" ? 1 : -1) + slashItems.length) % slashItems.length; markSlash(); return; }
    if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey && slashItems[slashSel] && msg.value.trim().toLowerCase() !== slashItems[slashSel][0])) { e.preventDefault(); pickSlash(); return; }
    if (e.key === "Escape") { hideSlash(); return; }
  }
  if (e.key !== "Enter" || e.isComposing) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (set.sendMode === "ctrl") { if (ctrl) { e.preventDefault(); sendMsg(); } }      // plain Enter = new line
  else if (!e.shiftKey) { e.preventDefault(); sendMsg(); }
});
$("#send").onclick = () => { if (wasWorking) interruptRun(); else sendMsg(); msg.focus(); };
$$(".key").forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => { if (canType()) api().write(b.dataset.k === "esc" ? "\x1b" : "\x03"); }; });
$("#termcard").addEventListener("mousedown", () => { if (canType()) setTimeout(() => term.focus(), 0); });
