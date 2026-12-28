// Practice schedule. A word is mastered after it is right on 3 separate days.

export const SESSION_LIMIT = 6;
export const EXTRA_LIMIT = 4;
export const MASTERED_DAYS = 3;
export const MASTERED_GAP = 7;

export function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function daysBetween(from, to) {
  const parse = (iso) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!match) return null;
    return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  };
  const start = parse(from);
  const end = parse(to);
  if (start === null || end === null) return 0;
  return Math.max(0, Math.round((end - start) / 86400000));
}

export const SPEECH_RATE = 0.8;
export const SPEECH_SLOW_RATE = 0.6;
export const SPEECH_PITCH = 1;

const NOVELTY_VOICES = [
  "albert", "bad news", "bells", "boing", "bubbles", "cellos", "good news", "jester",
  "organ", "superstar", "trinoids", "whisper", "wobble", "zarvox", "bahh", "fred",
  "junior", "ralph",
];

function voiceLang(voice) {
  return String((voice && voice.lang) || "").toLowerCase().replaceAll("_", "-");
}

function langRank(lang) {
  if (lang.startsWith("en-au")) return 0;
  if (lang.startsWith("en-gb")) return 1;
  if (lang.startsWith("en-us")) return 2;
  if (lang === "en" || lang.startsWith("en-")) return 3;
  return 4;
}

function isNoveltyVoice(voice) {
  const name = String((voice && voice.name) || "").toLowerCase().trim();
  return NOVELTY_VOICES.some((item) => name === item || name.startsWith(`${item} `));
}

function isClearVoice(voice) {
  const blob = `${(voice && voice.name) || ""} ${(voice && voice.voiceURI) || ""}`.toLowerCase();
  return blob.includes("premium") || blob.includes("enhanced") || blob.includes("siri");
}

export function rankVoices(voices) {
  const list = (Array.isArray(voices) ? voices : []).filter((voice) => voice && langRank(voiceLang(voice)) < 4);
  return list
    .map((voice, index) => ({ voice, index }))
    .sort((a, b) => {
      const novelty = Number(isNoveltyVoice(a.voice)) - Number(isNoveltyVoice(b.voice));
      if (novelty) return novelty;
      const lang = langRank(voiceLang(a.voice)) - langRank(voiceLang(b.voice));
      if (lang) return lang;
      const clear = Number(isClearVoice(b.voice)) - Number(isClearVoice(a.voice));
      if (clear) return clear;
      return a.index - b.index;
    })
    .map((item) => item.voice);
}

export function chooseVoice(voices) {
  return rankVoices(voices)[0] || null;
}

export const SYSTEM_VOICE_ID = "system:en-AU";
export const SYSTEM_VOICE_LANG = "en-AU";

export function voiceKey(voice) {
  if (!voice) return "";
  return voice.voiceURI || `${voice.name || ""}|${voice.lang || ""}`;
}

export function resolveSpeechVoice(savedId, voices) {
  if (savedId === SYSTEM_VOICE_ID) {
    return { voice: null, lang: SYSTEM_VOICE_LANG, system: true };
  }
  const ranked = rankVoices(voices);
  const saved = savedId ? ranked.find((voice) => voiceKey(voice) === savedId) : null;
  const voice = saved || ranked[0] || null;
  return {
    voice,
    lang: (voice && voice.lang) || SYSTEM_VOICE_LANG,
    system: false,
  };
}

export function speechParts(word, sentence, full) {
  const spelling = String(word || "").trim();
  if (!spelling) return [];
  if (!full) return [spelling];
  const line = String(sentence || "").trim();
  if (!line) return [`${spelling}.`];
  const phrase = /[.!?]$/.test(line) ? line : `${line}.`;
  return [`${spelling}.`, phrase, `${spelling}.`];
}

export function canonicalSpelling(value) {
  return String(value || "")
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .toLowerCase()
    .trim();
}

