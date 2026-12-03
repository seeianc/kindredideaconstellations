// matcher.js
// Finds overlap between short idea descriptions using classic text-mining methods.
// No AI or external services: everything runs in the browser.
//
//   1. Clean text: lowercase, drop stopwords, merge common synonyms, stem words.
//   2. Build features: single words plus two-word phrases (bigrams).
//   3. Weight with TF-IDF: words that are frequent in one idea but rare across
//      the board count most.
//   4. Auto-tags: each idea's highest-weighted terms.
//   5. Similarity: cosine similarity between TF-IDF vectors.
//   6. Groups: average-linkage hierarchical clustering, labelled by the
//      top terms of each group's centroid.
//
// Concepts (concepts.js) add a shared feature for different wordings of the same
// idea, and words that appear in most ideas are ignored, so overlaps reflect what
// ideas are about rather than how people phrase an answer.

import { CONCEPTS } from './concepts.js';

const STOPWORDS = new Set(`a about above after again against all also am an and any are aren as at be because been
before being below between both but by can could did do does doing don down during each even every few for from
further get gets getting got had has have having he her here hers herself him himself his how i if in into is it its
itself just let like lot lots make makes making many may me might more most much must my myself need needs new no nor
not now of off on once one only or other our ours ourselves out over own people really same she should so some such
than that the their theirs them themselves then there these they thing things think this those through to too under
until up us use used using very want wants was way ways we well were what when where which while who whom why will
with would you your yours yourself yourselves idea ideas maybe could would able help helps helping something someone
everyone anyone kind sort around across within without already still yet else via etc year years time times day days see real close small big build bring turn run give given
going go goes come take takes put set start started try trying keep good great better best simple easy own
behind near nearby next first last each part whole sure place places home week weekly month monthly high low empty
id ive im ill youd youre youve weve wed theyre theyve dont cant wont didnt isnt lets thats whats
hope hoping like love learn learned leave meet meeting share sharing connect connecting connection connections
discuss discussion discussions conversation conversations explore exploring find finding others other working work
session sessions lead leading host hosting workshop workshops participants attendees together opportunity
opportunities walk away takeaway takeaways sense concrete thoughts perspectives hear hearing talk talking spend
spent compare swap new things partner partners ally allies relationship relationships
organisation organisations organization organizations programme programmes program programs model models
show showing shows alongside mapping map maps demo fits fit stronger sticks worth understand seeing telling tell
beyond toward towards ways looking hoping excited curious especially particularly specific options option
feel feels full fully confident offering offer
made make pretty whatever group groups activity activities team teams grade grades level levels band bands alot ready
ready-to-go few bit st nd rd th local
look looks less side regular cover covers totally useful happy friend friends quick example examples support supports courses
money tool tools strategy strategies different differently various
event events another two three particular chance chat chatting arent wasnt werent doesnt havent hasnt shouldnt wouldnt couldnt seriously amazing fantastic awesome yay wow remember winter spring autumn
person persons person-to-person actually honestly anything everything everyone open sure excited know knowing coming
min mins mostly still yet whats really stuff lessons approaches approach interested interesting space time hour hours minute minutes`
  .split(/\s+/));

// Extra words to ignore, usually the words of the question people are answering.
const IGNORE = new Set();
export function setIgnoreWords(words) {
  IGNORE.clear();
  (words || []).forEach(w => {
    const lw = String(w).toLowerCase().trim();
    if (!lw) return;
    IGNORE.add(lw);                          // a concept name, e.g. 'computer science'
    IGNORE.add(lw.split(/\s+/).join('-'));   // a phrase, as the text analysis joins it
    if (!/\s/.test(lw)) IGNORE.add(stem(lw));
  });
}
const skip = w => STOPWORDS.has(w) || IGNORE.has(w);

