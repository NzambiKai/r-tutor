import {
  APP_VERSION,
  attemptIsCorrect,
  buildReport,
  canonicalSpelling,
  chooseVoice,
  localDate,
  normaliseList,
  pruneLog,
  recordResult,
  selectSession,
  shuffledTiles,
  splitWord,
} from "./srs.js";

const PROGRESS_KEY = "rtutor-progress";
const THEME_KEY = "rtutor-theme";
const BUILD_PAUSE_MS = 400;

const TICK = '<svg class="tick" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true"><path d="M10 25 L20 35 L38 14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter"></path></svg>';

const state = {
  ready: false,
  loadError: false,
  list: emptyList(),
  words: [],
  progress: {},
  attempts: [],
  sessions: [],
  startedAt: 0,
  theme: "auto",
  view: "home",
  session: [],
  index: 0,
  step: "home",
  heard: false,
  tiles: [],
  placed: [],
  buildMisses: 0,
  typeMisses: 0,
  revealWord: false,
  draft: "",
  lastChecked: "",
  stamp: 0,
  confirmReset: false,
  copied: false,
  copyFailed: false,
};

function emptyList() {
  return { version: 0, words: [], patterns: [], all: [] };
}

let activeUtterance = null;

const app = document.getElementById("app");
app.addEventListener("click", onClick);
app.addEventListener("submit", onSubmit);
app.addEventListener("input", onInput);
app.addEventListener("change", onChange);

init();

async function init() {
  state.theme = loadTheme();
  applyTheme(state.theme);
  loadStore();
  primeVoices();
  try {
    const response = await fetch("words.json", { cache: "reload" });
    if (!response.ok) throw new Error("words");
    state.list = normaliseList(await response.json());
    state.words = state.list.all;
  } catch (error) {
    state.list = emptyList();
    state.words = [];
    state.loadError = true;
  }
  state.ready = true;
  render();
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (state.theme === "auto") applyTheme("auto");
  });
  registerServiceWorker();
  window.addEventListener("pagehide", () => {
    if (state.startedAt) endSession();
  });
}

function onClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target || target.disabled) return;
  const action = target.dataset.action;
  if (action === "start") startSession();
  else if (action === "hear") hear();
  else if (action === "next") next();
  else if (action === "stop") stop();
  else if (action === "finish") finishSession();
  else if (action === "tile") placeTile(target.dataset.id);
  else if (action === "slot") removeSlot(target.dataset.index);
  else if (action === "report") openReport();
  else if (action === "send") sendReport();
  else if (action === "back") closeReport();
  else if (action === "reset-ask") {
    state.confirmReset = true;
    render();
  } else if (action === "reset-cancel") {
    state.confirmReset = false;
    render();
  } else if (action === "reset-now") resetProgress();
}

function onSubmit(event) {
  event.preventDefault();
  const input = event.target.querySelector("input");
  checkDraft(input ? input.value : "");
}

function onInput(event) {
  const input = event.target;
  if (input.id !== "spell-input") return;
  const next = canonicalSpelling(input.value);
  if (next === input.value) return;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  input.value = next;
  if (start !== null && end !== null) {
    input.setSelectionRange(Math.min(start, next.length), Math.min(end, next.length));
  }
}

function onChange(event) {
  const input = event.target;
  if (input.name !== "theme") return;
  const value = input.value;
  if (value !== "light" && value !== "dark" && value !== "auto") return;
  state.theme = value;
  try {
    localStorage.setItem(THEME_KEY, value);
  } catch (error) {
    /* private mode */
  }
  applyTheme(value);
}

function startSession() {
  if (!state.words.length) return;
  state.session = selectSession(state.words, state.progress, localDate());
  state.index = 0;
  if (!state.session.length) return;
  state.startedAt = Date.now();
  beginWord();
}

