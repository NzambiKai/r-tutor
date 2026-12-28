import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  attemptIsCorrect,
  buildReport,
  canonicalSpelling,
  chooseVoice,
  daysBetween,
  isMastered,
  localDate,
  normaliseList,
  pruneLog,
  rankVoices,
  recordResult,
  resolveSpeechVoice,
  SYSTEM_VOICE_ID,
  reportStatus,
  selectSession,
  SPEECH_RATE,
  SPEECH_SLOW_RATE,
  speechParts,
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
}).all;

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
  assert.deepEqual(words.all.map((word) => word.word), ["they", "question", "station", "picture"]);
  assert.equal(words.all[0].tricky, "ey");
  assert.equal(words.all[0].note, "");
  assert.equal(words.all[1].tricky, "que");
  assert.equal(words.all[1].note, "own note");
  assert.equal(words.patterns[0].words[0].tricky, "tion");
  assert.equal(words.patterns[0].note, "-tion says shun");
  assert.deepEqual(normaliseList(null).all, []);
});

test("splitWord marks the first tricky run", () => {
  assert.deepEqual(splitWord("they", "ey"), { before: "th", mark: "ey", after: "" });
  assert.deepEqual(splitWord("other", "o"), { before: "", mark: "o", after: "ther" });
  assert.deepEqual(splitWord("could", "oul"), { before: "c", mark: "oul", after: "d" });
  assert.deepEqual(splitWord("called", "ll"), { before: "ca", mark: "ll", after: "ed" });
  assert.deepEqual(splitWord("water", "zz"), { before: "water", mark: "", after: "" });
});

test("chooseVoice prefers a clear Australian voice and skips novelty voices", () => {
  const voices = [
    { name: "Albert", lang: "en-US", voiceURI: "albert" },
    { name: "Bad News", lang: "en-AU", voiceURI: "bad-news" },
    { name: "Samantha (Premium)", lang: "en-US", voiceURI: "samantha-premium" },
    { name: "Daniel", lang: "en_GB", voiceURI: "daniel" },
    { name: "Karen", lang: "en-AU", voiceURI: "karen" },
    { name: "Siri", lang: "en-GB", voiceURI: "com.apple.siri.en-GB" },
    { name: "Lee", lang: "en-AU", voiceURI: "com.apple.voice.premium.en-AU.Lee" },
  ];
  assert.equal(chooseVoice(voices).name, "Lee");
  assert.deepEqual(rankVoices(voices).map((voice) => voice.name), [
    "Lee", "Karen", "Siri", "Daniel", "Samantha (Premium)", "Bad News", "Albert",
  ]);
  assert.equal(chooseVoice(voices.filter((voice) => voice.lang !== "en-AU" && voice.name !== "Bad News")).name, "Siri");
  assert.equal(chooseVoice([{ lang: "en-US", name: "Samantha" }]).name, "Samantha");
  assert.equal(chooseVoice([]), null);
  assert.equal(chooseVoice([{ lang: "fr-FR", name: "Thomas" }]), null);
});

