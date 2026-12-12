"""Builds demo/EFBU-demo.html: the real UI and parser with a fake Freebuff, runnable in any browser."""
import os, sys, types, time
sys.modules["webview"] = types.ModuleType("webview")
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, os.path.join(root, "src"))
import app
now = int(time.time() * 1000)
demo = {"theme": "dark", "projects": [{"path": "C:\\Projects\\demo-game", "name": "demo-game", "last": now},
                                      {"path": "C:\\Dev\\pygame-engine", "name": "pygame-engine", "last": now - 86400000},
                                      {"path": "D:\\Work\\site-redesign", "name": "site-redesign", "last": now - 3 * 86400000},
                                      {"path": "C:\\Users\\me\\Desktop\\notes-app", "name": "notes-app", "last": now - 9 * 86400000}]}
h = app.build_html(demo).replace("<title>E.F.B.U.</title>", "<title>E.F.B.U. demo</title>", 1)
mock = open(os.path.join(root, "demo", "mock.js"), encoding="utf-8").read() + "\n" + open(os.path.join(root, "demo", "bridge.js"), encoding="utf-8").read()
i = h.index("<script data-m=")  # the first app module: the fake bridge has to exist before it runs
h = h[:i] + "<script>" + mock + "</script>\n" + h[i:]
out = os.path.join(root, "demo", "EFBU-demo.html")
open(out, "w", encoding="utf-8").write(h)
print("wrote", out, len(h) // 1024, "KB")