function beginWord() {
  if (state.index >= state.session.length) {
    endSession();
    state.view = "done";
    state.step = "done";
    silence();
    render();
    return;
  }
  state.view = "practice";
  state.step = "listen";
  state.heard = false;
  state.placed = [];
  state.tiles = [];
  state.buildMisses = 0;
  state.typeMisses = 0;
  state.revealWord = false;
  state.draft = "";
  state.lastChecked = "";
  state.stamp += 1;
  render();
  speak(current().word, markHeard);
}

function markHeard() {
  if (state.step !== "listen" || state.heard) return;
  state.heard = true;
  render();
}

function hear() {
  const word = current();
  if (!word) return;
  const firstListen = state.step === "listen" && !state.heard;
  if (state.step === "listen") state.heard = true;
  if (firstListen) render();
  speak(word.word);
}

function next() {
  const word = current();
  if (!word) return;
  if (state.step === "listen") {
    if (!state.heard) return;
    state.step = "look";
    state.stamp += 1;
    silence();
    render();
    return;
  }
  if (state.step === "look") {
    state.step = "make";
    state.tiles = shuffledTiles(word.word);
    state.placed = [];
    state.buildMisses = 0;
    state.revealWord = false;
    state.stamp += 1;
    render();
    return;
  }
  if (state.step === "result") {
    state.index += 1;
    beginWord();
  }
}

function placeTile(id) {
  if (state.step !== "make") return;
  const tileId = Number(id);
  const letters = letterList();
  if (!Number.isInteger(tileId) || tileId < 0 || tileId >= letters.length) return;
  if (state.placed.includes(tileId) || state.placed.length >= letters.length) return;
  state.stamp += 1;
  state.placed.push(tileId);
  if (state.placed.length < letters.length) {
    render();
    return;
  }
  if (placedWord() === current().word) {
    const stamp = state.stamp;
    render();
    window.setTimeout(() => {
      if (state.stamp !== stamp || state.step !== "make") return;
      if (placedWord() !== current().word) return;
      goToType();
    }, BUILD_PAUSE_MS);
    return;
  }
  logAttempt({ word: current().word, step: "build", correct: false, tiles: placedWord() });
  state.buildMisses += 1;
  state.revealWord = state.buildMisses >= 2;
  state.placed = [];
  render();
}

function removeSlot(index) {
  if (state.step !== "make") return;
  const slot = Number(index);
  if (!Number.isInteger(slot) || slot < 0 || slot >= state.placed.length) return;
  state.stamp += 1;
  state.placed.splice(slot, 1);
  render();
}

function goToType() {
  logAttempt({ word: current().word, step: "build", correct: true });
  state.step = "type";
  state.draft = "";
  state.lastChecked = "";
  state.revealWord = false;
  state.stamp += 1;
  render();
  speak(current().word);
}

function checkDraft(value) {
  if (state.step !== "type") return;
  const typed = canonicalSpelling(value);
  state.draft = typed;
  if (!typed) {
    render();
    return;
  }
  if (typed === current().word) {
    finishWord();
    return;
  }
  if (typed === state.lastChecked) return;
  state.lastChecked = typed;
  logAttempt({ word: current().word, step: "type", correct: false, typed });
  state.typeMisses += 1;
  state.revealWord = state.typeMisses >= 2;
  render();
}

function finishWord() {
  if (state.step !== "type") return;
  const word = current();
  state.step = "result";
  const correct = attemptIsCorrect(state.buildMisses, state.typeMisses);
  const today = localDate();
  logAttempt({ word: word.word, step: "type", correct: true });
  logAttempt({ word: word.word, step: "score", correct });
  state.progress[word.word] = recordResult(state.progress[word.word], correct, today);
  saveProgress();
  state.revealWord = false;
  state.stamp += 1;
  render();
}

function stop() {
  endSession();
  silence();
  state.stamp += 1;
  state.view = "home";
  state.session = [];
  state.step = "home";
  render();
}

function finishSession() {
  silence();
  state.view = "home";
  state.session = [];
  state.step = "home";
  render();
}

function openReport() {
  silence();
  state.stamp += 1;
  state.view = "report";
  state.confirmReset = false;
  state.copied = false;
  state.copyFailed = false;
  render();
}