export function normaliseList(data) {
  const seen = new Set();
  const add = (word, tricky, note, sentence) => {
    const clean = canonicalSpelling(word);
    const mark = canonicalSpelling(tricky);
    if (!clean || /\s/.test(clean) || seen.has(clean)) return null;
    seen.add(clean);
    const hint = String(note || "").trim();
    const spoken = String(sentence || "").trim() || hint;
    return { word: clean, tricky: mark, note: hint, sentence: spoken };
  };
  const words = [];
  for (const entry of (data && data.words) || []) {
    const item = add(entry.word, entry.tricky, entry.note, entry.sentence);
    if (item) words.push(item);
  }
  const patterns = [];
  for (const pattern of (data && data.patterns) || []) {
    const group = [];
    for (const word of pattern.words || []) {
      const entry = typeof word === "string" ? { word } : (word || {});
      const item = add(entry.word, entry.tricky || pattern.tricky, pattern.note, entry.sentence);
      if (item) group.push(item);
    }
    if (group.length) {
      patterns.push({
        note: String((pattern && pattern.note) || "").trim(),
        tricky: String((pattern && pattern.tricky) || "").trim().toLowerCase(),
        words: group,
      });
    }
  }
  const version = Number(data && data.version);
  return {
    version: Number.isFinite(version) && version > 0 ? version : 0,
    words,
    patterns,
    all: words.concat(patterns.flatMap((pattern) => pattern.words)),
  };
}

export function splitWord(word, tricky) {
  const index = tricky ? word.indexOf(tricky) : -1;
  if (index < 0) return { before: word, mark: "", after: "" };
  return {
    before: word.slice(0, index),
    mark: word.slice(index, index + tricky.length),
    after: word.slice(index + tricky.length),
  };
}

export function isMastered(entry) {
  return !!entry && Array.isArray(entry.correctDates) && entry.correctDates.length >= MASTERED_DAYS;
}

export function wordStatus(entry) {
  if (!entry || !entry.lastDate) return "Not yet";
  const days = Array.isArray(entry.correctDates) ? entry.correctDates.length : 0;
  const missed = entry.lastResult === "wrong";
  if (days >= MASTERED_DAYS) return missed ? "Mastered, last try missed" : "Mastered";
  if (days === 0) return "Last try missed";
  return missed ? `${days} of 3 days, last try missed` : `${days} of 3 days`;
}

export function recordResult(entry, correct, today) {
  const previous = entry && Array.isArray(entry.correctDates) ? entry.correctDates : [];
  const correctDates = correct
    ? (previous.includes(today) ? previous.slice() : previous.concat(today))
    : previous.filter((day) => day !== today);
  const wrongStreak = correct ? 0 : ((entry && entry.wrongStreak) || 0) + 1;
  return {
    correctDates,
    lastResult: correct ? "right" : "wrong",
    lastDate: today,
    wrongStreak,
  };
}

// The covered spelling has to be right on the first try. Seeing the whole
// word again during the tile step (two misses) does not count.
export function attemptIsCorrect(buildMisses, typeMisses) {
  return buildMisses < 2 && typeMisses === 0;
}

function classify(entry, today) {
  if (!entry || !entry.lastDate) return { group: 1, score: 0, days: 99, due: true };
  const days = daysBetween(entry.lastDate, today);
  if (entry.lastDate === today && entry.lastResult === "right") {
    return { group: 4, score: 0, days, due: false };
  }
  if (entry.lastResult === "wrong") {
    return { group: 0, score: entry.wrongStreak || 1, days, due: true };
  }
  if (isMastered(entry)) {
    return { group: days >= MASTERED_GAP ? 3 : 4, score: days, days, due: days >= MASTERED_GAP };
  }
  return { group: 2, score: days, days, due: true };
}

export function selectSession(words, progress, today, limit = SESSION_LIMIT) {
  const due = [];
  const waiting = [];
  words.forEach((word, index) => {
    const entry = (progress && progress[word.word]) || null;
    const rank = classify(entry, today);
    const item = { word, index, entry, ...rank };
    if (rank.due) due.push(item);
    else waiting.push(item);
  });
  due.sort((a, b) => a.group - b.group || b.score - a.score || a.index - b.index);
  if (due.length > 0) return due.slice(0, limit).map((item) => item.word);
  waiting.sort((a, b) => {
    const aToday = a.entry && a.entry.lastDate === today ? 1 : 0;
    const bToday = b.entry && b.entry.lastDate === today ? 1 : 0;
    return aToday - bToday || b.days - a.days || a.index - b.index;
  });
  return waiting.slice(0, Math.min(EXTRA_LIMIT, waiting.length)).map((item) => item.word);
}

export const APP_VERSION = "1";
export const HISTORY_DAYS = 56;
export const REPORT_DAYS = 7;

export function shiftDate(iso, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() + days);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function reportStatus(entry) {
  if (!entry || !entry.lastDate) return "new";
  return isMastered(entry) ? "mastered" : "learning";
}

