import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  attemptIsCorrect,
  chooseVoice,
  daysBetween,
  isMastered,
  localDate,
  normaliseList,
  recordResult,
  selectSession,
  shuffledTiles,
  splitWord,
  wordStatus,
} from "../srs.js";

const list = normaliseList({
  words: [
    { word: "they", tricky: "ey" },
    { word: "other", tricky: "o" },
    { word: "water", tricky: "a" },
    { word: "could", tricky: "oul" },
    { word: "would", tricky: "oul" },
    { word: "should", tricky: "oul" },
    { word: "these", tricky: "ese" },
  ],
});

test("normaliseList lowercases, drops blanks, and keeps file order", () => {
  const words = normaliseList({
    words: [
      { word: " They ", tricky: "EY", note: "  " },
      { word: " ", tricky: "a" },
      { word: "ice cream", tricky: "i" },
      { word: "Question", tricky: "que", note: "own note" },
    ],
    patterns: [
      { note: "-tion says shun", tricky: "tion", words: ["question", "station"] },
      { note: "-ture says cher", tricky: "ture", words: ["picture"] },
    ],
  });
  assert.deepEqual(words.map((word) => word.word), ["they", "question", "station", "picture"]);
  assert.equal(words[0].tricky, "ey");
  assert.equal(words[0].note, "");
  assert.equal(words[1].tricky, "que");
  assert.equal(words[1].note, "own note");
  assert.equal(words[2].tricky, "tion");
  assert.equal(words[2].note, "-tion says shun");
  assert.deepEqual(normaliseList(null), []);
});

test("splitWord marks the first tricky run", () => {
  assert.deepEqual(splitWord("they", "ey"), { before: "th", mark: "ey", after: "" });
  assert.deepEqual(splitWord("other", "o"), { before: "", mark: "o", after: "ther" });
  assert.deepEqual(splitWord("could", "oul"), { before: "c", mark: "oul", after: "d" });
  assert.deepEqual(splitWord("called", "ll"), { before: "ca", mark: "ll", after: "ed" });
  assert.deepEqual(splitWord("water", "zz"), { before: "water", mark: "", after: "" });
});

test("chooseVoice prefers Australian, then British", () => {
  const voices = [
    { lang: "en-US", name: "Samantha" },
    { lang: "en_GB", name: "Daniel" },
    { lang: "en-AU", name: "Karen" },
  ];
  assert.equal(chooseVoice(voices).name, "Karen");
  assert.equal(chooseVoice(voices.filter((voice) => voice.name !== "Karen")).name, "Daniel");
  assert.equal(chooseVoice(voices.filter((voice) => voice.name === "Samantha")).name, "Samantha");
  assert.equal(chooseVoice([]), null);
});

test("local dates and gaps", () => {
  assert.equal(localDate(new Date(2026, 11, 16)), "2026-12-16");
  assert.equal(daysBetween("2026-12-16", "2026-12-23"), 7);
  assert.equal(daysBetween("2026-12-23", "2026-12-16"), 0);
  assert.equal(daysBetween("bad", "2026-12-16"), 0);
});

test("three separate days master a word, and a miss drops today only", () => {
  let entry = recordResult(null, true, "2026-12-16");
  const firstDates = entry.correctDates;
  entry = recordResult(entry, true, "2026-12-16");
  assert.deepEqual(entry.correctDates, ["2026-12-16"]);
  assert.deepEqual(firstDates, ["2026-12-16"]);
  entry = recordResult(entry, false, "2026-12-16");
  assert.deepEqual(entry.correctDates, []);
  assert.equal(entry.wrongStreak, 1);
  assert.equal(wordStatus(entry), "Last try missed");
  entry = recordResult(entry, true, "2026-12-17");
  assert.equal(entry.wrongStreak, 0);
  assert.equal(wordStatus(entry), "1 of 3 days");
  entry = recordResult(entry, true, "2026-12-18");
  entry = recordResult(entry, false, "2026-12-19");
  assert.equal(wordStatus(entry), "2 of 3 days, last try missed");
  entry = recordResult(entry, true, "2026-12-19");
  entry = recordResult(entry, true, "2026-12-20");
  assert.equal(isMastered(entry), true);
  assert.equal(wordStatus(entry), "Mastered");
  entry = recordResult(entry, false, "2026-12-21");
  assert.equal(isMastered(entry), true);
  assert.equal(wordStatus(entry), "Mastered, last try missed");
  assert.equal(wordStatus(null), "Not yet");
});