function closeReport() {
  state.view = "home";
  state.confirmReset = false;
  state.copied = false;
  state.copyFailed = false;
  render();
}

async function sendReport() {
  const text = buildReport({
    list: state.list,
    progress: state.progress,
    attempts: state.attempts,
    sessions: state.sessions,
    today: localDate(),
    appVersion: APP_VERSION,
  });
  const showingNotice = state.copied || state.copyFailed;
  state.copied = false;
  state.copyFailed = false;
  if (showingNotice) render();
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
  }
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch (error) {
    copied = false;
  }
  if (!copied) copied = copyWithTextarea(text);
  state.copied = copied;
  state.copyFailed = !copied;
  render();
}

function copyWithTextarea(text) {
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch (error) {
    return false;
  }
}

function resetProgress() {
  state.progress = {};
  state.attempts = [];
  state.sessions = [];
  state.confirmReset = false;
  state.copied = false;
  saveProgress();
  render();
}

function endSession() {
  if (!state.startedAt) return;
  const ms = Date.now() - state.startedAt;
  state.startedAt = 0;
  const today = localDate();
  state.sessions = pruneLog(state.attempts, state.sessions.concat({ date: today, ms }), today).sessions;
  saveProgress();
}

function logAttempt(attempt) {
  const today = localDate();
  const pruned = pruneLog(state.attempts.concat({ ...attempt, date: today }), state.sessions, today);
  state.attempts = pruned.attempts;
  state.sessions = pruned.sessions;
  saveProgress();
}

function render() {
  app.innerHTML = viewHtml();
  updateProgress();
  const live = document.getElementById("live");
  if (live) live.textContent = liveText();
  const input = document.getElementById("spell-input");
  if (!input) return;
  input.addEventListener("focus", () => {
    window.setTimeout(() => input.scrollIntoView({ block: "center", inline: "nearest" }), 150);
  });
  input.focus();
  if (state.typeMisses > 0) input.select();
}

function viewHtml() {
  if (state.view === "practice") return renderPractice();
  if (state.view === "done") return renderDone();
  if (state.view === "report") return renderReport();
  return renderHome();
}

function renderHome() {
  let action = '<button type="button" class="primary" data-action="start">Start</button>';
  let note = "";
  if (!state.ready) {
    action = "";
  } else if (state.loadError) {
    action = "";
    note = '<p class="explain">The word list could not be loaded.</p>';
  } else if (!state.words.length) {
    action = "";
    note = '<p class="explain">No words yet.</p>';
  }
  return `
    <section class="home" data-screen="home">
      <div class="home-main">
        <h1>Spelling</h1>
        ${note}
        ${action}
      </div>
      <footer class="home-foot">
        <button type="button" class="quiet" data-action="report">Weekly report</button>
      </footer>
    </section>`;
}

function renderPractice() {
  const word = current();
  if (!word) return "";
  const prompt = escapeHtml(promptText());
  const showWord = state.step === "look" || state.step === "result" || state.revealWord;
  const showHint = !showWord && word.tricky && (
    (state.step === "make" && state.buildMisses > 0) ||
    (state.step === "type" && state.typeMisses > 0)
  );
  const wordBlock = showWord ? `<p class="word" lang="en-AU">${wordHtml(word.word, word.tricky)}</p>` : "";
  const note = state.step === "look" && word.note ? `<p class="note">${escapeHtml(word.note)}</p>` : "";
  const hint = showHint ? `<p class="hint"><strong class="tricky">${escapeHtml(word.tricky)}</strong></p>` : "";
  return `
    <section class="practice" data-screen="${escapeHtml(state.step)}">
      <button type="button" class="quiet stop" data-action="stop">Stop</button>
      <h1>${prompt}</h1>
      ${wordBlock}
      ${note}
      ${hint}
      ${state.step === "make" ? makeArea(word) : ""}
      ${state.step === "type" ? typeArea() : ""}
      ${stepActions()}
    </section>`;
}