test("the iPad voice option leaves the voice unset and keeps en-AU", () => {
  const voices = [
    { name: "Karen", lang: "en-AU", voiceURI: "karen" },
    { name: "Lee", lang: "en-AU", voiceURI: "com.apple.voice.premium.en-AU.Lee" },
  ];
  const chosen = resolveSpeechVoice(SYSTEM_VOICE_ID, voices);
  assert.equal(chosen.system, true);
  assert.equal(chosen.voice, null);
  assert.equal(chosen.lang, "en-AU");
  const empty = resolveSpeechVoice(SYSTEM_VOICE_ID, []);
  assert.equal(empty.system, true);
  assert.equal(empty.voice, null);
  assert.equal(empty.lang, "en-AU");
  const auto = resolveSpeechVoice("", voices);
  assert.equal(auto.system, false);
  assert.equal(auto.voice.name, "Lee");
  const missing = resolveSpeechVoice("gone", voices);
  assert.equal(missing.voice.name, "Lee");
  assert.deepEqual(speechParts("they", "They went to the park.", true), ["they.", "They went to the park.", "they."]);
  assert.equal(speechParts("they", "They went to the park.", true).join(" "), "they. They went to the park. they.");
  assert.deepEqual(speechParts("they", "They went to the park.", false), ["they"]);
  assert.equal(SPEECH_RATE, 0.8);
  assert.equal(SPEECH_SLOW_RATE, 0.6);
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

test("the shipped list matches the v3 words and patterns", () => {
  const data = JSON.parse(readFileSync(new URL("../words.json", import.meta.url), "utf8"));
  const words = normaliseList(data);
  assert.equal(data.version, 3);
  assert.equal(words.version, 3);
  assert.deepEqual(
    words.all.map((word) => [word.word, word.tricky, word.note, word.sentence]),
    [
      ["they", "ey", "They went to the park.", "They went to the park."],
      ["their", "eir", "It is their dog.", "It is their dog."],
      ["there", "ere", "Put it over there.", "Put it over there."],
      ["other", "o", "The other sock is missing.", "The other sock is missing."],
      ["these", "ese", "These shoes are mine.", "These shoes are mine."],
      ["could", "oul", "We could walk to school.", "We could walk to school."],
      ["would", "oul", "I would like a drink.", "I would like a drink."],
      ["should", "oul", "You should bring a hat.", "You should bring a hat."],
      ["water", "a", "Please pour the water.", "Please pour the water."],
      ["people", "eo", "The people are waiting.", "The people are waiting."],
      ["friends", "ie", "My friends came to play.", "My friends came to play."],
      ["every", "er", "She reads every night.", "She reads every night."],
      ["question", "tion", "-tion says shun", "I asked a question."],
      ["station", "tion", "-tion says shun", "We waited at the station."],
      ["action", "tion", "-tion says shun", "That was a kind action."],
      ["picture", "ture", "-ture says cher", "Draw a picture of a dog."],
      ["future", "ture", "-ture says cher", "In the future we can go."],
      ["nature", "ture", "-ture says cher", "We looked at nature."],
      ["didn't", "'", "apostrophe shows missing letters", "I didn't catch the ball."],
      ["couldn't", "'", "apostrophe shows missing letters", "I couldn't open the door."],
      ["doesn't", "'", "apostrophe shows missing letters", "She doesn't like peas."],
    ],
  );
  for (const word of words.all) {
    assert.ok(word.sentence.toLowerCase().includes(word.word), word.word);
  }
  for (const word of words.all) assert.ok(word.word.includes(word.tricky), word.word);
  assert.deepEqual(
    words.patterns.map((pattern) => pattern.note),
    ["-tion says shun", "-ture says cher", "apostrophe shows missing letters"],
  );
  assert.equal(words.all.some((word) => word.word === "called"), false);
});

test("a curly apostrophe counts as the straight one", () => {
  assert.equal(canonicalSpelling("Didn\u2019t"), "didn't");
  assert.equal(canonicalSpelling(" couldn\u2018t "), "couldn't");
  const list = normaliseList({
    patterns: [{
      note: "apostrophe shows missing letters",
      tricky: "\u2019",
      words: ["doesn\u2019t"],
    }],
  });
  assert.equal(list.all[0].word, "doesn't");
  assert.equal(list.all[0].tricky, "'");
  assert.ok(list.all[0].word.includes("'"));
  const tiles = shuffledTiles("didn't", () => 0.5);
  assert.deepEqual(tiles.map((tile) => tile.letter).sort(), ["'", "d", "d", "i", "n", "t"]);
  assert.equal(new Set(tiles.map((tile) => tile.id)).size, tiles.length);
});

test("the weekly report is compact and keeps history for words no longer listed", () => {
  const catalogue = normaliseList({
    version: 1,
    words: [
      { word: "they", tricky: "ey" },
      { word: "other", tricky: "o" },
      { word: "water", tricky: "a" },
    ],
    patterns: [
      { note: "-tion says shun", tricky: "tion", words: ["question", "station"] },
    ],
  });
  const progress = {
    they: { correctDates: ["2026-12-10", "2026-12-16"], lastResult: "wrong", lastDate: "2026-12-16", wrongStreak: 1 },
    other: { correctDates: ["2026-12-01", "2026-12-08", "2026-12-15"], lastResult: "right", lastDate: "2026-12-15", wrongStreak: 0 },
    question: { correctDates: ["2026-12-16"], lastResult: "wrong", lastDate: "2026-12-16", wrongStreak: 1 },
    retired: { correctDates: ["2026-12-01"], lastResult: "right", lastDate: "2026-12-01", wrongStreak: 0 },
  };
  const attempts = [
    { date: "2026-12-16", word: "they", step: "build", correct: false, tiles: "yeht" },
    { date: "2026-12-16", word: "they", step: "type", correct: false, typed: "thay" },
    { date: "2026-12-16", word: "they", step: "type", correct: false, typed: "thai" },
    { date: "2026-12-16", word: "they", step: "score", correct: false },
    { date: "2026-12-15", word: "they", step: "score", correct: true },
    { date: "2026-12-15", word: "other", step: "score", correct: true },
    { date: "2026-12-16", word: "question", step: "type", correct: false, typed: "qestion" },
    { date: "2026-12-16", word: "question", step: "score", correct: false },
    { date: "2026-10-01", word: "they", step: "type", correct: false, typed: "ancient" },
  ];
  const sessions = [
    { date: "2026-12-15", ms: 8 * 60000 },
    { date: "2026-12-16", ms: 6 * 60000 },
    { date: "2026-10-01", ms: 60000 },
  ];
  const report = buildReport({
    list: catalogue,
    progress,
    attempts,
    sessions,
    today: "2026-12-16",
    appVersion: "1",
  });
  assert.equal(report, [
    "r-tutor weekly report",
    "app version 1",
    "list version 1",
    "range 2026-12-10 to 2026-12-16",
    "days practised 2",
    "sessions 2026-12-15:1 2026-12-16:1",
    "time 14m",
    "",
    "words",
    "they | learning | 1/2 | 2 | thay, thai",
    "other | mastered | 1/1 | 3 |",
    "water | new | 0/0 | 0 | not practised",
    "",
    "-tion says shun",
    "question | learning | 0/1 | 1 | qestion",
    "station | new | 0/0 | 0 | not practised",
    "",
  ].join("\n"));
  assert.equal(report.includes("retired"), false);
  assert.equal(report.includes("ancient"), false);
  assert.equal(progress.retired.lastDate, "2026-12-01");
  assert.equal(reportStatus(null), "new");
  assert.equal(reportStatus(progress.they), "learning");
  assert.equal(reportStatus(progress.other), "mastered");
  const pruned = pruneLog(attempts, sessions, "2026-12-16");
  assert.equal(pruned.attempts.some((item) => item.typed === "ancient"), false);
  assert.equal(pruned.attempts.some((item) => item.tiles === "yeht"), true);
  assert.equal(pruned.sessions.some((item) => item.date === "2026-10-01"), false);
});

test("tiles use each letter once and avoid the solved order", () => {
  const tiles = shuffledTiles("cat", () => 0);
  assert.deepEqual(tiles.map((tile) => tile.id).sort((a, b) => a - b), [0, 1, 2]);
  assert.equal(tiles.map((tile) => tile.letter).join(""), "atc");
  assert.deepEqual(shuffledTiles("to", () => 0.999999).map((tile) => tile.id), [1, 0]);
  assert.equal(shuffledTiles("a").length, 1);
});