// Words that mean roughly the same thing are merged before stemming.
const SYNONYMS = {
  kids: 'child', kid: 'child', children: 'child', youngsters: 'child', youngster: 'child',
  teens: 'teen', teenagers: 'teen', teenager: 'teen', adolescents: 'teen',
  seniors: 'senior', elderly: 'senior', elders: 'senior', retirees: 'senior',
  coding: 'code', programming: 'code', coder: 'code', coders: 'code', software: 'code',
  robotics: 'robot', robots: 'robot',
  ai: 'ai', 'artificial': 'ai', ml: 'ai',
  gardening: 'garden', gardens: 'garden', gardeners: 'garden', gardener: 'garden', farming: 'farm', farms: 'farm', farmers: 'farm',
  environmental: 'environment', ecology: 'environment', ecological: 'environment',
  educators: 'teacher', educator: 'teacher', teachers: 'teacher', instructors: 'teacher',
  pupils: 'student', learners: 'student', learner: 'student', students: 'student',
  app: 'app', apps: 'app', application: 'app', applications: 'app',
  neighbors: 'neighbor', neighbours: 'neighbor', neighbour: 'neighbor', neighborhood: 'neighbor', neighbourhood: 'neighbor',
  fix: 'repair', fixing: 'repair', repairs: 'repair', repairing: 'repair',
  technology: 'tech', technologies: 'tech', digital: 'tech', smartphones: 'phone', smartphone: 'phone', phones: 'phone',
  bike: 'bicycle', bikes: 'bicycle', cycling: 'bicycle',
  mentors: 'mentor', mentoring: 'mentor', mentorship: 'mentor',
  jobs: 'career', job: 'career', careers: 'career', workforce: 'career', employment: 'career',
  energy: 'energy', solar: 'solar', renewable: 'energy', renewables: 'energy',
  town: 'community', towns: 'community', village: 'community', communities: 'community',
  grad: 'graduate', grads: 'graduate', graduates: 'graduate',
};

// A light suffix-stripping stemmer (in the spirit of Porter) so that
// "teaching", "teaches" and "teach" become the same feature.
function stem(w) {
  if (w.length <= 3) return w;
  const rules = [
    ['ational', 'ate'], ['tional', 'tion'], ['ization', 'ize'], ['isation', 'ize'], ['fulness', 'ful'],
    ['iveness', 'ive'], ['ousness', 'ous'], ['ments', 'ment'], ['ness', ''], ['ingly', ''], ['edly', ''],
    ['ings', ''], ['ing', ''], ['ies', 'y'], ['ied', 'y'], ['ed', ''], ['es', ''], ['ly', ''], ['s', ''],
  ];
  for (const [suf, rep] of rules) {
    if (w.endsWith(suf) && w.length - suf.length >= 3) {
      if (suf === 's' && (w.endsWith('ss') || w.endsWith('us') || w.endsWith('is'))) return w;
      if (suf === 'es' && !/(ch|sh|x|z|ss)es$/.test(w)) continue;
      let out = w.slice(0, -suf.length) + rep;
      if (/(.)\1$/.test(out) && !/(ll|ss|zz)$/.test(out)) out = out.slice(0, -1); // running -> run
      return out;
    }
  }
  return w;
}

// Concept lookup: single words by their stem, phrases joined with hyphens.
const CONCEPT_OF = new Map();   // word stem or hyphenated phrase -> concept names
const PHRASES = [];             // [regex, hyphenated] for multi-word entries
for (const [name, words] of Object.entries(CONCEPTS)) {
  for (const w of words) {
    const lw = w.toLowerCase().trim();
    let key = lw;
    if (/\s/.test(lw)) {
      key = lw.split(/\s+/).join('-');
      PHRASES.push([new RegExp('\\b' + lw.split(/\s+/).join('\\s+') + '\\b', 'g'), key]);
    } else if (!lw.includes('-')) key = stem(lw);
    const list = CONCEPT_OF.get(key) || [];
    if (!list.includes(name)) list.push(name);
    CONCEPT_OF.set(key, list);
  }
}
PHRASES.sort((a, b) => b[1].length - a[1].length); // longest phrases first
export const CONCEPT_PREFIX = '#';
export const KEYWORD_PREFIX = '@';
export const MAX_KEYWORDS = 5, MAX_HIDDEN = 12, KEYWORD_LENGTH = 30;

