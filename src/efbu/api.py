"""The object the page talks to (window.pywebview.api): session control, typing, settings, zoom, drag and drop."""
import atexit, base64, calendar, codecs, json, os, queue, re, shlex, shutil, subprocess, sys, tempfile, threading, time, webbrowser
import webview
from .common import *
from .pty_host import Pty, set_clipboard
from .chatfile import find_chat_file, compact_chat


class Api:
    """Methods below are callable from the page as window.pywebview.api.<name>()."""

    def __init__(self):
        self._win = None
        self._pty = None
        self._q = queue.Queue()
        self._lock = threading.Lock()
        self._typing = threading.Lock()
        self._watch_ev = None
        threading.Thread(target=self._sender, daemon=True).start()

    # ---- settings / environment
    def save(self, txt):
        try:
            json.loads(txt)
            tmp = SETTINGS + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                f.write(txt)
            os.replace(tmp, SETTINGS)
            return True
        except Exception:
            return False  # e.g. read-only folder: the app just runs without saving

    def probe(self, cmd=""):
        log("probe", cmd or "freebuff")
        parts = shlex.split(cmd, posix=not IS_WIN) if cmd else ["freebuff"]
        exe = shutil.which(parts[0]) if parts else None
        return {"found": bool(exe), "path": exe or "", "npm": bool(shutil.which("npm"))}

    def pick(self, title=""):
        try:
            kind = webview.FileDialog.FOLDER if hasattr(webview, "FileDialog") else webview.FOLDER_DIALOG
            r = self._win.create_file_dialog(kind)
            return r[0] if r else ""
        except Exception:
            return "ERR:pick"

    def copy(self, text):
        try:
            return bool(set_clipboard(text)) if IS_WIN else False
        except Exception:
            return False

    def openConsole(self, path, cmd=""):
        """Open Freebuff in a real console window in the project folder (only on request)."""
        if not IS_WIN or not os.path.isdir(path):
            return {"ok": False}
        try:
            subprocess.Popen("cmd.exe /k " + ((cmd or "freebuff").strip()), cwd=path, creationflags=NEW_CONSOLE)
            return {"ok": True}
        except Exception as e:
            return {"ok": False, "err": str(e)}

    # ---- sessions
    def start(self, token, path, cmd, cols, rows):
        log("start session", path)
        if not os.path.isdir(path):
            return {"ok": False, "err": "nodir"}
        return self._spawn(token, (cmd or "freebuff").strip(), path, cols, rows, watch=True)

    def install(self, token, cols, rows):
        return self._spawn(token, "npm install -g freebuff", os.path.expanduser("~"), cols, rows)

    def write(self, data):
        p = self._pty
        if p:
            try:
                p.write(data)
            except Exception:
                pass

    def typeText(self, text, paste=False, enter=True, gap=0):
        """Type text into the session key by key (and optionally press Enter); returns when done. Full-screen
        terminal apps often drop a long multi-character chunk, so this mimics a keyboard."""
        p = self._pty
        if not p:
            return False
        self._type(p, str(text), bool(paste), bool(enter), (gap or 0) / 1000.0)
        return True

    def openUrl(self, url):
        """Open an http(s) link from the chat in the default browser."""
        try:
            if isinstance(url, str) and re.match(r"^https?://", url, re.I):
                webbrowser.open(url)
                return True
        except Exception:
            pass
        return False

    def zoomOk(self):
        # Deliberately does NOT touch the WebView2 control: reading its properties from this worker thread
        # can block the whole window. The real work happens in setZoom, on the UI thread, without waiting for it.
        return bool(IS_WIN)

    def setZoom(self, z):
        """Browser-style zoom of the whole interface (WebView2's own zoom factor). True if it worked."""
        if not IS_WIN:
            return False
        try:
            from System import Func, Type
            form = self._win.native
            done, res = threading.Event(), [False]

            def _z():
                try:
                    form.webview.ZoomFactor = float(z)
                    res[0] = True
                except Exception as e:
                    log("zoom failed:", e)
                finally:
                    done.set()

            form.BeginInvoke(Func[Type](_z))  # asynchronous: this thread can never deadlock the UI thread
            done.wait(2.0)
            log("setZoom", z, res[0])
            return res[0]
        except Exception as e:
            log("setZoom error:", e)
            return False

    def fullscreen(self):
        try:
            self._win.toggle_fullscreen()
        except Exception:
            pass
        return True

    def resize(self, cols, rows):
        p = self._pty
        if p:
            try:
                p.resize(cols, rows)
            except Exception:
                pass

    def stop(self):
        ev = getattr(self, "_watch_ev", None)
        if ev is not None:
            ev.set()
        with self._lock:
            p, self._pty = self._pty, None
        if p:
            p.kill()
        return True

    def _on_drop(self, e):
        # a folder (or a file: its folder) dragged onto the window; pywebview adds the real path
        try:
            paths = []
            for f in (e.get("dataTransfer", {}).get("files") or []):
                q = f.get("pywebviewFullPath")
                if q:
                    paths.append(q if os.path.isdir(q) else os.path.dirname(q))
            if paths:
                self._win.evaluate_js("window.onDropPaths(%s)" % json.dumps(paths))
        except Exception:
            pass

    # ---- internals (underscore = hidden from the page)
    def _pause(self, sec):
        if sec >= 0.01:
            time.sleep(sec)
        else:  # time.sleep can be coarse on older Windows Pythons; spin for the tiny gaps
            end = time.perf_counter() + sec
            while time.perf_counter() < end:
                pass

    def _type(self, p, text, paste, enter, gap=0.0):
        with self._typing:
            try:
                text = text.replace("\r\n", "\n")
                gap = gap or (0.0015 if len(text) > 400 else 0.003)
                if paste:  # one bracketed paste, exactly what Ctrl+V does
                    body = text.replace("\n", "\r")
                    p.write("\x1b[200~")
                    for k in range(0, len(body), 2048):  # one huge write can overflow the pseudo-terminal's input and lose the tail
                        p.write(body[k:k + 2048])
                        self._pause(0.004)
                    p.write("\x1b[201~")
                else:
                    for i, line in enumerate(text.split("\n")):
                        if i:
                            p.write("\x1b\r")  # new line inside the message (Alt+Enter)
                            self._pause(0.01)
                        for ch in line:
                            p.write(ch)
                            self._pause(gap)
                if enter:
                    self._pause(0.15)
                    p.write("\r")
            except Exception:
                pass

    def _spawn(self, token, cmdline, cwd, cols, rows, watch=False):
        self.stop()
        if IS_WIN:
            cmdline = "cmd.exe /d /c " + cmdline  # lets npm's .cmd shims run
        try:
            p = Pty(cmdline, cwd, cols, rows)
        except Exception as e:
            return {"ok": False, "err": str(e)}
        self._pty = p
        ev = threading.Event()
        self._watch_ev = ev
        if watch:
            threading.Thread(target=self._watch, args=(token, cwd, time.time(), ev), daemon=True).start()
        threading.Thread(target=self._pump, args=(token, p, ev), daemon=True).start()
        return {"ok": True}

    def _watch(self, token, path, t0, ev):
        """Poll Freebuff's chat file and push it to the page whenever it changes."""
        last, f = None, None
        def poll():
            nonlocal last, f
            try:
                f = f if f and os.path.isfile(f) else find_chat_file(path, t0)
                if not f:
                    return
                st = os.stat(f)
                sig = (f, st.st_mtime_ns, st.st_size)
                if sig == last:
                    return
                with open(f, "r", encoding="utf-8") as fh:
                    data = json.load(fh)
                last = sig
                self._q.put(["c", token, compact_chat(data)])
            except Exception:
                pass  # half-written or missing right now: try again on the next tick
        while not ev.wait(0.4):
            poll()
        poll()  # one last look after the session ended

    def _pump(self, token, p, ev=None):
        while True:
            s = p.read()
            if s is None:
                break
            if s == "":
                time.sleep(0.01)
                continue
            self._q.put(["d", token, s])
        code = p.wait()
        if ev is not None:
            time.sleep(0.5)
            ev.set()  # triggers the watcher's final read
            time.sleep(0.3)
        self._q.put(["x", token, code])

    def _sender(self):
        # Merge bursts of output into one call into the page (about 80 per second at most).
        while True:
            batch = [self._q.get()]
            time.sleep(0.012)
            while True:
                try:
                    batch.append(self._q.get_nowait())
                except queue.Empty:
                    break
            out = []
            for kind, tok, val in batch:
                if kind == "d" and out and out[-1][0] == "d" and out[-1][1] == tok:
                    out[-1][2] += val
                elif kind == "c":
                    out = [o for o in out if not (o[0] == "c" and o[1] == tok)]
                    out.append([kind, tok, val])
                else:
                    out.append([kind, tok, val])
            for kind, tok, val in out:
                self._js({"d": "onData", "x": "onExit", "c": "onChat"}[kind], tok, val)

    def _js(self, fn, tok, val):
        try:
            self._win.evaluate_js("window.%s(%s,%s)" % (fn, json.dumps(tok), json.dumps(val)))
        except Exception:
            pass
