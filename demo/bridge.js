/* Demo-only stand-in for the Python side (window.pywebview.api). Settings go to localStorage. */
(function () {
  let token = 0, size = { cols: 80, rows: 24 }, tui = null, n = 1;
  try { const s = JSON.parse(localStorage.getItem("efbu-demo") || "null"); if (s) window.__S = Object.assign({}, window.__S, s); } catch (e) {}
  // Demo only: on the first open of a project, play one exchange through the real UI so the chat is not empty.
  const seeded = {};
  function seed(t, path) {
    if (seeded[path]) return; seeded[path] = true;
    setTimeout(() => {
      if (token !== t || typeof msg === "undefined" || typeof sendMsg !== "function" || (typeof chatDOM !== "undefined" && chatDOM.size)) return;
      msg.value = lang === "ru" ? "Что лежит в этом проекте?" : "What is in this project?";
      sendMsg();
    }, 900);
  }
  const out = (s) => window.onData && window.onData(token, s);
  window.pywebview = { api: {
    probe: async () => ({ found: true, path: "demo", npm: true }),
    save: async (t) => { try { localStorage.setItem("efbu-demo", t); } catch (e) {} return true; },
    pick: async () => "C:\\Projects\\demo-app-" + (++n),
    copy: async () => false,
    openConsole: async () => ({ ok: false }),
    start: async (t, p, c, cols, rows) => { if (tui) tui.stop(); token = t; size = { cols, rows }; tui = createMockTui(out, () => size, () => (typeof lang !== "undefined" ? lang : "en"), (l) => window.onChat && window.onChat(t, l)); tui.boot(); seed(t, p); return { ok: true }; },
    install: async (t, cols, rows) => { token = t; setTimeout(() => { out("npm install -g freebuff (demo)\r\nadded 1 package\r\n"); setTimeout(() => window.onExit && window.onExit(t, 0), 600); }, 300); return { ok: true }; },
    openUrl: async (u) => { try { window.open(u, "_blank", "noopener"); } catch (e) {} return true; },
    zoomOk: async () => false,
    typeText: async (t, paste, enter) => { if (tui) { tui.write(t); if (enter) setTimeout(() => tui && tui.write("\r"), 150); } return true; },
    fullscreen: async () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) {} return true; },
    write: async (d) => { if (tui) tui.write(d); },
    resize: async (c, r) => { size = { cols: c, rows: r }; if (tui) tui.draw(); },
    stop: async () => { if (tui) tui.stop(); tui = null; return true; }
  } };
})();
