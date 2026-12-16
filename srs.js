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

export function chooseVoice(voices) {
  const list = Array.isArray(voices) ? voices : [];
  const lang = (voice) => String(voice.lang || "").toLowerCase().replaceAll("_", "-");
  const find = (prefix) => list.find((voice) => lang(voice).startsWith(prefix));
  return find("en-au") || find("en-gb") || find("en-") || find("en") || null;
}

export function normaliseList(data) {
  const items = [];
  const seen = new Set();
  const add = (word, tricky, note) => {
    const clean = String(word || "").trim().toLowerCase();
    const mark = String(tricky || "").trim().toLowerCase();
    if (!clean || /\s/.test(clean) || seen.has(clean)) return;
    seen.add(clean);
    items.push({ word: clean, tricky: mark, note: String(note || "").trim() });
  };
  for (const entry of (data && data.words) || []) {
    add(entry.word, entry.tricky, entry.note);
  }
  for (const pattern of (data && data.patterns) || []) {
    for (const word of pattern.words || []) {
      add(word, pattern.tricky, pattern.note);
    }
  }
  return items;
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
