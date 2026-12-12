# E.F.B.U.

**Easy FreeBuff UI**: a small desktop shell for the [Freebuff](https://www.npmjs.com/package/freebuff) CLI.
Pick a project folder, press Start, and talk to Freebuff in a chat instead of a console.
Made by PcDomDev.

- Project list with a folder picker, a Start button, and a check that Freebuff is installed (one-click `npm i -g freebuff`)
- **Chat view**: your messages, Freebuff's answers (code blocks, lists, collapsible steps), how long it worked, copy buttons, an "Original" toggle per answer
- Select any text in the chat and press **Ask about this** to quote it into your next message
- **New chat**, **Model** and **To console** buttons (the last one opens Freebuff in a real console window in the project folder)
- **Console view**: the real Freebuff screen, always one click away
- Themes (dark by default, light, glass), accent colour picker, English / Russian (follows the system by default), soft sounds
- Drag a folder onto the window to open it as a project; mouse back/forward buttons (and Alt+Left/Right) close settings first, then move between screens
- Claude-style work group (one collapsed "Ran N steps" header over a card of thoughts and steps), clickable links, copy buttons on both sides
- Interface zoom (Ctrl + mouse wheel, Ctrl + / - / 0, or a slider) and a free console font size; optional Esc / Ctrl+C buttons; Enter or Ctrl+Enter to send; sound volume
- F11 for fullscreen; soft keyboard-style interface sounds (can be turned off)
- One portable `EFBU.exe`

## Build the .exe (Windows)

Needs Python 3.9+ and the WebView2 runtime (already part of Windows 10/11).

```
build.bat
```

The result is `dist\EFBU.exe`. Double-clicking `build.bat` works too (the window stays open at the end). Pushing this repo to GitHub also builds it for you: the *build* workflow runs the tests, builds the exe and attaches it as an artifact (and to a release, when you publish one).

If the app ever hangs or misbehaves, `build.bat debug` builds `dist\EFBU-debug.exe`: the same app with a console that prints a timestamped log, so you can see where it is stuck.

Run from source instead: `pip install -r requirements.txt` then `python src/app.py`.

## Try the UI without Windows or Freebuff

`python demo/build_demo.py` writes `demo/EFBU-demo.html`: the real interface and parser talking to a fake Freebuff (no AI, no network). Open it in any browser.

## How it works

Freebuff has no headless or JSON mode, only a full-screen terminal UI. So the app runs the real `freebuff` in a pseudo-terminal (ConPTY via `pywinpty`) and shows it in an `xterm.js` terminal (the Console view). The chat is built from two sources:

1. **Freebuff's own chat file (exact).** Freebuff saves every conversation as structured JSON in `~/.config/manicode/projects/<folder name>/chats/<time>/chat-messages.json` (or under `FREEBUFF_CONFIG_DIR`). The app finds the chat of the session it started, reads it (read-only, the file is written atomically) and renders messages, reasoning (collapsible "Thoughts"), tool steps (collapsible), the answer as markdown, and Freebuff's own "worked 45s" time. Ads, banners and the clock live on the terminal screen, not in that file, so they never reach the chat. Freebuff saves roughly every 5 seconds while it works and once more when the turn ends, so long answers appear in steps.
2. **The screen (fallback).** If the chat file cannot be found, `src/ui/parser.js` rebuilds the answer from the emulated terminal screen (scroll detection, box and chrome removal, ad filters). It is heuristic; **Settings -> Freebuff -> Hide lines matching** takes your own regular expressions, and **Copy screen dump** copies what the parser sees for bug reports.

Freebuff's input hint tells whether it is working ("Add to the current task" while it runs, "Enter a coding task" when idle); the app uses it as the source of truth: while Freebuff works the Send button becomes **Stop** (sends Esc), sending and the model list are blocked, and an idle Freebuff ends the spinner even if the chat file never marked the answer complete. Typing `/` in the input opens a command palette: `/model` opens the model list here, `/new` starts a new chat, other commands are sent to Freebuff and the Console opens. Freebuff's follow-up suggestions (`suggest_followups`) become buttons under the last answer. The hint is recognised by its tail (a cursor can cover its first letter), and leaving "idle" has to last 1.2 s before it counts, so redraws and blinking cannot make the input or the clock flicker. **Until the hint is on the screen (Freebuff is still loading, logging in, or asking for something) the input box and the Model button are locked** with a note, so nothing can be typed into a Freebuff that cannot read it; after 20 s the note points to the Console tab.

Answers keep the order Freebuff produced them, like a Claude chat: a run of thoughts and tool steps is one collapsible group (open while it is the latest thing, closed once text follows), and the text stays visible where it was written, so the next group starts below it. While Freebuff works you see a status line with a timer; it disappears when the answer is complete, and a finished answer that Freebuff never flagged as complete stops its clock by itself (once nothing on the screen or in the chat file moves).

**Operating Freebuff's own screens (`src/ui/drive.js`).** These are read from the terminal screen and driven with key presses, following Freebuff's open-source key handling:

- **Sending:** Freebuff turns on terminal focus reports and ignores typed keys (but not pastes) once the terminal says it lost focus, so the app never forwards focus reports (a "focused" report would switch on a blinking cursor and make the screen flicker); it sends "focused" only as a recovery when typed text did not arrive. After typing, the text must replace Freebuff's idle hint; if it does not, it is typed once more, and if it still does not arrive the message is reported as not delivered (Enter is never pressed on an empty box) and the text returns to the input. Slash commands wait for the "/" to arrive before typing the rest, so `/history` can no longer turn into `history`. Short text is typed key by key and long text goes in as one bracketed paste (like Ctrl+V, written in 2 KB pieces so nothing is lost); the app waits until Freebuff is loaded and its screen is quiet, presses Enter, and presses it again if the text is still in the box. If Freebuff does not react at all, the text goes back into the input and the chat says so (with a **Press Enter** button). If you press Send while the app is still busy with the previous message, it is sent by itself right after. If Freebuff shows its own confirmation screen (`Enter: confirm and send`, `retry`, `take over`), the chat shows a note with a **Press Enter** button instead of pretending the message was processed.
- **Questions (`ask_user`):** when Freebuff opens its questionnaire, the chat shows it as a form (single choice, multiple choice, your own text). The app first steps through the questions to read all options, returns to question 1, and on **Send answers** presses the keys that select them and submits.
- **Model:** the **Model** button opens Freebuff's `/model` list. Freebuff's footer line (`Model - folder - /model to change`) is one big button, so the app first sends a mouse click on it (no typing, no slash menu). If mouse reports are off or the click does nothing, it types `/` (a pause for Freebuff's slash menu), then `model` slowly, presses Tab (or types a space) to close the menu, and presses Enter **only when the input box really shows `/model`** (Enter inside an open menu would run whatever is highlighted, which can be a sponsored entry). Failed attempts are wiped and retyped slower. If the list is already open it is just read. The list is read by stepping through every card; picking one moves the selection, presses Enter and checks Freebuff's footer. The button shows the current model.

A message typed while Freebuff is still answering is queued (or added to the running task) by Freebuff itself, so it is only processed after the current step or answer; the chat shows it with a "Queued" badge until Freebuff takes it.

Limits: the chat follows the chat folder Freebuff created for the session, so typing `/new` inside the Console tab starts a conversation the Chat tab does not follow (use **New chat**). Reasoning effort (Freebuff's Tab key) is not exposed. These screen-driven features were verified against real screen dumps and a simulator of Freebuff's key handling (`tests/sim.js`), not against every Freebuff version; if Freebuff changes its screens, they degrade to "use the Console tab" messages. **New chat** restarts Freebuff in the same folder. Chats are not copied anywhere by this app.

## Privacy and portability

- The app only reads Freebuff's chat files described above (never writes them) and makes no network requests: the page runs under a Content-Security-Policy that blocks all of them (`connect-src 'none'`, no remote scripts, fonts or images), and fonts and scripts are bundled. The policy has to allow `'unsafe-eval'` because pywebview builds its Python bridge with `new Function`; without it every button that talks to Python silently stops working. Freebuff itself talks to its own servers, that is its job.
- Nothing is written to AppData. The WebView2 profile lives in a temp folder that is deleted on exit; a PyInstaller one-file exe also unpacks itself to a temp folder while it runs.
- The only file it creates is `EFBU.settings.json` next to the exe (theme, accent, language, project list). Delete it any time. If the folder is read-only, the app just runs without saving.
- WebView2 is Microsoft's Edge runtime, so Windows' own diagnostic-data setting applies to it.

## Layout

```
src/app.py          entry point: window + startup
src/efbu/           Python modules: common (paths, portable settings), pty_host (pseudo-terminal, clipboard), chatfile (Freebuff chat files),
                    api (what the page calls: sessions, typing, zoom, drop), html_build (inlines the UI into one page)
demo/               fake Freebuff + bridge for the browser demo
src/ui/             index.html, style.css, parser.js (screen fallback), drive.js (questionnaire, model list, input box), vendor/, fonts/
src/ui/js/          the app itself as modules, loaded in file-name order (each is its own <script>; drop a new NN-name.js in to add one):
                    00-core texts/state, 10-theme, 20-shell terminal/nav/home, 30-chat-model, 40-chat-ask, 50-chat-render (composer gate),
                    60-chat-send, 70-chat-live (sampling, timers), 80-models (model picker), 90-session (composer, sessions), 95-wiring (toolbar, boot)
assets/icon.*       the F icon
tests/              parser tests (real terminal emulator), real-screen fixtures, a simulated Freebuff (tests/sim.js), UI tests; run with: npm install && npm test
build.bat           one-file build;  .github/workflows/build.yml does the same on GitHub
```

## Third-party

[xterm.js](https://github.com/xtermjs/xterm.js) (MIT), [Nunito](https://fonts.google.com/specimen/Nunito) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (SIL OFL 1.1), [pywebview](https://pywebview.flowrl.com/) (BSD-3), [pywinpty](https://github.com/andfoy/pywinpty) (MIT). E.F.B.U. is MIT licensed (see `LICENSE`) and is not affiliated with Freebuff / Codebuff.
