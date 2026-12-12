"use strict";
/* E.F.B.U. module 00-core: constants, i18n texts (T), settings and shared state. Loaded in file-name order; modules share one global scope. */
/* E.F.B.U. UI logic. Talks to the Python side only through window.pywebview.api. */
const AUTHOR = "PcDomDev";
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const ic = (n, c) => `<svg class="i ${c || ""}"><use href="#i-${n}"/></svg>`;
const ACCENTS = ["#7C9CFF", "#5EC6B8", "#8BD17C", "#F2C14E", "#F28B6D", "#E77FB1", "#B08CFF", "#4FB3FF"];
const DEF = { theme: "dark", accent: "#7C9CFF", lang: "auto", sounds: true, font: 15, cmd: "", filters: "", volume: 90, zoom: 1, keysBtns: false, openThoughts: false, sendMode: "enter", projects: [] };
const T = {
ru: {projects:"Проекты",projectsSub:"Выбери папку проекта и нажми «Начать»",openFolder:"Открыть папку",start:"Начать",open:"Открыть",
 running:"Работает",starting:"Запуск…",ended:"Завершено",stop:"Остановить",back:"Назад",close:"Закрыть",send:"Отправить",
 missing:"Freebuff не найден",install:"Установить",installing:"Установка Freebuff",needNpm:"Нужен Node.js, чтобы установить через npm. Либо укажи команду в настройках.",
 missSub:"Установи его или укажи команду в настройках",empty:"Здесь появятся твои проекты",composerPh:"Напиши задачу для Freebuff…",
 liveSub:"Сеанс идёт",sessEnded:"Сеанс завершён",stoppedT:"Остановлено",exitCode:"Код выхода: {c}",noDir:"Папка недоступна",noApi:"Нет связи с приложением",
 instDone:"Freebuff установлен",instFail:"Установка не удалась",restart:"Заново",
 swapT:"Завершить текущий сеанс?",swapX:"Чтобы открыть другой проект, нужно завершить «{n}».",swapGo:"Завершить и открыть",cancel:"Отмена",ok:"Понятно",
 remove:"Убрать из списка",settings:"Настройки",tabLook:"Вид",tabAbout:"О приложении",theme:"Тема",dark:"Тёмная",light:"Светлая",glass:"Стекло",accent:"Акцентный цвет",
 language:"Язык",auto:"Как в системе",sounds:"Звуки",soundsSub:"Тихие щелчки и сигналы",cmd:"Команда запуска",cmdHint:"По умолчанию: freebuff",found2:"Найден: {p}",fontSize:"Размер шрифта консоли",
 keyEsc:"Отправить Esc",keyCtrlC:"Отправить Ctrl+C",pickErr:"Не удалось выбрать папку",
 chat:"Чат",console:"Консоль",model:"Модель",newChat:"Новый чат",openConsole:"В консоль",modelTip:"Выбрать модель",newChatTip:"Начать новый чат",extTip:"Открыть Freebuff в окне консоли",
 modelToast:"Выбери модель в списке Freebuff",consoleOpened:"Консоль открыта",consoleErr:"Не удалось открыть консоль",
 copy:"Копировать",copied:"Скопировано",fbLoading:"Freebuff загружается… ввод откроется, когда он будет готов",fbLoadingSlow:"Freebuff всё ещё не готов. Если он чего-то просит, загляни во вкладку «Консоль»",gateNote:"Freebuff ждёт: Enter · {a}",sendSoon:"Отправится сразу, как только Freebuff освободится",raw:"Оригинал",steps:"Шаги ({n})",worked:"Работал {s}",thinking:"Думает…",writing:"Пишет…",
 askAbout:"Спросить об этом",emptyT:"Спроси Freebuff",emptyS:"Проект: {n}",emptyHint:"Если Freebuff просит войти или что-то выбрать, открой вкладку «Консоль».",
 noAnswer:"Не удалось найти ответ на экране. Посмотри вкладку «Консоль» или «Оригинал».",noAnchor:"Не нашёл твоё сообщение на экране, текст может быть неполным.",scrollDown:"Вниз",
 madeBy:"Сделал",pressEnter:"Нажать Enter",stopTip:"Остановить Freebuff (Esc)",stopFirst:"Freebuff работает. Нажми «Стоп» или дождись конца.",stopping:"Останавливаю…",modelBusy:"Пока Freebuff работает, модель менять нельзя",cmdSent:"Команда отправлена. Результат смотри во вкладке «Консоль»",queued:"В очереди: Freebuff получит это, когда закончит текущий ответ",zoomFail:"Масштаб не сработал. Попробуй Ctrl + колесо ещё раз.",tabChat:"Чат",volume:"Громкость звуков",zoom:"Масштаб интерфейса",reset:"Сбросить",zoomHint:"Ctrl + колесо мыши, Ctrl + «+» / «−», Ctrl + 0",openThoughts:"Раскрывать мысли и шаги",keysBtns:"Кнопки Esc и Ctrl+C у поля ввода",keysBtnsSub:"Нужны редко: отправляют эти клавиши в Freebuff",sendKey:"Отправка сообщения",ranN:"Выполнено шагов: {n}",linkFail:"Не удалось открыть ссылку",process:"Мысли и шаги ({n})",askSubmit:"Отправить ответы",askSkip:"Пропустить",customAns:"Свой вариант…",askReading:"Читаю вопросы Freebuff…",askSending:"Отправляю ответы…",askFail:"Не получилось отправить ответы. Ответь во вкладке «Консоль».",modelsT:"Выбери модель",modelsLoading:"Читаю список из Freebuff…",modelsSub:"Список берётся прямо из Freebuff",modelsFail:"Не получилось прочитать список. Выбери модель во вкладке «Консоль».",paidPlan:"Платный тариф",modelChanged:"Модель: {n}",modelFailed:"Не удалось выбрать модель",modelNow:"Сейчас: {n}. Нажми, чтобы сменить",busy:"Подожди секунду…",noSubmit:"Текст набран, но Freebuff не отправил его. Нажми Enter во вкладке «Консоль».",thoughts:"Мысли",working:"Работает…",askT:"Freebuff задаёт вопрос",askGo:"Ответить в консоли",noDelivery:"Freebuff не принял сообщение. Попробуй набрать его во вкладке «Консоль» и напиши мне, что там видно.",fullscreenTip:"На весь экран (F11)",dropT:"Отпусти папку здесь",dropS:"Она откроется как проект",bridgeT:"Нет связи с ядром приложения",bridgeX:"Кнопки, которым нужен Python (папки, запуск), не отвечают. Открой приложение через EFBU.exe, а не как обычную страницу.",modelCmd:"Команда выбора модели",modelCmdHint:"Не используется: список моделей читается из Freebuff.",
 filters:"Скрывать строки (регулярные выражения)",filtersHint:"По одной на строку. Для рекламы и служебного текста; к встроенным правилам добавляются.",dump:"Скопировать дамп экрана",dumpDone:"Дамп скопирован",
 aboutText:"Оболочка для Freebuff CLI. Настоящий Freebuff работает внутри, а приложение разбирает его экран в чат. Разбор эвристический: если что-то выглядит странно, есть вкладка «Консоль».",
 privacy:"Приложение ничего никуда не отправляет. Сам Freebuff подключается к своим серверам, это его работа."},
en: {projects:"Projects",projectsSub:"Pick a project folder and press Start",openFolder:"Open folder",start:"Start",open:"Open",
 running:"Running",starting:"Starting…",ended:"Ended",stop:"Stop",back:"Back",close:"Close",send:"Send",
 missing:"Freebuff not found",install:"Install",installing:"Installing Freebuff",needNpm:"Node.js is needed to install with npm. Or set the command in Settings.",
 missSub:"Install it, or set the command in Settings",empty:"Your projects will appear here",composerPh:"Tell Freebuff what to do…",
 liveSub:"Session in progress",sessEnded:"Session ended",stoppedT:"Stopped",exitCode:"Exit code: {c}",noDir:"Folder is unavailable",noApi:"No connection to the app",
 instDone:"Freebuff installed",instFail:"Installation failed",restart:"Restart",
 swapT:"End the current session?",swapX:"Opening another project will end “{n}”.",swapGo:"End and open",cancel:"Cancel",ok:"Got it",
 remove:"Remove from list",settings:"Settings",tabLook:"Look",tabAbout:"About",theme:"Theme",dark:"Dark",light:"Light",glass:"Glass",accent:"Accent color",
 language:"Language",auto:"System",sounds:"Sounds",soundsSub:"Soft clicks and chimes",cmd:"Launch command",cmdHint:"Defaults to: freebuff",found2:"Found: {p}",fontSize:"Console font size",
 keyEsc:"Send Esc",keyCtrlC:"Send Ctrl+C",pickErr:"Couldn't pick the folder",
 chat:"Chat",console:"Console",model:"Model",newChat:"New chat",openConsole:"To console",modelTip:"Choose a model",newChatTip:"Start a new chat",extTip:"Open Freebuff in a console window",
 modelToast:"Pick the model in the Freebuff list",consoleOpened:"Console opened",consoleErr:"Couldn't open the console",
 copy:"Copy",copied:"Copied",fbLoading:"Freebuff is loading… the input unlocks when it is ready",fbLoadingSlow:"Freebuff is not ready yet. Check the Console tab if it asks for something",gateNote:"Freebuff is waiting: Enter · {a}",sendSoon:"Will be sent as soon as Freebuff is free",raw:"Original",steps:"Steps ({n})",worked:"Worked {s}",thinking:"Thinking…",writing:"Writing…",
 askAbout:"Ask about this",emptyT:"Ask Freebuff",emptyS:"Project: {n}",emptyHint:"If Freebuff asks you to log in or choose something, open the Console tab.",
 noAnswer:"Couldn't find an answer on the screen. Check the Console tab or Original.",noAnchor:"Couldn't find your message on the screen, so the text may be incomplete.",scrollDown:"Down",
 madeBy:"Made by",pressEnter:"Press Enter",stopTip:"Stop Freebuff (Esc)",stopFirst:"Freebuff is working. Press Stop or wait for it to finish.",stopping:"Stopping…",modelBusy:"The model cannot be changed while Freebuff works",cmdSent:"Command sent. See the Console tab for the result",queued:"Queued: Freebuff gets it when the current answer is done",zoomFail:"Zoom did not work. Try Ctrl + wheel again.",tabChat:"Chat",volume:"Sound volume",zoom:"Interface zoom",reset:"Reset",zoomHint:"Ctrl + mouse wheel, Ctrl + / -, Ctrl + 0",openThoughts:"Open thoughts and steps",keysBtns:"Esc and Ctrl+C buttons by the input",keysBtnsSub:"Rarely needed: they send those keys to Freebuff",sendKey:"Send message with",ranN:"Ran {n} steps",linkFail:"Couldn't open the link",process:"Thoughts & steps ({n})",askSubmit:"Send answers",askSkip:"Skip",customAns:"Your own answer…",askReading:"Reading Freebuff's questions…",askSending:"Sending answers…",askFail:"Couldn't send the answers. Answer in the Console tab.",modelsT:"Choose a model",modelsLoading:"Reading the list from Freebuff…",modelsSub:"The list comes straight from Freebuff",modelsFail:"Couldn't read the list. Pick the model in the Console tab.",paidPlan:"Paid plan",modelChanged:"Model: {n}",modelFailed:"Couldn't change the model",modelNow:"Now: {n}. Click to change",busy:"One moment…",noSubmit:"The text is typed but Freebuff did not send it. Press Enter in the Console tab.",thoughts:"Thoughts",working:"Working…",askT:"Freebuff is asking",askGo:"Answer in Console",noDelivery:"Freebuff did not accept the message. Try typing it in the Console tab and tell me what you see.",fullscreenTip:"Fullscreen (F11)",dropT:"Drop the folder here",dropS:"It will open as a project",bridgeT:"No connection to the app core",bridgeX:"Buttons that need Python (folders, launching) are not answering. Open the app through EFBU.exe, not as a plain web page.",modelCmd:"Model command",modelCmdHint:"What the Model button sends to Freebuff. Defaults to /model.",
 filters:"Hide lines matching (regular expressions)",filtersHint:"One per line. For ads and status text; added to the built-in rules.",dump:"Copy screen dump",dumpDone:"Dump copied",
 aboutText:"A shell for the Freebuff CLI. The real Freebuff runs inside, and the app parses its screen into a chat. Parsing is heuristic: if something looks off, the Console tab shows the real thing.",
 privacy:"This app sends nothing anywhere. Freebuff itself connects to its own servers; that is its job."}
};

