# Spelling

A quiet spelling app for iPad. Each session is a handful of words, one step at a time, with no timer. For each word she hears it, looks at the tricky part, builds it from letters, then types it from memory.

It is a static site: HTML, CSS, and JavaScript, with no build and no account. Practice stays in the browser on the device. Do not put names or other personal details in this repository.

## Edit the words

The list is [`words.json`](words.json).

`words` are the everyday words. Each item has:

- `word` — the spelling, in lowercase
- `tricky` — the letters to show in bold and underlined, the first time they appear in the word
- `note` — optional, shown on the Look screen. For an everyday word this is also the sentence the app says
- `sentence` — optional on a pattern word, the sentence spoken for that word. The group's `note` still shows on the Look screen

`patterns` are groups that share a spelling. Each group has `note`, `tricky`, and `words`. Every word in the group uses that tricky part and that note. The tricky letters need to appear in each word.

To add a word:

```json
{ "word": "people", "tricky": "eo" }
```

To add a word to a pattern, put the spelling in that group's `words` list, or use `{ "word": "question", "sentence": "I asked a question." }`.

Keep the file valid JSON: quotes around text, commas between items, and no comma after the last item. Use lowercase.

`version` is a number for the list. Increase it by 1 whenever the list changes, so a weekly report shows which list was in use.

On GitHub, open `words.json`, click the pencil, edit, and commit the change to the `main` branch. A renamed word starts again. Practice for a word that is still in the list stays on the iPad. A new word starts as new. A word taken out of the list is no longer practised, and its history stays on the device until someone resets it.

## Turn on GitHub Pages

1. Open the repository **Settings**.
2. Open **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Choose branch **main** and folder **/ (root)**.
5. Save.

The site is then at `https://<username>.github.io/r-tutor/`.

The first load needs a connection. After that the app works offline, including from the home screen.

## How a new word list reaches the iPad

Each time the app opens it asks the network for `words.json`. Online, the new list is used on that open. Offline, it keeps using the last list it loaded.

Commit the edited file to `main`. The iPad does not need a new install. The next open, while online, picks up the list. Words that remain keep their practice. Words that are new start as new. Words that were removed stay in the saved history but no longer appear.

## Add to the iPad home screen

Open the site in Safari. Tap Share, then **Add to Home Screen**.

The app follows the iPad's light or dark setting until someone changes it in the weekly report.

## Weekly report

A small Weekly report link on the start screen opens a plain page. **Send report** shares the text. On an iPad that opens the share sheet, so it can be copied into a message to the tutor. If sharing is not available, the report is copied and the screen says Copied.

The report is the last 7 days. It names the app version and the word-list version, the days practised, the sessions on each day, and the time. Then one line per word:

```
word | status | correct/attempts this week | days correct in total | wrong spellings
```

Status is `new`, `learning`, or `mastered`. A word spelled correctly on 3 separate days counts as mastered. Words she misses are favoured next time. If she did not practise a word this week, the last column says `not practised`. Pattern groups follow the same line. The tutor uses that text to edit `words.json` for the next week.

Appearance is **Light**, **Dark**, or **Auto**, under the send button. Auto follows the iPad setting. The choice is saved on the device. Light is near-black text on off-white. Dark is off-white text on near-black.

Reset progress, also on that screen, clears practice on this iPad only. It does not change the word list.

## Voice

The app says the word, then a short sentence that uses it, then the word again. Hear it again says only that word, a little slower. Weekly report has a Voice list and a Test button. It starts on the clearest voice it can find.

Downloading an Enhanced or Premium English (Australia) voice on the iPad makes it much clearer. On newer iPadOS open Settings, Accessibility, Read & Speak, Voices. On older iPadOS that place is called Spoken Content. If a downloaded voice does not appear in the Voice list, choose Use iPad's voice (en-AU) and tap Test. Auto stays the starting choice.

## Font

Lexend is used under the SIL Open Font License. See [`fonts/OFL.txt`](fonts/OFL.txt). Copyright 2018 The Lexend Project Authors, with Reserved Font Name “RevReading Lexend”.