function stepActions() {
  if (state.step === "listen") {
    const nextButton = state.heard
      ? '<button type="button" class="quiet" data-action="next">Next</button>'
      : "";
    return `<div class="actions"><button type="button" class="primary" data-action="hear">Hear it</button>${nextButton}</div>`;
  }
  if (state.step === "look") {
    return `<div class="actions"><button type="button" class="primary" data-action="next">Next</button><button type="button" class="quiet" data-action="hear">Hear it</button></div>`;
  }
  if (state.step === "make") {
    return `<div class="actions"><button type="button" class="quiet" data-action="hear">Hear it</button></div>`;
  }
  if (state.step === "type") {
    return `<div class="actions"><button type="button" class="quiet" data-action="hear">Hear it</button></div>`;
  }
  if (state.step === "result") {
    return `<div class="actions"><button type="button" class="primary" data-action="next">Next</button></div>`;
  }
  return "";
}

function makeArea(word) {
  const letters = Array.from(word.word);
  const slots = letters.map((_, index) => {
    const id = state.placed[index];
    if (id === undefined) return '<span class="slot"></span>';
    const letter = escapeHtml(letters[id]);
    return `<button type="button" class="slot" data-action="slot" data-index="${index}" aria-label="Remove ${letter}">${letter}</button>`;
  }).join("");
  const tiles = state.tiles.map((tile) => {
    const used = state.placed.includes(tile.id);
    return `<button type="button" class="tile" data-action="tile" data-id="${tile.id}" ${used ? "disabled" : ""}>${escapeHtml(tile.letter)}</button>`;
  }).join("");
  return `<div class="make"><div class="slots">${slots}</div><div class="tiles">${tiles}</div></div>`;
}

function typeArea() {
  return `
    <form class="spell-form">
      <input id="spell-input" type="text" lang="en-AU" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" aria-label="Spell the word" data-1p-ignore="true" data-lpignore="true" value="${escapeHtml(state.draft)}">
      <button type="submit" class="primary">Check</button>
    </form>`;
}

function renderDone() {
  return `
    <section class="practice done" data-screen="done">
      ${TICK}
      <h1>Done</h1>
      <button type="button" class="primary" data-action="finish">Finish</button>
    </section>`;
}

function renderReport() {
  const notice = state.copied
    ? '<p class="copied" role="status">Copied</p>'
    : (state.copyFailed ? '<p class="copied" role="status">Could not copy</p>' : "");
  return `
    <section class="report" data-screen="report">
      <button type="button" class="quiet back" data-action="back">Back</button>
      <div class="report-main">
        <h1>Weekly report</h1>
        <button type="button" class="primary" data-action="send">Send report</button>
        ${notice}
        <fieldset class="appearance appearance-small">
          <legend>Appearance</legend>
          <div class="choices">${themeChoices()}</div>
        </fieldset>
        ${resetBlock()}
      </div>
    </section>`;
}

function themeChoices() {
  return ["light", "dark", "auto"].map((value) => {
    const label = value.charAt(0).toUpperCase() + value.slice(1);
    const checked = state.theme === value ? "checked" : "";
    return `<label class="choice"><input type="radio" name="theme" value="${value}" ${checked}>${label}</label>`;
  }).join("");
}

function resetBlock() {
  if (!state.confirmReset) {
    return '<button type="button" class="quiet" data-action="reset-ask">Reset progress</button>';
  }
  return `
    <div class="reset">
      <p class="explain">This clears practice on this iPad.</p>
      <button type="button" class="primary" data-action="reset-now">Reset</button>
      <button type="button" class="quiet" data-action="reset-cancel">Keep progress</button>
    </div>`;
}

function promptText() {
  if (state.step === "result") return "That's it";
  if (state.step === "make" && state.buildMisses > 0) return "Try again";
  if (state.step === "type" && state.typeMisses > 0) return "Try again";
  if (state.step === "listen") return "Listen";
  if (state.step === "look") return "Look";
  if (state.step === "make") return "Make it";
  if (state.step === "type") return "Type it";
  return "";
}

