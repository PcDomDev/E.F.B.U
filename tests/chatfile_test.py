"""Reads a fake Freebuff chat store (same layout as the real one) through the app's own code."""
import json, os, sys, tempfile, time, types, threading, datetime
sys.modules["webview"] = types.ModuleType("webview")
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))
import app

cfg = tempfile.mkdtemp()
os.environ["FREEBUFF_CONFIG_DIR"] = cfg
proj = os.path.join(tempfile.mkdtemp(), "my-game"); os.makedirs(proj)
t0 = time.time()
iso = datetime.datetime.fromtimestamp(t0 + 1, datetime.timezone.utc).strftime("%Y-%m-%dT%H-%M-%S.%f")[:-3] + "Z"
old = os.path.join(cfg, "projects", "my-game", "chats", "2020-01-01T00-00-00.000Z"); os.makedirs(old)
json.dump([{"id": "x", "variant": "user", "content": "OLD CHAT"}], open(os.path.join(old, "chat-messages.json"), "w"))
chat = os.path.join(cfg, "projects", "my-game", "chats", iso); os.makedirs(chat)

msgs = [
  {"id": "u1", "variant": "user", "content": "explain main.py", "timestamp": "2026-11-28T10:00:00Z"},
  {"id": "a1", "variant": "ai", "content": "", "timestamp": "2026-11-28T10:00:01Z", "isComplete": True, "completionTime": "1m 30s", "credits": 3,
   "blocks": [
     {"type": "text", "textType": "reasoning", "content": "The user wants an explanation, let me read the file."},
     {"type": "tool", "toolCallId": "t1", "toolName": "read_files", "input": {"paths": ["main.py", "util.py"]}, "output": "..."},
     {"type": "tool", "toolCallId": "t2", "toolName": "end_turn", "input": {}},
     {"type": "agent", "agentId": "g", "agentName": "File Picker", "agentType": "x", "content": "", "status": "complete", "blocks": [{"type": "tool", "toolCallId": "z", "toolName": "code_search", "input": {"pattern": "def main"}}]},
     {"type": "sponsored-proposal", "proposal": {}},
     {"type": "text", "content": "main.py starts the **game loop**.\n\n```python\nrun()\n```"},
     {"type": "tool", "toolCallId": "f", "toolName": "suggest_followups", "input": {"followups": [{"prompt": "Run the tests", "label": "Tests"}, {"prompt": "Build the demo"}]}, "output": "Followups suggested!"},
     {"type": "ask-user", "toolCallId": "q", "questions": [{"question": "Which file next?", "multiSelect": True, "options": [{"label": "util.py", "description": "helpers"}, {"label": "engine.py"}]}]},
   ]},
  {"id": "s1", "variant": "agent", "content": "sub agent chatter"},
]
json.dump(msgs, open(os.path.join(chat, "chat-messages.json"), "w"))

got = []
class W:
    def evaluate_js(self, code): got.append(code)
api = app.Api(); api._win = W()
ev = threading.Event()
th = threading.Thread(target=api._watch, args=(7, proj, t0, ev), daemon=True); th.start()
time.sleep(1.2); ev.set(); th.join(2)
time.sleep(0.2)
assert got and got[-1].startswith("window.onChat(7,"), got
payload = json.loads(got[-1][len("window.onChat(7,"):-1])
assert "OLD CHAT" not in json.dumps(payload), "picked the old chat"
assert [m["v"] for m in payload] == ["user", "ai"], [m["v"] for m in payload]
ai = payload[1]
kinds = [b["k"] for b in ai["blocks"]]
assert kinds == ["think", "tool", "agent", "text", "followups", "ask"], kinds
assert ai["blocks"][4]["items"] == [{"l": "Tests", "p": "Run the tests"}, {"l": "Build the demo", "p": "Build the demo"}], ai["blocks"][4]
assert ai["blocks"][1]["sum"] == "Read main.py, util.py" and ai["blocks"][2]["sub"] == ["Search: def main"], ai["blocks"]
assert ai["time"] == "1m 30s" and ai["done"] is True
ask = ai["blocks"][5]
assert ask["qs"][0]["multi"] is True and ask["qs"][0]["opts"][0] == {"l": "util.py", "d": "helpers"} and ask["done"] is False, ask
print("chat file reader ok:", kinds, ai["blocks"][1]["sum"])
