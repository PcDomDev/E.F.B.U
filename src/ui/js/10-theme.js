"use strict";
/* E.F.B.U. module 10-theme: sounds, theme, language. Loaded in file-name order; modules share one global scope. */
/* sound: soft, dry "keyboard" ticks and mallet notes (no pitch glides, nothing bubbly) */
let AC = null, MASTER = null, NB = null;
function actx() {
  AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume();
  if (!MASTER) { MASTER = AC.createGain(); MASTER.gain.value = (set.volume ?? 90) / 100; const lp = AC.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 7000; MASTER.connect(lp); lp.connect(AC.destination); }
  return AC;
}
function nz(type, f, q, d, v, at, f2) { // filtered noise burst, optionally sweeping the filter
  const c = actx(), t = c.currentTime + (at || 0);
  if (!NB) { NB = c.createBuffer(1, c.sampleRate, c.sampleRate); const x = NB.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = NB; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  s.connect(fl); fl.connect(g); g.connect(MASTER); s.start(t, Math.random() * .5); s.stop(t + d + .02);
}
function tn(f, d, v, at) { // plain sine with a fast decay
  const c = actx(), t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
  o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g); g.connect(MASTER); o.start(t); o.stop(t + d + .02);
}
const mallet = (f, v, at) => { tn(f, .5, v, at); tn(f * 3.01, .14, v * .22, at); };
function snd(kind) {
  if (!set.sounds) return;
  try {
    const r = Math.random;
    if (kind === "tap") { const k = .9 + r() * .25; nz("bandpass", 1500 * k, 1.1, .022, .05); tn(170 * k, .045, .035); }          // key "thock"
    else if (kind === "click") { nz("highpass", 3200, .7, .012, .035); tn(880, .03, .02); }                                   // soft tick
    else if (kind === "pop") { nz("bandpass", 1100, 1, .03, .04); tn(210, .06, .03); }                                          // dull tock
    else if (kind === "send") { nz("bandpass", 500, 1.2, .16, .05, 0, 2600); nz("bandpass", 1400, 1.1, .02, .05, .15); tn(190, .06, .04, .15); } // swish + thock
    else if (kind === "ready") { mallet(659, .05); mallet(988, .045, .11); }                                                    // two soft mallet notes
    else if (kind === "err") { tn(150, .16, .07); nz("lowpass", 500, .7, .09, .05); }                                         // low thud
  } catch (e) {}
}
document.addEventListener("click", (e) => { const b = e.target.closest("button,.proj"); if (b && !b.dataset.nosnd && !b.disabled) snd("click"); });

/* theme + language */
const lum = (h) => { const n = parseInt(h.slice(1), 16), f = (c) => { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }; return .2126 * f(n >> 16 & 255) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
function termTheme() {
  const light = set.theme === "light", cs = getComputedStyle(document.documentElement), fg = cs.getPropertyValue("--text").trim() || "#ECEEF3";
  const n = parseInt(/^#[0-9a-f]{6}$/i.test(set.accent) ? set.accent.slice(1) : "7C9CFF", 16);
  const sel = `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},.35)`;
  const d = { black: "#3B4252", red: "#FF8A7A", green: "#6FD3A0", yellow: "#F2C14E", blue: "#7C9CFF", magenta: "#B08CFF", cyan: "#5EC6B8", white: "#D8DCE6", brightBlack: "#6B7285", brightRed: "#FFA597", brightGreen: "#8FE5B8", brightYellow: "#FFD66E", brightBlue: "#9DB5FF", brightMagenta: "#C7A9FF", brightCyan: "#82DDD0", brightWhite: "#FFFFFF" };
  const l = { black: "#2B303B", red: "#C4402F", green: "#238A5A", yellow: "#A87400", blue: "#3F63D6", magenta: "#7C4FD0", cyan: "#177F76", white: "#8A90A0", brightBlack: "#5D6477", brightRed: "#D9573F", brightGreen: "#2FA06C", brightYellow: "#C28A00", brightBlue: "#5577E6", brightMagenta: "#9266E0", brightCyan: "#23978D", brightWhite: "#15171C" };
  return Object.assign({ background: "rgba(0,0,0,0)", foreground: fg, cursor: set.accent, cursorAccent: light ? "#fff" : "#15171C", selectionBackground: sel }, light ? l : d);
}
function applyTheme() {
  const r = document.documentElement; r.dataset.theme = set.theme;
  const a = /^#[0-9a-f]{6}$/i.test(set.accent) ? set.accent : "#7C9CFF";
  r.style.setProperty("--acc", a); r.style.setProperty("--acc-ink", lum(a) > .42 ? "#101319" : "#FFFFFF");
  $$("#sw button").forEach((b) => b.classList.toggle("on", b.dataset.c.toLowerCase() === a.toLowerCase()));
  const cl = $("#sw label"); if (cl) cl.classList.toggle("on", !ACCENTS.some((c) => c.toLowerCase() === a.toLowerCase()));
  $$("#seg-theme button").forEach((b) => b.classList.toggle("on", b.dataset.v === set.theme));
  if (term) term.options.theme = termTheme();
}
const resolveLang = () => set.lang === "auto" ? ((navigator.language || "en").toLowerCase().startsWith("ru") ? "ru" : "en") : set.lang;
function applyLang() {
  lang = resolveLang(); document.documentElement.lang = lang;
  $$("[data-i]").forEach((e) => { e.textContent = tr(e.dataset.i); });
  $$("[data-ph]").forEach((e) => e.placeholder = tr(e.dataset.ph));
  $$("[data-t]").forEach((e) => { e.title = tr(e.dataset.t); e.setAttribute("aria-label", tr(e.dataset.t)); });
  $("#author").textContent = $("#author2").textContent = AUTHOR;
  $("#cmd-hint").textContent = info.path ? tr("found2", { p: info.path }) : tr("cmdHint");
  $$("#seg-lang button").forEach((b) => b.classList.toggle("on", b.dataset.v === set.lang));
  renderHome(); renderLive(); renderMiss(); setStatus(); if (typeof col === "function" && col()) { rebuildChat(); updateModelChip(); }
}
