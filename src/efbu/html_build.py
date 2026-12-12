"""Inlines the UI (index.html, css, the js/ modules, vendor libs, fonts) into one HTML string."""
import atexit, base64, calendar, codecs, json, os, queue, re, shlex, shutil, subprocess, sys, tempfile, threading, time, webbrowser
from .common import *


def _read(*parts, binary=False):
    with open(os.path.join(HERE, *parts), "rb" if binary else "r", **({} if binary else {"encoding": "utf-8"})) as f:
        return f.read()


def build_html(settings):
    """Inline every asset into one HTML string so nothing is loaded from disk or network."""
    ui = lambda *p, **k: _read("ui", *p, **k)
    fonts = ""
    faces = (
        ("Nunito", "nunito-latin", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"),
        ("Nunito", "nunito-cyrillic", "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116"),
        ("JetBrains Mono", "jbmono-latin", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"),
        ("JetBrains Mono", "jbmono-cyrillic", "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116"),
    )
    for family, f, rng in faces:
        b64 = base64.b64encode(ui("fonts", f + ".woff2", binary=True)).decode()
        fonts += ('@font-face{font-family:"%s";src:url(data:font/woff2;base64,%s) format("woff2");'
                  'font-weight:100 900;font-display:block;unicode-range:%s}\n') % (family, b64, rng)
    safe = json.dumps(settings).replace("</", "<\\/")
    theme = settings.get("theme") if settings.get("theme") in ("dark", "light", "glass") else "dark"
    h = ui("index.html")
    for marker, text in (
        ("/*FONTS*/", fonts), ("/*XTERMCSS*/", ui("vendor", "xterm.css")), ("/*STYLE*/", ui("style.css")),
        ("/*XTERMJS*/", ui("vendor", "xterm.js")), ("/*FITJS*/", ui("vendor", "addon-fit.js")),
        ("/*PARSERJS*/", ui("parser.js")), ("/*DRIVEJS*/", ui("drive.js").replace("require(\"./parser.js\")", "root.EFBU_Parser")), ("/*SETTINGS*/", "window.__S=%s;" % safe),
    ):
        h = h.replace(marker, text, 1)  # one replace each: the injected text may mention the markers
    # the app itself: every ui/js/NN-name.js file is one module, loaded in file-name order (each in its own <script>)
    names = sorted(f for f in os.listdir(os.path.join(HERE, "ui", "js")) if f.endswith(".js"))
    mods = "".join('<script data-m="%s">%s</script>\n' % (n[:-3], ui("js", n).replace("</script", "<\\/script")) for n in names)
    h = h.replace("<script>/*APPJS*/</script>", mods, 1)
    return h.replace('data-theme="dark"', 'data-theme="%s"' % theme, 1)
