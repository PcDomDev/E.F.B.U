"""Freebuff's own chat files: where they live, how to find the current one, and a compact form for the page."""
import atexit, base64, calendar, codecs, json, os, queue, re, shlex, shutil, subprocess, sys, tempfile, threading, time, webbrowser
from .common import *


CHAT_DIR_RE = re.compile(r"^(\d{4})-(\d\d)-(\d\d)T(\d\d)-(\d\d)-(\d\d)(?:\.(\d+))?Z$")
HIDDEN_TOOLS = {"end_turn", "set_output", "set_messages", "add_message", "task_completed"}


def freebuff_config_dir():
    d = os.environ.get("FREEBUFF_CONFIG_DIR")
    if d and os.path.isabs(d):
        return d
    return os.path.join(os.path.expanduser("~"), ".config", "manicode")


def _chat_dir_time(name):
    m = CHAT_DIR_RE.match(name)
    if not m:
        return None
    y, mo, d, h, mi, se, ms = m.groups()
    return calendar.timegm((int(y), int(mo), int(d), int(h), int(mi), int(se))) + (float("0." + ms) if ms else 0.0)


def _short(v, n=90):
    s = " ".join(str(v).split())
    return s if len(s) <= n else s[: n - 1] + "…"


def _tool_summary(name, inp):
    inp = inp if isinstance(inp, dict) else {}
    first = lambda *keys: next((inp[k] for k in keys if inp.get(k)), None)
    if name in ("read_files", "read_file"):
        paths = inp.get("paths") or ([inp["path"]] if inp.get("path") else [])
        return "Read " + ", ".join(_short(x, 60) for x in paths[:3]) + (" …" if len(paths) > 3 else "")
    if name in ("write_file", "str_replace", "propose_write_file", "propose_str_replace", "apply_patch", "edit_file"):
        return "Edit " + _short(first("path", "file_path") or "")
    if name == "run_terminal_command":
        return "Run: " + _short(first("command") or "")
    if name == "code_search":
        return "Search: " + _short(first("pattern", "query") or "")
    if name == "spawn_agents":
        return "Started agents"
    extra = first("path", "pattern", "query", "command", "prompt", "url")
    return name.replace("_", " ") + (": " + _short(extra) if extra else "")


def _compact_blocks(blocks, content, depth=0):
    out = []
    for b in blocks or []:
        if not isinstance(b, dict):
            continue
        t = b.get("type")
        if t == "text":
            txt = b.get("content") or ""
            if txt.strip():
                out.append({"k": "think" if b.get("textType") == "reasoning" else "text", "text": txt})
        elif t == "tool":
            name = b.get("toolName") or ""
            if name == "suggest_followups":
                fl = (b.get("input") or {}).get("followups") if isinstance(b.get("input"), dict) else None
                items = [{"l": _short(f.get("label") or f.get("prompt") or "", 80), "p": f.get("prompt") or ""} for f in (fl or []) if isinstance(f, dict) and isinstance(f.get("prompt"), str)]
                if items:
                    out.append({"k": "followups", "items": items[:6]})
            elif name not in HIDDEN_TOOLS:
                o = b.get("output")
                out.append({"k": "tool", "sum": _tool_summary(name, b.get("input")), "out": (o[:1200] + ("…" if len(o) > 1200 else "")) if isinstance(o, str) and o.strip() else ""})
        elif t == "agent":
            sub = [x for x in _compact_blocks(b.get("blocks"), "", depth + 1) if x["k"] == "tool"] if depth < 2 else []
            out.append({"k": "agent", "name": b.get("agentName") or b.get("agentType") or "agent", "status": b.get("status"), "sub": [x["sum"] for x in sub][:12]})
        elif t == "ask-user":
            qs = [{"q": _short(q.get("question", ""), 300), "multi": bool(q.get("multiSelect")),
                   "opts": [{"l": _short(o.get("label", ""), 100), "d": _short(o.get("description", ""), 160)} for o in (q.get("options") or []) if isinstance(o, dict)][:12]}
                  for q in (b.get("questions") or []) if isinstance(q, dict)]
            ans = [{"i": a.get("questionIndex"), "sel": a.get("selectedOption"), "sels": a.get("selectedOptions"), "other": a.get("otherText")} for a in (b.get("answers") or []) if isinstance(a, dict)]
            out.append({"k": "ask", "qs": qs, "ans": ans, "skipped": bool(b.get("skipped")), "done": bool(ans or b.get("skipped"))})
        elif t == "plan" and (b.get("content") or "").strip():
            out.append({"k": "text", "text": b["content"]})
        # image / html / mode-divider / sponsored-proposal blocks are not conversation: skipped
    if not out and content and content.strip():
        out.append({"k": "text", "text": content})
    return out


def compact_chat(msgs):
    out = []
    for m in msgs if isinstance(msgs, list) else []:
        if not isinstance(m, dict):
            continue
        v = m.get("variant")
        item = {"id": str(m.get("id")), "v": v, "ts": m.get("timestamp"), "done": m.get("isComplete"), "time": m.get("completionTime")}
        if v == "user":
            item["text"] = m.get("content") or ""
        elif v == "ai":
            item["blocks"] = _compact_blocks(m.get("blocks"), m.get("content"))
        elif v == "error":
            item["err"] = m.get("userError") or m.get("content") or "Error"
        else:
            continue  # sub-agent messages: their work is summarised inside the main AI message
        out.append(item)
    return out


def find_chat_file(project_path, t0):
    """The chat file of the session that started at time t0 (the earliest chat dir created since then)."""
    projects = os.path.join(freebuff_config_dir(), "projects")
    first = os.path.basename(os.path.normpath(project_path or ""))
    try:
        names = [first] + [n for n in os.listdir(projects) if n != first]
    except OSError:
        return None
    for proj in names:
        chats = os.path.join(projects, proj, "chats")
        try:
            dirs = sorted((_chat_dir_time(n), n) for n in os.listdir(chats) if _chat_dir_time(n) is not None)
        except OSError:
            continue
        for ts, n in dirs:
            if ts >= t0 - 3:
                f = os.path.join(chats, n, "chat-messages.json")
                if os.path.isfile(f):
                    return f
    return None
