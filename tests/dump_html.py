"""Builds the inlined HTML to tests/.built.html so tests/ui.smoke.js can load it."""
import os, sys, types
sys.modules["webview"] = types.ModuleType("webview")
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))
import app
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".built.html")
open(out, "w", encoding="utf-8").write(app.build_html({"theme": "glass", "lang": "ru", "projects": [{"path": "C:\\Dev\\game", "name": "game", "last": 1}]}))
print("wrote", out)
