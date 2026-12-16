# Spelling

A quiet spelling app for iPad. Each session is a handful of words, one step at a time, with no timer. For each word she hears it, looks at the tricky part, builds it from letters, then types it from memory.

It is a static site: HTML, CSS, and JavaScript, with no build and no account. Practice stays in the browser on the device. Do not put names or other personal details in this repository.

## Edit the words

The list is [`words.json`](words.json).

`words` are the everyday words. Each item has:

- `word` — the spelling, in lowercase
- `tricky` — the letters to show in bold and underlined, the first time they appear in the word
- `note` — optional, shown on the Look screen

`patterns` are groups that share a spelling. Each group has `note`, `tricky`, and `words`. Every word in the group uses that tricky part and that note. The tricky letters need to appear in each word.

To add a word:

```json
{ "word": "people", "tricky": "eo" }
```

To add a word to a pattern, put it in that group's `words` list.

Keep the file valid JSON: quotes around text, commas between items, and no comma after the last item. Use lowercase.

On GitHub, open `words.json`, click the pencil, edit, and commit the change to the `main` branch. Then reload the app on the iPad. A renamed word starts again. Practice already stored on the iPad is kept until someone resets it under Grown-ups.

## Turn on GitHub Pages

1. Open the repository **Settings**.
2. Open **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Choose branch **main** and folder **/ (root)**.
5. Save.

The site is then at `https://<username>.github.io/r-tutor/`.

The first load needs a connection. After that the app works offline, including from the home screen.

## Add to the iPad home screen

Open the site in Safari. Tap Share, then **Add to Home Screen**.

The app follows the iPad's light or dark setting until someone changes it under Grown-ups.

## Grown-ups

A small Grown-ups link on the start screen lists each word.

A word spelled correctly on 3 separate days counts as mastered. Words she misses are favoured next time. Reset progress clears that record on this iPad only.

Appearance is **Light**, **Dark**, or **Auto**. Auto follows the iPad setting. The choice is saved on the device. Light is near-black text on off-white. Dark is off-white text on near-black.

## Font

Lexend is used under the SIL Open Font License. See [`fonts/OFL.txt`](fonts/OFL.txt). Copyright 2018 The Lexend Project Authors, with Reserved Font Name “RevReading Lexend”.
