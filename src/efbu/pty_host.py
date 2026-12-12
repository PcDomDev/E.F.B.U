"""The child process in a pseudo-terminal (ConPTY via pywinpty on Windows) and the clipboard helper."""
import atexit, base64, calendar, codecs, json, os, queue, re, shlex, shutil, subprocess, sys, tempfile, threading, time, webbrowser
from .common import *


class Pty:
    """One child process attached to a pseudo-terminal (ConPTY on Windows, pty elsewhere)."""

    def __init__(self, cmdline, cwd, cols, rows):
        if IS_WIN:
            from winpty import PtyProcess
            self.p = PtyProcess.spawn(cmdline, cwd=cwd, dimensions=(rows, cols))
        else:
            import pty
            argv = shlex.split(cmdline)
            pid, fd = pty.fork()
            if pid == 0:
                try:
                    os.chdir(cwd)
                    os.environ["TERM"] = "xterm-256color"
                    os.execvp(argv[0], argv)
                finally:
                    os._exit(127)
            self.pid, self.fd = pid, fd
            self.dec = codecs.getincrementaldecoder("utf-8")("replace")
            self.resize(cols, rows)

    def read(self):
        """Next chunk of output, "" if nothing yet, None when the process is gone."""
        if IS_WIN:
            try:
                s = self.p.read(65536)
            except EOFError:
                return None
            except Exception:
                return None if not self.p.isalive() else ""
            if s == "" and not self.p.isalive():
                return None
            return s
        try:
            b = os.read(self.fd, 65536)
        except OSError:
            return None
        return self.dec.decode(b) if b else None

    def write(self, data):
        if IS_WIN:
            self.p.write(data)
        else:
            os.write(self.fd, data.encode("utf-8"))

    def resize(self, cols, rows):
        cols, rows = max(int(cols), 2), max(int(rows), 2)
        if IS_WIN:
            self.p.setwinsize(rows, cols)
        else:
            import fcntl, struct, termios
            fcntl.ioctl(self.fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))

    def kill(self):
        try:
            if IS_WIN:
                subprocess.run(["taskkill", "/PID", str(self.p.pid), "/T", "/F"], capture_output=True, creationflags=NO_WINDOW)
                try:
                    self.p.close(force=True)
                except Exception:
                    pass
            else:
                import signal
                os.kill(self.pid, signal.SIGHUP)
        except Exception:
            pass

    def wait(self):
        if IS_WIN:
            while self.p.isalive():
                time.sleep(0.05)
            return self.p.exitstatus
        try:
            _, st = os.waitpid(self.pid, 0)
            os.close(self.fd)
            return os.waitstatus_to_exitcode(st) if hasattr(os, "waitstatus_to_exitcode") else st
        except Exception:
            return None


def set_clipboard(text):
    """Put text on the Windows clipboard (no subprocess, no network)."""
    import ctypes
    from ctypes import wintypes
    u, k = ctypes.windll.user32, ctypes.windll.kernel32
    u.OpenClipboard.argtypes = [wintypes.HWND]
    k.GlobalAlloc.restype = wintypes.HGLOBAL
    k.GlobalLock.restype = ctypes.c_void_p
    k.GlobalLock.argtypes = [wintypes.HGLOBAL]
    k.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
    u.SetClipboardData.argtypes = [wintypes.UINT, wintypes.HANDLE]
    data = (text + "\0").encode("utf-16-le")
    for _ in range(10):
        if u.OpenClipboard(None):
            break
        time.sleep(0.03)
    else:
        return False
    try:
        u.EmptyClipboard()
        h = k.GlobalAlloc(0x0042, len(data))  # GMEM_MOVEABLE | GMEM_ZEROINIT
        ptr = k.GlobalLock(h)
        ctypes.memmove(ptr, data, len(data))
        k.GlobalUnlock(h)
        u.SetClipboardData(13, h)  # CF_UNICODETEXT
        return True
    finally:
        u.CloseClipboard()


# ---- Freebuff's own chat store -------------------------------------------------------------------
# Freebuff saves every conversation as structured JSON:
#   <config>/projects/<project folder name>/chats/<ISO time>/chat-messages.json   (an array of messages)
# Reasoning, tool calls and answers are separate typed blocks there, so reading it is exact, unlike
# scraping the terminal. The file is written atomically, we only ever read it.