/** Tidies keywords an author typed: letters, numbers, spaces, & ' - only; short; no repeats. */
export function cleanKeywords(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const w = String(raw).replace(/[^\p{L}\p{N} &'-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, KEYWORD_LENGTH).trim();
    if (w.length >= 2 && !out.some(x => x.toLowerCase() === w.toLowerCase())) out.push(w);
    if (out.length >= MAX_KEYWORDS) break;
  }
  return out;
}
/** Removed tags, compared in lower case. */
export function cleanHidden(list) {
  return [...new Set((Array.isArray(list) ? list : []).map(x => String(x).toLowerCase().trim().slice(0, 60)).filter(Boolean))].slice(0, MAX_HIDDEN);
}

// Returns {sentences, concepts}: sentences are lists of {key, word} content tokens,
// concepts the names of the concepts the text touches.
// ---------- typo tolerance ----------
// A misspelled word ("compuational", "curiculum") would otherwise match nothing. Unknown words
// are corrected to a close word in the concept vocabulary (concepts.js). To avoid changing real
// words, a word is left alone when it is short, used by two or more people, or listed in
// real-words.js: real English words that happen to be close to a concept word ("context" is not
// a typo of "content"). After editing concepts.js, regenerate that list with
//   node tools/build-real-words.mjs
// Add a word to NEVER_FIX if it is still being "corrected" wrongly.
import { REAL_WORDS } from './real-words.js';
const NEVER_FIX = new Set([]);
const normalize = text => String(text || '').toLowerCase().replace(/[’']/g, '')
  .replace(/\bmicro\s*:\s*bit/g, 'microbit')
  .replace(/\b(\d{1,2}(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)[\s-]+graders?\b/g, '$1 grade'); // "2nd graders" -> "2nd grade"
const wordsIn = text => normalize(text).match(/[a-z][a-z0-9-]*/g) || [];

const CONCEPT_WORDS = new Set();
for (const words of Object.values(CONCEPTS)) for (const w of words) {
  w.toLowerCase().split(/\s+/).forEach(x => { if (x.length >= 5 && !STOPWORDS.has(x)) CONCEPT_WORDS.add(x); });
}
const CONCEPT_STEMS = new Set([...CONCEPT_WORDS].map(stem));
const BY_LETTER = new Map();
CONCEPT_WORDS.forEach(c => { const l = BY_LETTER.get(c[0]) || []; l.push(c); BY_LETTER.set(c[0], l); });

// Edit distance with adjacent swaps ("thinkign"), giving up once it passes max.
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}
// One slip allowed in words of 5-8 letters, two in longer words. The first letter must match.
const allowed = w => (w.length >= 9 ? 2 : 1);

// The concept word a misspelling most likely means, ignoring the real-word list.
const fixCache = new Map();
function conceptFix(w) {
  if (fixCache.has(w)) return fixCache.get(w);
  let best = null;
  if (w.length >= 5 && !w.includes('-') && !STOPWORDS.has(w) && !CONCEPT_WORDS.has(w) && !CONCEPT_STEMS.has(stem(w))) {
    let bestD = allowed(w) + 1;
    for (const c of BY_LETTER.get(w[0]) || []) {
      const limit = Math.min(allowed(w), allowed(c)), d = editDistance(w, c, limit);
      if (d <= limit && d < bestD) { best = c; bestD = d; }
    }
    if (best && stem(best) === stem(w)) best = null;
  }
  fixCache.set(w, best);
  return best;
}

// Builds a word -> correction map for a set of texts.
function buildFixes(texts) {
  const docFreq = new Map();
  texts.forEach(t => new Set(wordsIn(t)).forEach(w => docFreq.set(w, (docFreq.get(w) || 0) + 1)));
  const fixes = new Map();
  for (const [w, n] of docFreq) {
    if (n >= 2 || REAL_WORDS.has(w) || NEVER_FIX.has(w) || IGNORE.has(w)) continue;
    const fix = conceptFix(w);
    if (fix) fixes.set(w, fix);
  }
  return fixes;
}
export function spellingFixes(texts) { return buildFixes(texts); }

function analyze(text, fixes = null) {
  let lower = normalize(text);
  if (fixes && fixes.size) lower = lower.replace(/[a-z][a-z0-9-]*/g, w => fixes.get(w) || w);
  for (const [re, joined] of PHRASES) lower = lower.replace(re, joined);
  const concepts = new Set();
  const sentences = lower.split(/[.!?;\n]+/).map(s => {
    const words = (s.match(/[a-z0-9][a-z0-9-]*/g) || []).filter(w => /[a-z]/.test(w)); // "2nd-grade", "6-8"; not plain numbers
    const out = [];
    for (let raw of words) {
      raw = raw.replace(/^-+|-+$/g, '');
      if (raw.length < 2 || (!/[a-z]/.test(raw) && !CONCEPT_OF.has(raw))) continue;
      const base = SYNONYMS[raw] || raw; // "grads" is graduates, not grading
      const hit = CONCEPT_OF.get(raw) || CONCEPT_OF.get(base) || CONCEPT_OF.get(stem(base));
      if (hit && !STOPWORDS.has(raw)) hit.forEach(c => { if (!IGNORE.has(c.toLowerCase())) concepts.add(c); });
      if (skip(raw)) continue;
      const syn = SYNONYMS[raw];
      const key = syn || stem(raw);
      if (key.length < 2 || skip(key)) continue;
      out.push({ key, word: syn || raw.replace(/-/g, ' ') });
    }
    return out;
  }).filter(s => s.length);
  return { sentences, concepts: [...concepts] };
}

// Two-word phrases add precision, but on 2-3 sentence texts too much phrase weight
// spreads each vector thin, so they count for less than single words.
let BIGRAM_WEIGHT = 0.35;
export function setBigramWeight(w) { BIGRAM_WEIGHT = Math.max(0.01, w); }

function termCounts({ sentences, concepts }) {
  const tf = new Map();
  concepts.forEach(c => tf.set(CONCEPT_PREFIX + c, 1));
  const add = (k, w) => tf.set(k, (tf.get(k) || 0) + w);
  for (const s of sentences) {
    s.forEach(t => add(t.key, 1));
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i].key !== s[i + 1].key) add(s[i].key + ' ' + s[i + 1].key, BIGRAM_WEIGHT);
    }
  }
  return tf;
}

