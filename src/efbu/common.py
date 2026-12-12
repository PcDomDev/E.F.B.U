"""Shared constants, logging and the portable settings file (EFBU.settings.json next to the exe)."""
import atexit, base64, calendar, codecs, json, os, queue, re, shlex, shutil, subprocess, sys, tempfile, threading, time, webbrowser

IS_WIN = os.name == "nt"
FROZEN = getattr(sys, "frozen", False)
SRC_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # .../src
HERE = getattr(sys, "_MEIPASS", SRC_DIR)  # bundled resources
HOME_DIR = os.path.dirname(sys.executable) if FROZEN else SRC_DIR
SETTINGS = os.path.join(HOME_DIR, "EFBU.settings.json")
NO_WINDOW, NEW_CONSOLE = 0x08000000, 0x00000010
_T0 = time.time()


def log(*a):
    """Prints a timestamped line. Only visible in the debug build (build.bat debug), which keeps a console."""
    try:
        print("[%6.2fs]" % (time.time() - _T0), *a, flush=True)
    except Exception:
        pass


def load_settings():
    try:
        with open(SETTINGS, "r", encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else {}
    except Exception:
        return {}