function cleanText(value) {
  return String(value || "").toLowerCase().replace(/[|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

export function sanitiseAttempt(item) {
  if (!item || typeof item.word !== "string") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date || "")) return null;
  if (item.step !== "build" && item.step !== "type" && item.step !== "score") return null;
  const attempt = {
    date: item.date,
    word: item.word,
    step: item.step,
    correct: !!item.correct,
  };
  if (item.step === "type" && !item.correct) {
    const typed = cleanText(item.typed);
    if (typed) attempt.typed = typed;
  }
  if (item.step === "build" && !item.correct) {
    const tiles = cleanText(item.tiles);
    if (tiles) attempt.tiles = tiles;
  }
  return attempt;
}

export function pruneLog(attempts, sessions, today) {
  const keep = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date || "") && daysBetween(date, today) <= HISTORY_DAYS;
  return {
    attempts: (attempts || []).map(sanitiseAttempt).filter((item) => item && keep(item.date)),
    sessions: (sessions || []).filter((item) => item && keep(item.date)).map((item) => ({
      date: item.date,
      ms: Math.max(0, Math.round(Number(item.ms) || 0)),
    })),
  };
}

function wordLine(word, progress, weekAttempts) {
  const entry = progress && progress[word.word];
  const mine = weekAttempts.filter((item) => item.word === word.word);
  const scores = mine.filter((item) => item.step === "score");
  const correct = scores.filter((item) => item.correct).length;
  const wrongs = mine
    .filter((item) => item.step === "type" && !item.correct && item.typed)
    .map((item) => item.typed);
  const daysCorrect = entry && Array.isArray(entry.correctDates) ? entry.correctDates.length : 0;
  const base = `${word.word} | ${reportStatus(entry)} | ${correct}/${scores.length} | ${daysCorrect}`;
  if (mine.length === 0) return `${base} | not practised`;
  return wrongs.length ? `${base} | ${wrongs.join(", ")}` : `${base} |`;
}

export function buildReport({ list, progress, attempts, sessions, today, appVersion = APP_VERSION }) {
  const safeList = list && list.all ? list : { version: 0, words: [], patterns: [], all: [] };
  const weekStart = shiftDate(today, -(REPORT_DAYS - 1));
  const inWeek = (date) => date >= weekStart && date <= today;
  const weekAttempts = (attempts || []).map(sanitiseAttempt).filter((item) => item && inWeek(item.date));
  const weekSessions = (sessions || []).filter((item) => item && inWeek(item.date));
  const daySet = new Set();
  const sessionCounts = new Map();
  let totalMs = 0;
  for (const session of weekSessions) {
    daySet.add(session.date);
    sessionCounts.set(session.date, (sessionCounts.get(session.date) || 0) + 1);
    totalMs += Math.max(0, Math.round(Number(session.ms) || 0));
  }
  for (const attempt of weekAttempts) daySet.add(attempt.date);
  const days = [...daySet].sort();
  for (const date of days) {
    if (!sessionCounts.has(date)) sessionCounts.set(date, 1);
  }
  const minutes = totalMs <= 0 ? 0 : Math.max(1, Math.round(totalMs / 60000));
  const lines = [
    "r-tutor weekly report",
    `app version ${appVersion}`,
    `list version ${safeList.version || 0}`,
    `range ${weekStart} to ${today}`,
    `days practised ${days.length}`,
    `sessions ${days.length ? days.map((date) => `${date}:${sessionCounts.get(date)}`).join(" ") : "none"}`,
    `time ${minutes}m`,
    "",
    "words",
    ...safeList.words.map((word) => wordLine(word, progress, weekAttempts)),
  ];
  for (const pattern of safeList.patterns) {
    lines.push("");
    lines.push(pattern.note || pattern.tricky || "pattern");
    for (const word of pattern.words) lines.push(wordLine(word, progress, weekAttempts));
  }
  return `${lines.join("\n")}\n`;
}

export function shuffledTiles(word, random = Math.random) {
  const tiles = Array.from(word, (letter, id) => ({ id, letter }));
  for (let index = tiles.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = tiles[index];
    tiles[index] = tiles[swap];
    tiles[swap] = current;
  }
  const unchanged = tiles.every((tile, index) => tile.id === index);
  if (unchanged && tiles.length > 1) {
    const first = tiles[0];
    tiles[0] = tiles[1];
    tiles[1] = first;
  }
  return tiles;
}