test("a correct day needs a first-try spelling and no full reveal", () => {
  assert.equal(attemptIsCorrect(0, 0), true);
  assert.equal(attemptIsCorrect(1, 0), true);
  assert.equal(attemptIsCorrect(2, 0), false);
  assert.equal(attemptIsCorrect(0, 1), false);
});

test("sessions favour misses, then new words, and stay short", () => {
  const names = (words) => words.map((word) => word.word);
  assert.deepEqual(names(selectSession(list, {}, "2026-12-16")), [
    "they", "other", "water", "could", "would", "should",
  ]);

  const missed = {
    they: { correctDates: [], lastResult: "wrong", lastDate: "2026-12-15", wrongStreak: 1 },
    other: { correctDates: [], lastResult: "wrong", lastDate: "2026-12-15", wrongStreak: 3 },
  };
  assert.deepEqual(names(selectSession(list, missed, "2026-12-16", 2)), ["other", "they"]);

  const learning = {
    they: { correctDates: ["2026-12-15"], lastResult: "right", lastDate: "2026-12-15", wrongStreak: 0 },
  };
  assert.deepEqual(names(selectSession(list, learning, "2026-12-16")), [
    "other", "water", "could", "would", "should", "these",
  ]);

  const doneToday = {
    they: { correctDates: [], lastResult: "wrong", lastDate: "2026-12-16", wrongStreak: 1 },
    other: { correctDates: ["2026-12-16"], lastResult: "right", lastDate: "2026-12-16", wrongStreak: 0 },
  };
  assert.deepEqual(names(selectSession(list.slice(0, 2), doneToday, "2026-12-16")), ["they"]);
});

test("mastered words wait, then a short review is still offered", () => {
  const names = (words) => words.map((word) => word.word);
  const mastered = {
    they: {
      correctDates: ["2026-12-01", "2026-12-05", "2026-12-10"],
      lastResult: "right",
      lastDate: "2026-12-14",
      wrongStreak: 0,
    },
  };
  const withNew = selectSession(list, mastered, "2026-12-16");
  assert.equal(withNew.some((word) => word.word === "they"), false);

  assert.equal(selectSession([list[0]], mastered, "2026-12-20").length, 1);
  assert.equal(selectSession([list[0]], mastered, "2026-12-21")[0].word, "they");

  const allToday = {};
  for (const word of list) {
    allToday[word.word] = {
      correctDates: ["2026-12-16"],
      lastResult: "right",
      lastDate: "2026-12-16",
      wrongStreak: 0,
    };
  }
  assert.deepEqual(names(selectSession(list, allToday, "2026-12-16")), [
    "they", "other", "water", "could",
  ]);

  const mixed = {
    they: {
      correctDates: ["2026-12-01", "2026-12-02", "2026-12-03"],
      lastResult: "right",
      lastDate: "2026-12-16",
      wrongStreak: 0,
    },
    other: {
      correctDates: ["2026-12-01", "2026-12-02", "2026-12-03"],
      lastResult: "right",
      lastDate: "2026-12-10",
      wrongStreak: 0,
    },
  };
  assert.deepEqual(names(selectSession(list.slice(0, 2), mixed, "2026-12-16")), ["other", "they"]);
});

test("the shipped list matches the v1 words and patterns", () => {
  const data = JSON.parse(readFileSync(new URL("../words.json", import.meta.url), "utf8"));
  const words = normaliseList(data);
  assert.deepEqual(
    words.map((word) => [word.word, word.tricky, word.note]),
    [
      ["they", "ey", ""],
      ["other", "o", ""],
      ["water", "a", ""],
      ["could", "oul", ""],
      ["would", "oul", ""],
      ["should", "oul", ""],
      ["these", "ese", ""],
      ["called", "ll", ""],
      ["found", "ou", ""],
      ["because", "au", ""],
      ["question", "tion", "-tion says shun"],
      ["station", "tion", "-tion says shun"],
      ["action", "tion", "-tion says shun"],
      ["picture", "ture", "-ture says cher"],
      ["future", "ture", "-ture says cher"],
      ["nature", "ture", "-ture says cher"],
    ],
  );
  for (const word of words) assert.ok(word.word.includes(word.tricky), word.word);
});

test("tiles use each letter once and avoid the solved order", () => {
  const tiles = shuffledTiles("cat", () => 0);
  assert.deepEqual(tiles.map((tile) => tile.id).sort((a, b) => a - b), [0, 1, 2]);
  assert.equal(tiles.map((tile) => tile.letter).join(""), "atc");
  assert.deepEqual(shuffledTiles("to", () => 0.999999).map((tile) => tile.id), [1, 0]);
  assert.equal(shuffledTiles("a").length, 1);
});