function liveText() {
  if (state.view === "home") return "Spelling";
  if (state.view === "report") return "Weekly report";
  if (state.view === "done") return "Done";
  const word = current();
  const prompt = promptText();
  if (!word) return prompt;
  if (state.step === "look" || state.step === "result" || state.revealWord) return `${prompt}. ${word.word}`;
  const hinting = (state.step === "make" && state.buildMisses > 0) || (state.step === "type" && state.typeMisses > 0);
  if (hinting && word.tricky) return `${prompt}. ${word.tricky}`;
  return prompt;
}

function current() {
  return state.session[state.index] || null;
}

function letterList() {
  const word = current();
  return word ? Array.from(word.word) : [];
}

function placedWord() {
  const letters = letterList();
  return state.placed.map((id) => letters[id]).join("");
}

function wordHtml(word, tricky) {
  const parts = splitWord(word, tricky);
  if (!parts.mark) return escapeHtml(parts.before);
  return `${escapeHtml(parts.before)}<strong class="tricky">${escapeHtml(parts.mark)}</strong>${escapeHtml(parts.after)}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function updateProgress() {
  const bar = document.getElementById("progress");
  const fill = document.getElementById("progress-fill");
  const active = state.view === "practice" || state.view === "done";
  bar.hidden = !active;
  const fraction = progressFraction();
  const percent = Math.round(fraction * 100);
  fill.style.width = `${percent}%`;
  bar.setAttribute("aria-valuenow", String(percent));
}

function progressFraction() {
  const total = state.session.length;
  if (!total) return 0;
  if (state.view === "done") return 1;
  const partial = { listen: 0.1, look: 0.35, make: 0.6, type: 0.8, result: 1 };
  const step = partial[state.step] || 0;
  return Math.min(1, (state.index + step) / total);
}

function loadTheme() {
  try {
    const value = localStorage.getItem(THEME_KEY);
    if (value === "light" || value === "dark" || value === "auto") return value;
  } catch (error) {
    /* private mode */
  }
  return "auto";
}

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === "light" || theme === "dark") root.setAttribute("data-theme", theme);
  else root.removeAttribute("data-theme");
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme !== "light" && systemDark);
  const background = dark ? "#1A1A1A" : "#FAFAF7";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", background);
  const bar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (bar) bar.setAttribute("content", dark ? "black" : "default");
}

function loadStore() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "");
    const words = parsed && parsed.words && typeof parsed.words === "object" ? parsed.words : {};
    const pruned = pruneLog(parsed && parsed.attempts, parsed && parsed.sessions, localDate());
    state.progress = words;
    state.attempts = pruned.attempts;
    state.sessions = pruned.sessions;
    return;
  } catch (error) {
    /* private mode or bad data */
  }
  state.progress = {};
  state.attempts = [];
  state.sessions = [];
}

function saveProgress() {
  try {
    const pruned = pruneLog(state.attempts, state.sessions, localDate());
    state.attempts = pruned.attempts;
    state.sessions = pruned.sessions;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({
      v: 2,
      words: state.progress,
      attempts: state.attempts,
      sessions: state.sessions,
    }));
  } catch (error) {
    /* private mode */
  }
}

function silence() {
  if (window.speechSynthesis) window.speechSynthesis.cancel();
}

function speak(text, onstart) {
  const synth = window.speechSynthesis;
  if (!synth || !text) return;
  try {
    const utterance = new SpeechSynthesisUtterance(text);
    activeUtterance = utterance;
    const voice = chooseVoice(synth.getVoices());
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = "en-AU";
    }
    utterance.rate = 0.8;
    utterance.onerror = () => {};
    if (onstart) utterance.onstart = onstart;
    // Called in the same turn as a tap so iPad Safari is allowed to speak.
    synth.cancel();
    synth.resume();
    synth.speak(utterance);
  } catch (error) {
    /* speech is optional */
  }
}

function primeVoices() {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const refresh = () => synth.getVoices();
  refresh();
  if (typeof synth.addEventListener === "function") synth.addEventListener("voiceschanged", refresh);
  else synth.onvoiceschanged = refresh;
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (location.protocol !== "http:" && location.protocol !== "https:") return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