/**
 * Analyze every idea on the board.
 * An idea can also carry `keywords` its author added (they count towards matching and are always
 * shown as tags) and `hidden` tags its author removed (those terms no longer count, and the next
 * best term takes the tag's place).
 * @param {Array<{id:string,text:string,keywords?:string[],hidden?:string[]}>} ideas
 * @returns model with vectors, tags, similarity lookup and clusters
 */
export function buildModel(ideas, opts = {}) {
  const tagCount = opts.tagCount ?? 3;
  const surface = new Map(); // stem -> {word -> count}, to show readable tags
  const fixes = buildFixes(ideas.map(x => x.text));
  const keywordsOf = ideas.map(x => cleanKeywords(x.keywords));
  const docs = ideas.map((idea, i) => {
    const sents = analyze(idea.text, fixes);
    // Added keywords count like words in the idea, plus the whole keyword as its own term.
    const kws = keywordsOf[i];
    if (kws.length) {
      const k = analyze(kws.join('. '));
      sents.sentences.push(...k.sentences);
      sents.concepts = [...new Set([...sents.concepts, ...k.concepts])];
    }
    sents.sentences.flat().forEach(t => {
      const m = surface.get(t.key) || new Map();
      m.set(t.word, (m.get(t.word) || 0) + 1);
      surface.set(t.key, m);
    });
    const tf = termCounts(sents);
    kws.forEach(w => tf.set(KEYWORD_PREFIX + w.toLowerCase(), 1));
    return tf;
  });

  const readable = key => key.startsWith(CONCEPT_PREFIX) || key.startsWith(KEYWORD_PREFIX) ? key.slice(1) : key.split(' ').map(part => {
    const m = surface.get(part);
    if (!m) return part;
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }).join(' ');

  // Removed tags: drop the matching terms (for a single word, also the phrases that contain it;
  // for a concept, also its words),
  // so they no longer shape matches or tags.
  ideas.forEach((idea, i) => {
    const hidden = new Set(cleanHidden(idea.hidden));
    if (!hidden.size) return;
    const tf = docs[i], words = new Set();
    tf.forEach((_, k) => {
      if (!hidden.has(readable(k).toLowerCase())) return;
      tf.delete(k);
      if (!k.startsWith(CONCEPT_PREFIX) && !k.startsWith(KEYWORD_PREFIX) && !k.includes(' ')) words.add(k);
    });
    // A removed concept takes its own words with it ("coding" also removes "code" and "scratch").
    tf.forEach((_, k) => {
      if (k.startsWith(CONCEPT_PREFIX) || k.startsWith(KEYWORD_PREFIX) || k.includes(' ')) return;
      if ((CONCEPT_OF.get(k) || []).some(c => hidden.has(c.toLowerCase()))) { tf.delete(k); words.add(k); }
    });
    if (words.size) tf.forEach((_, k) => { if (k.includes(' ') && k.split(' ').some(p => words.has(p))) tf.delete(k); });
  });
  const conceptsOf = docs.map(tf => [...tf.keys()].filter(k => k.startsWith(CONCEPT_PREFIX)).map(k => k.slice(1)));

  const N = docs.length;
  const df = new Map();
  docs.forEach(tf => tf.forEach((_, k) => df.set(k, (df.get(k) || 0) + 1)));
  const idf = k => Math.log((1 + N) / (1 + df.get(k))) + 1;
  // Terms in most ideas (the shape of an answer, not its subject) don't tell ideas apart.
  const common = k => N >= 8 && df.get(k) / N > 0.4;

  const vectors = docs.map(tf => {
    const v = new Map();
    let norm = 0;
    tf.forEach((c, k) => {
      if (common(k)) return;
      const w = (c > 1 ? 1 + Math.log(c) : c) * idf(k); // sublinear term frequency
      v.set(k, w);
      norm += w * w;
    });
    norm = Math.sqrt(norm) || 1;
    v.forEach((w, k) => v.set(k, w / norm));
    return v;
  });

  // A label repeats another if they share a word ("AI & data" and "ai", "housing" and "affordable housing").
  const wordsOf = l => l.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(w => SYNONYMS[w] || stem(w)); // "coding" repeats "code"
  const overlaps = (shown, label) => shown.some(x => wordsOf(x).some(w => wordsOf(label).includes(w)));

  const tagsFor = (vec, n = tagCount, keep = []) => {
    // Prefer terms shared with other ideas: they show what connects ideas,
    // rather than words only one person used.
    const score = (k, w) => w * (df.get(k) >= 2 ? 1.6 : 1) * (k.startsWith(CONCEPT_PREFIX) ? 1.2 : 1);
    const ranked = [...vec.entries()].map(([k, w]) => [k, score(k, w)]).sort((a, b) => b[1] - a[1]);
    const picked = [], shown = [...keep];
    if (shown.length >= n) return shown;
    for (const [k] of ranked) {
      if (keep.length && k.startsWith(KEYWORD_PREFIX)) continue; // already shown as typed
      // Avoid repeating a word that's already inside a chosen phrase, and vice versa.
      const parts = k.split(' '), label = readable(k);
      if (overlaps(shown, label) || picked.some(p => p === k || p.split(' ').some(x => parts.includes(x)))) continue;
      picked.push(k); shown.push(label);
      if (shown.length >= n) break;
    }
    return shown;
  };

  const tags = vectors.map((v, i) => tagsFor(v, tagCount, keywordsOf[i]));

  const cosine = (a, b) => {
    let s = 0;
    const [small, big] = a.size < b.size ? [a, b] : [b, a];
    small.forEach((w, k) => { const x = big.get(k); if (x) s += w * x; });
    return s;
  };

  const sim = vectors.map(() => new Float32Array(N));
  for (let i = 0; i < N; i++) {
    sim[i][i] = 1;
    for (let j = i + 1; j < N; j++) sim[i][j] = sim[j][i] = cosine(vectors[i], vectors[j]);
  }

  const sharedTerms = (i, j, n = 4) => {
    const a = vectors[i], b = vectors[j];
    const both = [];
    a.forEach((w, k) => { const x = b.get(k); if (x) both.push([k, w * x]); });
    both.sort((p, q) => q[1] - p[1]);
    const out = [];
    const shown = [];
    for (const [k] of both) {
      const parts = k.split(' '), label = readable(k);
      if (overlaps(shown, label) || out.some(p => p.split(' ').some(x => parts.includes(x)))) continue;
      out.push(k); shown.push(label);
      if (out.length >= n) break;
    }
    return shown;
  };

  /** Most similar ideas to idea i, skipping ids in `exclude`. */
  const similarTo = (i, { limit = 6, min = 0.05, exclude = () => false } = {}) => {
    const res = [];
    for (let j = 0; j < N; j++) {
      if (j === i || exclude(j) || sim[i][j] < min) continue;
      res.push({ index: j, score: sim[i][j], shared: sharedTerms(i, j) });
    }
    return res.sort((a, b) => b.score - a.score).slice(0, limit);
  };

  // Average-linkage agglomerative clustering: repeatedly merge the two groups
  // whose members are, on average, most similar, until no pair clears the threshold.
  const clusterThreshold = opts.clusterThreshold ?? 0.09;
  let groups = ideas.map((_, i) => [i]);
  while (opts.clusters !== false && groups.length > 1) {
    let best = -1, bi = -1, bj = -1;
    for (let a = 0; a < groups.length; a++) {
      for (let b = a + 1; b < groups.length; b++) {
        let s = 0;
        for (const i of groups[a]) for (const j of groups[b]) s += sim[i][j];
        s /= groups[a].length * groups[b].length;
        if (s > best) { best = s; bi = a; bj = b; }
      }
    }
    if (best < clusterThreshold) break;
    groups[bi] = groups[bi].concat(groups[bj]);
    groups.splice(bj, 1);
  }

  const clusters = groups
    .filter(g => g.length >= 2)
    .map(members => {
      const centroid = new Map();
      members.forEach(i => vectors[i].forEach((w, k) => centroid.set(k, (centroid.get(k) || 0) + w / members.length)));
      // Prefer terms that most members actually share.
      centroid.forEach((w, k) => {
        const have = members.filter(i => vectors[i].has(k)).length;
        centroid.set(k, w * (have / members.length));
      });
      let cohesion = 0, pairs = 0;
      for (let a = 0; a < members.length; a++) for (let b = a + 1; b < members.length; b++) { cohesion += sim[members[a]][members[b]]; pairs++; }
      return { members, label: tagsFor(centroid, 3), cohesion: pairs ? cohesion / pairs : 0 };
    })
    .sort((a, b) => b.members.length - a.members.length || b.cohesion - a.cohesion);

  return { size: N, tags, keywords: keywordsOf, sim, similarTo, sharedTerms, clusters, conceptsOf };
}

/** Plain-language label for a cosine score. Short texts share few words, so
 *  TF-IDF cosine scores run low: 0.25+ is already a close match. */
export function strength(score) {
  if (score >= 0.25) return { label: 'Strong overlap', level: 3 };
  if (score >= 0.12) return { label: 'Good overlap', level: 2 };
  return { label: 'Some overlap', level: 1 };
}

export const _internal = { analyze, stem, conceptFix };
