# Kindred Ideas

A simple idea board. People share an idea in two or three sentences with just their initials, and the site tags each idea automatically, finds the ideas that overlap most, and groups related ideas together. It's a static site that runs on GitHub Pages, with Firebase Firestore storing the ideas. No AI is involved: the matching uses classic text-mining methods that run in the visitor's browser.

## Files

| File | What it does |
|---|---|
| `index.html` | The page layout |
| `styles.css` | Styling (follows the visitor's light or dark mode) |
| `app.js` | Loads and saves ideas, draws the page and the constellation map |
| `matcher.js` | The text analysis: auto-tags, similarity and grouping |
| `concepts.js` | Concepts that link different wordings of the same topic (edit to suit your audience) |
| `real-words.js` | Generated list of real words the typo correction must leave alone |
| `tools/build-real-words.mjs` | Regenerates `real-words.js`; run it after editing `concepts.js` |
| `config.js` | **Your Firebase settings go here**, plus the board title and intro |
| `sample-ideas.js` | Example ideas, used only in demo mode |
| `firestore.rules` | Database security rules to paste into Firebase |

## Try it locally first

The site runs in **demo mode** until you add Firebase settings. Demo mode shows sample ideas and keeps your test submissions in your own browser.

Because the site uses JavaScript modules, open it through a small local server rather than by double-clicking the file:

```bash
cd kindred-ideas
python3 -m http.server 8000
# then open http://localhost:8000
```

## Set up Firebase (about 10 minutes)

1. Go to <https://console.firebase.google.com>, click **Add project**, and follow the steps. Google Analytics is optional.
2. In the project, open **Build › Firestore Database** and click **Create database**. Choose a location near your users and start in **production mode**.
3. Open the **Rules** tab, replace everything with the contents of `firestore.rules`, and click **Publish**.
4. Go to **Project settings** (the gear icon) › **Your apps**, click the web icon `</>`, and register an app. You don't need Firebase Hosting.
5. Copy the values from the `firebaseConfig` block Firebase shows you into `config.js`.

The `apiKey` in `config.js` is meant to be public. It only identifies your project. What people can actually do is controlled by the rules from step 3.

## Publish on GitHub Pages

1. Create a new repository on GitHub and upload all the files in this folder, including `config.js` with your settings.
2. In the repository, open **Settings › Pages**. Under **Build and deployment**, set Source to **Deploy from a branch**, choose `main` and `/ (root)`, and save.
3. After a minute, your site will be at `https://<your-username>.github.io/<repo-name>/`.
4. In Firebase, open **Authentication › Settings › Authorized domains** and add `<your-username>.github.io`. This step is optional, since Firestore doesn't require sign-in, but it's good practice if you add sign-in later.

## Publishing updates

GitHub Pages lets browsers reuse files for up to 10 minutes. To make sure visitors get new versions, `index.html` loads every file with a `?v=` stamp. **Before committing a change, run `sh tools/stamp-version.sh`** to update the stamps. If you still see an old version, do a hard refresh (⌘ + Shift + R on Mac, Ctrl + Shift + R on Windows).

## Moderation and privacy

- Visitors can add ideas, but nobody can edit the text or delete ideas from the website. To remove an idea, open **Firestore Database › Data › ideas** in the Firebase console and delete the document.
- The rules accept only initials (1 to 4 capital letters), the idea (20 to 600 characters), and optionally up to 5 keywords and up to 12 removed tags. Anything else is rejected, so the board stores no names or contact details.
- Keywords and removed tags are the only things that can change after an idea is shared, and only by the browser the idea was shared from. The site signs each browser in anonymously (no account or sign-in screen); each new idea records that ID as its `owner`, and the rules only accept changes from it. The idea text itself can't be changed.
- The anonymous sign-in lasts until the browser's site data is cleared, a private window is closed, or (in Safari) after about 7 days without a visit. After that the ideas stay on the board but their keywords can't be changed. Ideas shared before sign-in was added have no owner and can't be changed either.

## Keywords and removed tags

- While writing an idea, people see the tags it will get. Tapping × removes a tag, and the next best term takes its place. They can also add up to 5 keywords of their own, which always show as tags (marked ✎) and count towards matching.
- Removing a tag also stops it counting towards matches for that idea. Removing a concept (such as *coding*) also removes its words (*code*, *Scratch*), so they don't come straight back.
- On their own ideas (shared from the same browser), people can remove tags, add keywords, or bring removed tags back at any time.
- This needs two things in the Firebase console: **Authentication › Sign-in method › Anonymous** turned on, and the rules in `firestore.rules` pasted into **Firestore Database › Rules** and published. Until then ideas still save, just without keywords.
- Ideas are public to anyone with the link. People who want to follow up on a match can do it in person or through whatever channel your group already uses.
- For protection against spam bots, Firebase **App Check** with reCAPTCHA can be added later.

## How the matching works

All of this happens in `matcher.js`:

1. **Cleaning.** Text is lowercased, and common words ("the", "would", "help") are dropped. Related words are merged using a small synonym list ("kids" and "children" become *child*, "coding" and "programming" become *code*). Word endings are trimmed with a light stemmer, so "teaching", "teaches" and "teach" count as one word.
2. **Features.** Each idea becomes a set of single words plus two-word phrases. Phrases count for less, because on short texts they spread the weight too thin.
3. **TF-IDF weighting.** A word scores high when it's prominent in one idea but rare across the whole board. Common words don't help tell ideas apart.
4. **Auto-tags.** Each idea's three highest-weighted words become its tags. Words that appear in over half the board are skipped once there are six or more ideas.
5. **Similarity.** Two ideas are compared with **cosine similarity** of their TF-IDF vectors. The page labels scores as *Strong* (0.25 and up), *Good* (0.12 and up) or *Some* (0.05 and up). Short texts share few words, so these numbers run lower than you might expect.
6. **Groups.** **Average-linkage hierarchical clustering** repeatedly merges the two groups whose ideas are most similar on average, and stops when no pair averages 0.09 or more. Each group is named by the words its members share most.
7. **Constellation map.** Brighter stars connect more strongly to the rest of the board. Drag a star to pull it out: its links stay attached, its neighbours follow a little, and it stays put until you press ↺. Zoom with the buttons, pinch or Ctrl/⌘ + scroll, drag to pan, or go full screen. Every idea is drawn as a star. Each idea is linked to its three most similar ideas, with thicker lines for stronger overlap, and stars take their group's colour. The layout uses the **Fruchterman–Reingold force-directed algorithm**: all stars push apart, while linked stars and members of the same group pull together, so related ideas settle near each other.

### Planning groups

- The 8 largest groups (`maxGroups` in `config.js`) are shown as planning groups. Each starts from a core of closely related ideas.
- Everyone else joins the group whose core they overlap with most, marked **close match**, if the overlap is clear enough (`JOIN_MIN` in `app.js`). Ideas with no clear overlap are listed under **Not in a group yet**.
- Within each group, ideas are listed closest fit first.
- Smaller clusters of 3 or more that didn't make the 8 are listed under **Other possible groups**, with their shared concepts and members, as ideas for extra sessions.

### Concepts and ignored words

- **Concepts** (`concepts.js`) link different wordings of one topic. They are tuned for a network of educators and administrators integrating computer science and computational thinking: "Bee-Bots", "Sphero" and "makerspace" all count towards *robotics & making*; "PD", "coaching" and "PLC" towards *professional learning*; "kindergarten" and "K-2" towards *elementary grades*; "MS" and "HS" read as middle and high school; program names such as CS Fundamentals and Bootstrap are recognised. Each idea keeps its own words too, so ideas that share the exact word still score higher. Concepts often become tags and group names.
- **Ignored words**: words in the question and words nearly everyone in the network will use, such as "computer science", "students" and "teachers" (`ignoreWords` in `config.js`), and generic event words ("session", "learn", "connect", "share") are left out, so ideas don't match just because they answer the question the same way.
- **Very common words**: once there are 8 or more ideas, any word or concept used by more than 40% of them is ignored, because it no longer tells ideas apart.
- **Tags favour shared terms**: a word or concept that also appears in other ideas ranks above a word only one person used.

### Spelling mistakes

- The idea box has the browser's spellcheck turned on, so people see red underlines before they share.
- The matcher also corrects likely typos of concept words: "compuational thinkng" counts as *computational thinking*, "curiculum" as *curriculum*. A word is only corrected if it has 5 or more letters, starts with the same letter, and is one letter off (two for words of 9+ letters). In tests, 40 of 40 common typos were handled and no correctly spelled answer was changed.
- Real words are never changed: `real-words.js` lists English words that happen to sit close to a concept word ("context" is not a typo of "content"). **After editing `concepts.js`, run `node tools/build-real-words.mjs`** to update it (takes about 20 seconds on a Mac). If a word is still corrected wrongly, add it to `NEVER_FIX` in `matcher.js`.
- Typos of words outside the concept list are not corrected.

### Tuning

- **Synonyms:** add entries to `SYNONYMS` in `matcher.js` for your audience's vocabulary. For example, map `stem`, `steam` and `science` to one word if you want them treated as the same.
- **Stopwords:** add words to `STOPWORDS` if they show up as tags without being meaningful.
- **Grouping:** raise `clusterThreshold` (default `0.09`) in `buildModel` for tighter groups, or lower it for broader ones.
- **Size:** the page compares the newest 500 ideas (`maxIdeas` in `config.js`). Grouping 300 ideas takes about 0.2 seconds in the browser. Past roughly 1,000 ideas, it would be better to compute groups on a schedule, for example with a GitHub Action running Python and scikit-learn.

## Limitations

TF-IDF matches on shared words, not shared meaning. Two people describing the same idea in completely different words may not match unless the synonym list connects their wording. Encouraging people to name who the idea is for and what it involves gives the matcher more to work with.
