"""
E.F.B.U. (Easy FreeBuff UI) - a small desktop shell for the Freebuff CLI.

The real `freebuff` runs in a pseudo-terminal (ConPTY on Windows). This file hosts it in a
WebView2 window; the UI in ./ui turns the terminal screen into a chat.

Privacy: this program makes no network requests of its own. The page runs under a CSP that blocks
all of them, fonts and scripts are bundled, and WebView2's profile lives in a temp folder that is
deleted on exit. The only file it ever writes is `EFBU.settings.json` next to the .exe (theme,
accent, language, project list); delete it any time.
"""
import atexit, base64, calendar, codecs, json, os, queue, re, shlex, shutil, subprocess, sys, tempfile, threading, time, webbrowser
import webview
from efbu.common import *
from efbu.api import Api
from efbu.html_build import build_html
from efbu.pty_host import Pty, set_clipboard   # re-exported for the tests
from efbu.chatfile import find_chat_file, compact_chat, freebuff_config_dir, _chat_dir_time   # re-exported for the tests


def main():
    log("start; frozen =", FROZEN)
    st = load_settings()
    bg = {"dark": "#15171C", "light": "#F2F3F6", "glass": "#0E1020"}.get(st.get("theme"), "#15171C")
    profile = tempfile.mkdtemp(prefix="efbu_")  # WebView2 profile: temp only, removed on exit
    atexit.register(shutil.rmtree, profile, True)
    api = Api()
    win = webview.create_window("E.F.B.U.", html=build_html(st), js_api=api, width=1080, height=760,
                                min_size=(640, 560), background_color=bg)
    api._win = win
    win.events.closed += api.stop

    def enable_drop():
        log("page loaded")
        try:
            from webview.dom import DOMEventHandler
            win.dom.document.events.drop += DOMEventHandler(api._on_drop, True, True)
        except Exception:
            pass  # older pywebview: drag and drop is simply unavailable

    win.events.loaded += enable_drop
    icon = next((c for c in (os.path.join(HERE, "assets", "icon.ico"), os.path.join(HERE, "..", "assets", "icon.ico")) if os.path.exists(c)), "")
    kw = {"storage_path": profile, "private_mode": True}
    if icon:
        kw["icon"] = icon
    try:
        log("window created, starting the GUI loop")
        webview.start(**kw)
        log("GUI loop ended")
    except TypeError:
        webview.start()


if __name__ == "__main__":
    main()