/* state */
let set = Object.assign({}, DEF, window.__S || {});
if (!Array.isArray(set.projects)) set.projects = [];
let lang = "en", nav = "home", view = "chat", sess = null, tokenSeq = 0, info = { found: true, npm: true, path: "" };
let term, fit, rf = 0, sampleT = 0;
const seen = new Set();
const bridgeOK = () => !!(window.pywebview && window.pywebview.api && typeof window.pywebview.api.probe === "function");
const api = () => bridgeOK() ? window.pywebview.api : new Proxy({}, { get: () => async () => ({ ok: false, err: "noApi" }) });
window.addEventListener("unhandledrejection", (e) => toast("Error: " + ((e.reason && e.reason.message) || e.reason)));
window.addEventListener("error", (e) => toast("Error: " + e.message));
const tr = (k, v) => { let s = (T[lang][k] ?? T.en[k] ?? k); if (v) for (const x in v) s = s.replace("{" + x + "}", v[x]); return s; };
const base = (p) => String(p).split(/[\\/]/).filter(Boolean).pop() || p;
let pt = 0; const persist = () => { clearTimeout(pt); pt = setTimeout(() => api().save(JSON.stringify(set)), 250); };
const canType = () => !!sess && sess.state !== "ended";
let tt = 0;
function toast(msg) { const e = $("#toast"); e.textContent = msg; e.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => e.classList.remove("on"), 2200); }
async function copyText(text) {
  let ok = false;
  try { ok = (await api().copy(text)) === true; } catch (e) {}
  if (!ok) { try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {} }
  if (!ok) { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { ok = document.execCommand("copy"); } catch (e) {} t.remove(); }
  return ok;
}
