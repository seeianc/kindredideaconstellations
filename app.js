import { firebaseConfig, SITE } from './config.js';
import { buildModel, strength, setIgnoreWords, cleanKeywords, cleanHidden, MAX_KEYWORDS, KEYWORD_LENGTH } from './matcher.js';
import { SAMPLE_IDEAS } from './sample-ideas.js';

const FIREBASE_VERSION = '10.12.2';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GROUP_COLORS = ['#2f5bff', '#e8590c', '#0ca678', '#ae3ec9', '#f03e3e', '#1098ad', '#d6336c', '#5c940d'];

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};

let ideas = [];          // [{id, initials, text, at}]
setIgnoreWords(SITE.ignoreWords);
let model = buildModel([]);
let myIds = new Set(store.get('kindred.mine', []));
let openSimilar = new Set();
let addIdea = null;      // set once the data source is ready
let updateIdea = null;   // changes an idea's keywords and removed tags
let userId = null;       // this browser's anonymous Firebase sign-in, which owns the ideas shared from it
let demoMode = false;
// Keywords can be changed on ideas this browser owns. Live, the Firestore rules check the owner;
// in demo mode everything stays in this browser anyway.
const canEdit = x => demoMode ? myIds.has(x.id) : Boolean(userId && x.owner === userId);
let lastSubmit = 0;

document.title = SITE.title;
$('siteTitle').textContent = SITE.title;
$('siteQuestion').textContent = SITE.question;
$('siteIntro').textContent = SITE.intro;

// ---------- data source ----------

async function startFirebase() {
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
    const { initializeApp } = await import(`${base}/firebase-app.js`);
    const fs = await import(`${base}/firebase-firestore.js`);
    const app = initializeApp(firebaseConfig);
    // Anonymous sign-in: no account or sign-in screen, just an ID that stays with this browser,
    // so the rules can let people change keywords on their own ideas and nobody else's.
    const authReady = import(`${base}/firebase-auth.js`).then(async au => {
      const auth = au.getAuth(app);
      await auth.authStateReady();
      if (!auth.currentUser) await au.signInAnonymously(auth);
      userId = auth.currentUser.uid;
      refresh();
    }).catch(e => console.warn('Anonymous sign-in is not available, so keywords cannot be edited later.', e));
    const db = fs.getFirestore(app);
    const col = fs.collection(db, 'ideas');
    const q = fs.query(col, fs.orderBy('createdAt', 'desc'), fs.limit(SITE.maxIdeas || 500));
    fs.onSnapshot(q, snap => {
      ideas = snap.docs.map(d => {
        const x = d.data();
        return {
          id: d.id,
          initials: String(x.initials || '?'),
          text: String(x.text || ''),
          keywords: cleanKeywords(x.keywords),
          hidden: cleanHidden(x.hidden),
          owner: typeof x.owner === 'string' ? x.owner : null,
          at: x.createdAt?.toMillis ? x.createdAt.toMillis() : Date.now(),
        };
      });
      setStatus(`${ideas.length} ${ideas.length === 1 ? 'idea' : 'ideas'} on the board`);
      refresh();
    }, err => {
      console.error(err);
      setStatus('The board could not be loaded. Check the Firebase settings in config.js and the Firestore rules.');
    });
    addIdea = async data => {
      await authReady;
      const doc = { initials: data.initials, text: data.text, createdAt: fs.serverTimestamp() };
      if (userId) doc.owner = userId;
      if (data.keywords?.length) doc.keywords = data.keywords;
      if (data.hidden?.length) doc.hidden = data.hidden;
      try {
        return (await fs.addDoc(col, doc)).id;
      } catch (e) {
        // If the Firestore rules don't allow keywords yet, still save the idea itself.
        if (e.code !== 'permission-denied' || !(doc.keywords || doc.hidden || doc.owner)) throw e;
        delete doc.keywords; delete doc.hidden; delete doc.owner;
        const id = (await fs.addDoc(col, doc)).id;
        keywordsBlocked = true;
        return id;
      }
    };
    updateIdea = (id, patch) => fs.updateDoc(fs.doc(db, 'ideas', id), patch);
  } catch (e) {
    console.error(e);
    setStatus('Could not reach Firebase. Check your connection and the settings in config.js.');
  }
}

function startDemo() {
  demoMode = true;
  const local = store.get('kindred.demo', []);
  const base = Date.now() - 86400000 * 3;
  ideas = [
    ...local,
    ...SAMPLE_IDEAS.map((s, i) => ({ id: 'sample-' + i, initials: s.initials, text: s.text, at: base - i * 3600000, sample: true })),
  ];
  const st = $('status');
  st.textContent = 'Demo mode: sample ideas shown, and anything you add stays in this browser. Add your Firebase settings to config.js to go live.';
  st.classList.add('demo');
  addIdea = async data => {
    const idea = { id: 'local-' + Date.now(), initials: data.initials, text: data.text, keywords: data.keywords || [], hidden: data.hidden || [], at: Date.now() };
    const saved = store.get('kindred.demo', []);
    saved.unshift(idea);
    store.set('kindred.demo', saved);
    ideas.unshift(idea);
    refresh();
    return idea.id;
  };
  updateIdea = async (id, patch) => {
    const saved = store.get('kindred.demo', []).map(x => x.id === id ? { ...x, ...patch } : x);
    store.set('kindred.demo', saved);
    ideas = ideas.map(x => x.id === id ? { ...x, ...patch } : x);
    refresh();
  };
  refresh();
}

// Other possible groups also include themes: a concept that ideas from at least two different
// people share, where those ideas aren't already together in one group. These are suggestions,
// so the board stays useful while it is too small for clustering to find more than a few groups.
const MAX_OTHER = 8;
function sharedThemes(shown, otherClusters) {
  const groupOf = new Map();
  shown.forEach((c, k) => c.members.forEach(i => groupOf.set(i, k)));
  const byConcept = new Map();
  ideas.forEach((_, i) => (model.conceptsOf[i] || []).forEach(name => {
    if (!byConcept.has(name)) byConcept.set(name, []);
    byConcept.get(name).push(i);
  }));
  const themes = [];
  for (const [name, members] of byConcept) {
    const people = new Set(members.map(i => ideas[i].initials));
    if (people.size < 2) continue;
    const groups = new Set(members.map(i => groupOf.get(i)));
    if (groups.size === 1 && !groups.has(undefined)) continue; // already one planning group
    const ungrouped = members.filter(i => !groupOf.has(i)).length;
    themes.push({ label: [name], members, people: people.size, ungrouped, theme: true });
  }
  themes.sort((a, b) => b.people - a.people || b.ungrouped - a.ungrouped || a.label[0].localeCompare(b.label[0]));
  return themes.slice(0, Math.max(0, MAX_OTHER - otherClusters.length));
}

function setStatus(t) { $('status').textContent = t; }

// ---------- rendering ----------
const JOIN_MIN = 0.04; // how much an idea must overlap with a group, on average, to join it as a close match
function refresh() {
  model = buildModel(ideas);
  // Keep the largest groups (clusters come sorted by size). Everyone else joins the group whose
  // core members they overlap with most, if the overlap is clear enough; the rest are listed
  // under "Not in a group yet". Members are ordered by how closely they fit their group.
  const maxGroups = SITE.maxGroups ?? 8;
  const shown = model.clusters.slice(0, maxGroups);
  model.otherClusters = model.clusters.slice(maxGroups).filter(c => c.members.length >= 3); // listed briefly as other possible groups
  shown.forEach(c => { c.core = new Set(c.members); });
  const fitTo = (i, c) => { let s = 0, n = 0; c.core.forEach(j => { if (j !== i) { s += model.sim[i][j]; n++; } }); return n ? s / n : 0; };
  const inCore = new Set(shown.flatMap(c => c.members));
  ideas.forEach((_, i) => {
    if (inCore.has(i)) return;
    let best = null, bestFit = JOIN_MIN;
    shown.forEach(c => { const f = fitTo(i, c); if (f > bestFit) { best = c; bestFit = f; } });
    if (best) best.members.push(i);
  });
  shown.forEach(c => {
    c.fit = new Map(c.members.map(i => [i, fitTo(i, c)]));
    c.members.sort((a, b) => c.fit.get(b) - c.fit.get(a));
  });
  model.clusters = shown;
  model.themes = sharedThemes(shown, model.otherClusters);
  renderYours();
  renderGroups();
  renderIdeas();
  renderSky();
}

// ---------- constellation map ----------
// Stars are ideas. A force-directed layout pulls similar ideas together
// (springs weighted by cosine similarity) and pushes all stars apart.
let layout = {};   // idea id -> {x, y} in 0..1, kept between renders so stars don't jump
const pinned = new Set(); // ids of stars someone has dragged; they stay where they were put until Reset

// One step of the force layout. Stars for which fixed(i) is true don't move.
function layoutStep(pos, springs, k, temp, fixed) {
  const n = pos.length, f = pos.map(() => ({ x: 0, y: 0 }));
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    let dx = pos[a].x - pos[b].x, dy = pos[a].y - pos[b].y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1e-3, r = (k * k) / d;
    dx /= d; dy /= d;
    f[a].x += dx * r; f[a].y += dy * r; f[b].x -= dx * r; f[b].y -= dy * r;
  }
  for (const sp of springs) {
    let dx = pos[sp.b].x - pos[sp.a].x, dy = pos[sp.b].y - pos[sp.a].y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1e-3, att = (d * d / k) * sp.w * 0.5;
    dx /= d; dy /= d;
    f[sp.a].x += dx * att; f[sp.a].y += dy * att; f[sp.b].x -= dx * att; f[sp.b].y -= dy * att;
  }
  pos.forEach((p, i) => {
    if (fixed(i)) return;
    f[i].x += (0.5 - p.x) * 2.2 * k; f[i].y += (0.5 - p.y) * 2.2 * k; // gravity keeps separate groups in view
    const m = Math.hypot(f[i].x, f[i].y) || 1, step = Math.min(m, temp);
    p.x = Math.max(-0.05, Math.min(1.05, p.x + (f[i].x / m) * step));
    p.y = Math.max(-0.05, Math.min(1.05, p.y + (f[i].y / m) * step));
  });
}
let sky = null;    // {edges, color} for drawing
const view = { k: 1, x: 0, y: 0 }; // map zoom (k) and pan (x, y), see zoomAt

function renderSky() {
  const n = ideas.length;
  const color = new Array(n).fill('#8d96c4');
  model.clusters.forEach((c, k) => c.members.forEach(i => { color[i] = GROUP_COLORS[k % GROUP_COLORS.length]; }));

  // Each idea links to its 3 closest neighbours above a minimum similarity.
  const seen = new Set(), edges = [];
  for (let i = 0; i < n; i++) {
    model.similarTo(i, { limit: 3, min: 0.07 }).forEach(m => {
      const key = Math.min(i, m.index) + '|' + Math.max(i, m.index);
      if (!seen.has(key)) { seen.add(key); edges.push({ a: i, b: m.index, s: m.score }); }
    });
  }

  // Fruchterman-Reingold layout: every pair of stars repels, linked stars attract
  // in proportion to their similarity, and members of the same group attract a little.
  const groupOf = new Array(n).fill(-1);
  model.clusters.forEach((c, k) => c.members.forEach(i => { groupOf[i] = k; }));
  const springs = edges.map(e => ({ a: e.a, b: e.b, w: 1 + e.s * 8 }));
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    if (groupOf[a] >= 0 && groupOf[a] === groupOf[b]) springs.push({ a, b, w: 1.5 });
  }
  const pos = ideas.map((x, i) => layout[x.id] ? { ...layout[x.id] }
    : { x: 0.5 + 0.35 * Math.cos(i * 2.39996) * Math.sqrt((i + 1) / (n + 1)), y: 0.5 + 0.35 * Math.sin(i * 2.39996) * Math.sqrt((i + 1) / (n + 1)) });
  const k = 0.55 * Math.sqrt(1 / Math.max(n, 1));
  starDrag = null; // indexes change when the board updates
  const ITER = 400, isPinned = i => pinned.has(ideas[i].id);
  for (let it = 0; it < ITER; it++) layoutStep(pos, springs, k, 0.08 * (1 - it / ITER) + 0.002, isPinned);
  // Stretch the result to fill the drawing area evenly (unless someone has placed stars by hand).
  if (n > 1 && !pinned.size) {
    const xs = pos.map(p => p.x), ys = pos.map(p => p.y);
    // Scale to the middle 92% of stars, so a few far-off unconnected stars don't squeeze the rest
    // into the centre; stragglers are kept just inside the edge.
    const q = (v, f) => { const s = [...v].sort((a, b) => a - b); return s[Math.round(f * (s.length - 1))]; };
    const cut = n >= 20 ? 0.04 : 0;
    const x0 = q(xs, cut), x1 = q(xs, 1 - cut), y0 = q(ys, cut), y1 = q(ys, 1 - cut);
    const fit = (v, a, b) => Math.max(-0.03, Math.min(1.03, (v - a) / ((b - a) || 1)));
    pos.forEach(p => { p.x = fit(p.x, x0, x1); p.y = fit(p.y, y0, y1); });
  }
  layout = {};
  ideas.forEach((x, i) => { layout[x.id] = pos[i]; });
  // Brightness: how strongly each idea connects to the rest of the board
  // (sum of its overlaps with other ideas), scaled so the best-connected star is brightest.
  const reach = ideas.map((_, i) => { let s = 0; for (let j = 0; j < n; j++) if (j !== i && model.sim[i][j] >= 0.07) s += model.sim[i][j]; return s; });
  const maxReach = Math.max(...reach, 1e-6);
  const glow = reach.map(r => Math.sqrt(r / maxReach)); // sqrt lifts mid-connected stars a little
  sky = { edges, color, glow, springs, k };

  const leg = model.clusters.map((c, k) =>
    `<span><i style="background:${GROUP_COLORS[k % GROUP_COLORS.length]}"></i>${esc(c.label.slice(0, 2).join(' · '))}</span>`).join('');
  $('legend').innerHTML = (myIds.size ? '<span><i style="background:#ffd23f"></i>Your ideas</span>' : '') + leg;
  drawSky();
}

// Deterministic background stars, so the sky looks the same on every redraw.
const BG_STARS = Array.from({ length: 90 }, (_, i) => {
  const r = k => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  return { x: r(1), y: r(2), s: 0.4 + r(3) * 1.1, o: 0.15 + r(4) * 0.45 };
});

let geo = null; // last drawing geometry, to turn a pointer position back into layout coordinates
function drawSky() {
  const svg = $('svg');
  if (!sky || !svg.clientWidth) return;
  const W = svg.clientWidth, H = svg.clientHeight, small = W < 520;
  const pad = small ? 30 : 44;
  const top = $('sky').querySelector('.cap').offsetHeight + 16 + pad;
  const bottom = H - $('legend').offsetHeight - 14 - pad;
  geo = { W, H, pad, top, bottom };
  const P = i => { const p = layout[ideas[i].id];
    const x = pad + (ideas.length > 1 ? p.x : 0.5) * (W - 2 * pad - 44), y = top + (ideas.length > 1 ? p.y : 0.5) * Math.max(40, bottom - top);
    return { x: (x - W / 2) * view.k + W / 2 + view.x, y: (y - H / 2) * view.k + H / 2 + view.y }; };
  const bg = BG_STARS.map(s => `<circle cx="${(s.x * W).toFixed(1)}" cy="${(s.y * H).toFixed(1)}" r="${s.s}" fill="#fff" opacity="${s.o}"/>`).join('');
  const lines = sky.edges.map(e => {
    const a = P(e.a), b = P(e.b);
    return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${sky.color[e.a] === sky.color[e.b] ? sky.color[e.a] : '#aab3e0'}" stroke-opacity="${(0.25 + e.s * 1.6).toFixed(2)}" stroke-width="${(0.8 + e.s * 9).toFixed(1)}" stroke-linecap="round"/>`;
  }).join('');
  const starScale = ideas.length > 80 ? 0.72 : ideas.length > 40 ? 0.86 : 1; // smaller stars on a busy board
  const stars = ideas.map((x, i) => {
    const c = P(i), mine = myIds.has(x.id), r = Math.round((mine ? 17 : (small ? 12 : 14)) * starScale);
    const fill = mine ? '#ffd23f' : sky.color[i], g = mine ? 1 : sky.glow[i];
    return `<g class="node" data-i="${i}" tabindex="0" role="button" aria-label="${esc(x.initials)}: ${esc(snippet(x.text, 80))}">
      ${g > 0.6 ? `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${(r + (14 + 16 * g) * starScale).toFixed(1)}" fill="url(#starGlow)" style="color:${fill}" opacity="${(g * 0.7).toFixed(2)}" pointer-events="none"/>` : ''}
      <circle class="halo${mine ? ' me' : ''}" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${(r + (4 + 10 * g) * starScale).toFixed(1)}" fill="${fill}" opacity="${(0.08 + 0.3 * g).toFixed(2)}"/>
      <circle class="core" cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${r}" fill="${fill}" fill-opacity="${(0.45 + 0.55 * g).toFixed(2)}"/>
      <text x="${c.x.toFixed(1)}" y="${(c.y + 4).toFixed(1)}" text-anchor="middle" font-size="${Math.max(8, Math.round((small ? 10 : 11) * starScale))}" font-weight="700" fill="${mine ? '#3a2c00' : '#fff'}" font-family="Familjen Grotesk, sans-serif" pointer-events="none">${esc(x.initials)}</text>
    </g>`;
  }).join('');
  const defs = '<defs><radialGradient id="starGlow"><stop offset="0" stop-color="currentColor" stop-opacity=".55"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient></defs>';
  svg.innerHTML = defs + bg + lines + stars;
}

const snippet = (t, n = 90) => (t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '').replace(/[.,;:!?]+$/, '') + '…' : t);
const tagChips = (tags, cls = '') => tags.map(t => `<span class="chip ${cls}">${esc(t)}</span>`).join('');
// Tags on your own ideas (and in the form) can be removed; your keywords are marked with a ✎.
const editChips = (tags, keywords, attr) => tags.map(t => {
  const kw = keywords.some(k => k.toLowerCase() === t.toLowerCase());
  return `<span class="chip edit${kw ? ' kw' : ''}">${kw ? '✎ ' : ''}${esc(t)}<button type="button" class="x" ${attr}="${esc(t)}" data-kw="${kw ? 1 : ''}" aria-label="Remove ${esc(t)}" title="Remove this tag">×</button></span>`;
}).join('');
let keywordsBlocked = false;
const dots = level => `<span class="dots" aria-hidden="true">${[1, 2, 3].map(n => `<i class="${n <= level ? 'on' : ''}"></i>`).join('')}</span>`;

function matchCard(m) {
  const other = ideas[m.index];
  const s = strength(m.score);
  return `<div class="match">
    <div class="head"><span class="name">${esc(other.initials)}${myIds.has(other.id) ? '<span class="mine-badge">You</span>' : ''}</span>
      <span class="strength">${dots(s.level)} ${s.label}</span></div>
    <p>${esc(other.text)}</p>
    ${m.shared.length ? `<div class="chips">${tagChips(m.shared, 'shared')}</div>` : ''}
  </div>`;
}

function renderYours() {
  const mine = ideas.map((x, i) => [x, i]).filter(([x]) => myIds.has(x.id));
  if (!mine.length) {
    $('yourMatches').innerHTML = '<p class="empty">Share an idea and the people whose ideas overlap most with yours will show up here, along with the words you have in common.</p>';
    return;
  }
  $('yourMatches').innerHTML = mine.map(([x, i]) => {
    const list = model.similarTo(i, { limit: 5, exclude: j => myIds.has(ideas[j].id) });
    return `<div class="forIdea">For your idea “${esc(snippet(x.text, 70))}”</div>` +
      (list.length ? list.map(matchCard).join('') : '<p class="empty" style="margin-top:8px">No close matches yet. Check back as more people share ideas.</p>');
  }).join('');
}

// Concepts shared by at least two members: what a planning group could build its session around.
function sharedConcepts(members) {
  const count = new Map();
  members.forEach(i => (model.conceptsOf[i] || []).forEach(c => count.set(c, (count.get(c) || 0) + 1)));
  return [...count].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6);
}

// Group cards show their closest few ideas; "Show all" expands the rest. Which cards are open
// is remembered (by group name) when the board updates.
const GROUP_PREVIEW = 5;
const openGroups = new Set();
const moreLabel = (open, n, all = false) => open ? 'Show fewer' : `Show all ${n} ${n === 1 ? 'idea' : 'ideas'}`;
$('groups').addEventListener('toggle', e => {
  const d = e.target;
  if (d.matches && d.matches('details.resp')) { if (d.open) openResp.add(d.dataset.resp); else openResp.delete(d.dataset.resp); return; }
  if (!d.matches || !d.matches('details.more')) return;
  if (d.open) openGroups.add(d.dataset.key); else openGroups.delete(d.dataset.key);
  const n = d.dataset.key === 'rest' ? d.querySelectorAll(':scope > ul > li').length : d.closest('article').querySelectorAll('.resp').length;
  d.querySelector('summary').textContent = moreLabel(d.open, n);
}, true);

// A response in a group: the start of it, which expands to the full text with a link to the
// response in the list below (where its similar ideas open).
const openResp = new Set();
function respItem(i, extra = '') {
  const x = ideas[i], full = snippet(x.text) !== x.text;
  return `<li><details class="resp" data-resp="${esc(x.id)}"${openResp.has(x.id) ? ' open' : ''}>
    <summary><b>${esc(x.initials)}:</b> <span class="rs">${esc(snippet(x.text))}</span>${extra}</summary>
    ${full ? `<p class="rfull">${esc(x.text)}</p>` : ''}
    <button type="button" class="linkbtn" data-jump="${i}">Go to this response ↓</button>
  </details></li>`;
}
const personLink = (i, color) =>
  `<button type="button" class="person" data-jump="${i}" title="${esc(snippet(ideas[i].text, 120))}"><i style="background:${color}"></i>${esc(ideas[i].initials)}</button>`;

function renderGroups() {
  if (!model.clusters.length) {
    $('groups').innerHTML = '<p class="empty">Groups appear once a few related ideas are on the board.</p>';
    return;
  }
  const cards = model.clusters.map((c, k) => {
    const shared = sharedConcepts(c.members), key = c.label.join('|');
    const li = i => respItem(i, c.core.has(i) ? '' : ' <span class="fitTag">close match</span>');
    return `
    <article class="group" style="border-top-color:${GROUP_COLORS[k % GROUP_COLORS.length]}">
      <h3>${esc(c.label.join(' · '))}</h3>
      <div class="n">${c.members.length} ideas${c.members.length > c.core.size ? ` · ${c.core.size} core, ${c.members.length - c.core.size} close ${c.members.length - c.core.size === 1 ? 'match' : 'matches'}` : ''} · closest fit first</div>
      ${shared.length ? `<div class="concepts"><span>Shared concepts</span><div class="chips">${shared.map(([name, n]) =>
        `<span class="chip shared">${esc(name)} <b>${n}/${c.members.length}</b></span>`).join('')}</div></div>` : ''}
      <ul>${c.members.slice(0, GROUP_PREVIEW).map(li).join('')}</ul>
      ${c.members.length > GROUP_PREVIEW ? `<details class="more" data-key="${esc(key)}"${openGroups.has(key) ? ' open' : ''}>
        <summary>${moreLabel(openGroups.has(key), c.members.length)}</summary>
        <ul>${c.members.slice(GROUP_PREVIEW).map(li).join('')}</ul>
      </details>` : ''}
    </article>`;
  }).join('');

  // Everyone with no close match to any group.
  const inShown = new Set(model.clusters.flatMap(c => c.members));
  const rest = ideas.map((_, i) => i).filter(i => !inShown.has(i));
  const restCard = rest.length ? `
    <article class="group" style="border-top-color:#8d96c4">
      <h3>Not in a group yet</h3>
      <div class="n">${rest.length} ${rest.length === 1 ? 'idea' : 'ideas'} with no close match to a group yet</div>
      <div class="og-people">${rest.map(i => personLink(i, '#8d96c4')).join('')}</div>
      <details class="more" data-key="rest"${openGroups.has('rest') ? ' open' : ''}>
        <summary>${moreLabel(openGroups.has('rest'), rest.length, true)}</summary>
        <ul>${rest.map(i => respItem(i)).join('')}</ul>
      </details>
    </article>` : '';
  // Smaller clusters that didn't make the main groups: listed briefly as other possible sessions.
  const groupOf = new Map();
  model.clusters.forEach((c, k) => c.members.forEach(i => groupOf.set(i, k)));
  const otherList = [...model.otherClusters, ...model.themes];
  const others = otherList.length ? `
    <section class="otherGroups">
      <h3>Other possible groups</h3>
      <p class="sub">Smaller clusters and shared themes that could plan a session of their own. The dot shows which group above each person is in now; tap initials to read their response.</p>
      <ul>${otherList.map(c => {
        const shared = c.theme ? [] : sharedConcepts(c.members).slice(0, 3);
        return `<li><div class="og-head"><b>${esc(c.label.slice(0, 3).join(' · '))}</b> <span class="og-n">${c.theme ? `theme · ${c.people} people` : `${c.members.length} ideas`}</span></div>
          ${shared.length ? `<div class="chips">${shared.map(([name, n]) => `<span class="chip shared">${esc(name)} <b>${n}/${c.members.length}</b></span>`).join('')}</div>` : ''}
          <div class="og-people">${c.members.map(i => { const k = groupOf.get(i);
            return personLink(i, k === undefined ? '#8d96c4' : GROUP_COLORS[k % GROUP_COLORS.length]); }).join('')}</div></li>`;
      }).join('')}</ul>
    </section>` : '';
  $('groups').innerHTML = cards + restCard + others;
}

// Under your own ideas: add a keyword, or bring back tags you removed.
function keywordTools(x, i) {
  const full = model.keywords[i].length >= MAX_KEYWORDS;
  return `<form class="kwTools" data-kwform="${esc(x.id)}">
    ${full ? '' : `<input name="kw" maxlength="${KEYWORD_LENGTH}" placeholder="Add a keyword" aria-label="Add a keyword to this idea"><button type="submit" class="ghost small">Add</button>`}
    ${x.hidden?.length ? `<button type="button" class="linkbtn" data-restore="${esc(x.id)}">Bring back ${x.hidden.length} removed ${x.hidden.length === 1 ? 'tag' : 'tags'}</button>` : ''}
    <span class="kwMsg" role="status"></span>
  </form>`;
}

async function changeIdea(id, patch, msgEl) {
  try {
    await updateIdea(id, patch);
  } catch (e) {
    console.error(e);
    if (msgEl) msgEl.textContent = e.code === 'permission-denied'
      ? 'This change wasn’t allowed. Keywords can only be changed from the browser the idea was shared from.'
      : 'That change could not be saved. Check your connection and try again.';
  }
}

function renderIdeas() {
  const q = $('search').value.trim().toLowerCase();
  const rows = ideas.map((x, i) => [x, i]).filter(([x, i]) =>
    !q || [x.initials, x.text, model.tags[i].join(' ')].join(' ').toLowerCase().includes(q));
  $('count').textContent = q ? `${rows.length} of ${ideas.length}` : `${ideas.length} ${ideas.length === 1 ? 'idea' : 'ideas'}`;
  if (!rows.length) {
    $('ideas').innerHTML = `<li class="empty">${q ? 'No ideas match that search.' : 'No ideas yet. Be the first to share one.'}</li>`;
    return;
  }
  $('ideas').innerHTML = rows.map(([x, i]) => {
    const sim = model.similarTo(i, { limit: 4 });
    const open = openSimilar.has(x.id);
    return `<li data-id="${esc(x.id)}">
      <div class="by"><b style="color:var(--ink)">${esc(x.initials)}</b>${myIds.has(x.id) ? '<span class="mine-badge">You</span>' : ''}${x.sample ? ' · sample' : ''} · ${new Date(x.at).toLocaleDateString()}</div>
      <p>${esc(x.text)}</p>
      <div class="row">
        <div class="chips">${canEdit(x) ? editChips(model.tags[i], model.keywords[i], 'data-untag') : tagChips(model.tags[i])}</div>
        ${sim.length ? `<button class="ghost" data-sim="${esc(x.id)}" aria-expanded="${open}">${open ? 'Hide' : 'Show'} similar ideas (${sim.length})</button>` : ''}
      </div>
      ${canEdit(x) ? keywordTools(x, i) : ''}
      ${open ? `<div class="similar">${sim.map(matchCard).join('')}</div>` : ''}
    </li>`;
  }).join('');
}

const skyRO = new ResizeObserver(() => drawSky());
skyRO.observe($('svg'));

function showTip(i, x, y) {
  const tip = $('tip'), box = $('sky').getBoundingClientRect(), idea = ideas[i];
  tip.textContent = '';
  const b = document.createElement('b'); b.textContent = idea.initials + (myIds.has(idea.id) ? ' (you)' : ''); tip.append(b);
  const p = document.createElement('div'); p.textContent = snippet(idea.text, 140); tip.append(p);
  const t = document.createElement('div'); t.className = 't'; t.textContent = model.tags[i].join(' · '); tip.append(t);
  let left = x - box.left + 14, top = y - box.top + 14;
  if (left > box.width - 270) left = x - box.left - 270;
  if (top > box.height - 120) top = y - box.top - 120;
  tip.style.left = Math.max(8, left) + 'px'; tip.style.top = Math.max(8, top) + 'px'; tip.style.opacity = 1;
}
$('svg').addEventListener('pointermove', e => {
  const g = e.target.closest('.node');
  if (g) showTip(+g.dataset.i, e.clientX, e.clientY); else $('tip').style.opacity = 0;
});
$('svg').addEventListener('pointerleave', () => { $('tip').style.opacity = 0; });
$('svg').addEventListener('focusin', e => {
  const g = e.target.closest('.node'); if (!g) return;
  const r = g.getBoundingClientRect(); showTip(+g.dataset.i, r.right, r.top);
});
$('svg').addEventListener('focusout', () => { $('tip').style.opacity = 0; });
function jumpTo(i) {
  const id = ideas[i].id;
  $('search').value = '';
  openSimilar.add(id);
  renderIdeas();
  const li = document.querySelector(`#ideas > li[data-id="${CSS.escape(id)}"]`);
  if (li) { li.scrollIntoView({ behavior: 'smooth', block: 'center' }); li.classList.remove('flash'); void li.offsetWidth; li.classList.add('flash'); }
}
$('svg').addEventListener('click', e => {
  if (dragged) return; // the pointer was dragging the map, not tapping a star
  const g = e.target.closest('.node'); if (!g) return;
  if (document.fullscreenElement) document.exitFullscreen().then(() => jumpTo(+g.dataset.i)); else jumpTo(+g.dataset.i);
});

// ---------- map zoom and pan ----------
// Zooming spreads the stars apart (they keep their size), so crowded groups can be read.
const ZOOM_MIN = 1, ZOOM_MAX = 8;
function zoomAt(factor, cx, cy) {
  const svg = $('svg'), W = svg.clientWidth, H = svg.clientHeight;
  if (cx === undefined) { cx = W / 2; cy = H / 2; }
  const k = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, view.k * factor));
  // Keep the point under the cursor in place.
  view.x = cx - W / 2 - (cx - W / 2 - view.x) * (k / view.k);
  view.y = cy - H / 2 - (cy - H / 2 - view.y) * (k / view.k);
  view.k = k;
  clampView();
}
function clampView() {
  const svg = $('svg'), W = svg.clientWidth, H = svg.clientHeight;
  if (view.k === 1) { view.x = 0; view.y = 0; }
  const mx = W * (view.k - 1) / 2 + W * 0.25, my = H * (view.k - 1) / 2 + H * 0.25;
  view.x = Math.max(-mx, Math.min(mx, view.x));
  view.y = Math.max(-my, Math.min(my, view.y));
  svg.classList.toggle('zoomed', view.k > 1);
  $('tip').style.opacity = 0;
  drawSky();
}
$('zoomIn').addEventListener('click', () => zoomAt(1.5));
$('zoomOut').addEventListener('click', () => zoomAt(1 / 1.5));
$('zoomReset').addEventListener('click', () => { view.k = 1; clampView(); if (pinned.size) { pinned.clear(); renderSky(); } });
$('zoomFull').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else if ($('sky').requestFullscreen) $('sky').requestFullscreen();
});
if (!document.fullscreenEnabled) $('zoomFull').hidden = true;
document.addEventListener('fullscreenchange', () => {
  $('zoomFull').setAttribute('aria-label', document.fullscreenElement ? 'Exit full screen' : 'Full screen');
  $('zoomFull').title = $('zoomFull').getAttribute('aria-label');
});

// Ctrl/Cmd + scroll, and trackpad pinch (which browsers report as ctrl + wheel), zoom the map.
// A plain scroll still scrolls the page.
$('svg').addEventListener('wheel', e => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  const r = $('svg').getBoundingClientRect();
  zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

// Drag a star to move it (its links stay attached and its neighbours follow a little);
// drag the background to pan; two fingers to pinch-zoom.
const pointers = new Map();
let dragged = false, pinchDist = 0, starDrag = null, settleFrames = 0;

// Turn a pointer position into layout coordinates (the inverse of P in drawSky).
function toLayout(clientX, clientY) {
  const r = $('svg').getBoundingClientRect(), { W, H, pad, top, bottom } = geo;
  const bx = (clientX - r.left - W / 2 - view.x) / view.k + W / 2, by = (clientY - r.top - H / 2 - view.y) / view.k + H / 2;
  return { x: (bx - pad) / (W - 2 * pad - 44), y: (by - top) / Math.max(40, bottom - top) };
}
// Let the other stars relax around moved ones for a moment, a few layout steps per frame.
function settle() {
  if (settleFrames > 0) return void (settleFrames = Math.max(settleFrames, 45));
  settleFrames = 45;
  const tick = () => {
    if (!sky || ideas.length < 2) { settleFrames = 0; return; }
    const pos = ideas.map(x => layout[x.id]);
    const fixed = i => pinned.has(ideas[i].id) || (starDrag && starDrag.i === i);
    for (let s = 0; s < 2; s++) layoutStep(pos, sky.springs, sky.k, 0.006, fixed);
    drawSky();
    if (--settleFrames > 0 || starDrag) requestAnimationFrame(tick); else settleFrames = 0;
  };
  requestAnimationFrame(tick);
}

$('svg').addEventListener('pointerdown', e => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) dragged = false;
  const g = e.target.closest('.node');
  starDrag = pointers.size === 1 && g && geo && ideas.length > 1 ? { i: +g.dataset.i, pointerId: e.pointerId } : null;
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(a.x - b.x, a.y - b.y); }
});
$('svg').addEventListener('pointermove', e => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const now = { x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, now);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = $('svg').getBoundingClientRect();
    if (pinchDist) zoomAt(d / pinchDist, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
    pinchDist = d; dragged = true;
    return;
  }
  const dx = now.x - prev.x, dy = now.y - prev.y;
  if (!dragged && Math.hypot(dx, dy) < 3) { pointers.set(e.pointerId, prev); return; }
  if (starDrag && starDrag.pointerId === e.pointerId) {
    dragged = true;
    $('svg').classList.add('dragging');
    $('tip').style.opacity = 0;
    if (!$('svg').hasPointerCapture(e.pointerId)) $('svg').setPointerCapture(e.pointerId);
    const p = toLayout(now.x, now.y), id = ideas[starDrag.i].id;
    layout[id] = { x: Math.max(-0.05, Math.min(1.05, p.x)), y: Math.max(-0.05, Math.min(1.05, p.y)) };
    pinned.add(id);
    drawSky();
    settle();
    return;
  }
  if (view.k === 1 && e.pointerType === 'touch') return; // let the page scroll when not zoomed
  dragged = true;
  $('svg').classList.add('dragging');
  if (!$('svg').hasPointerCapture(e.pointerId)) $('svg').setPointerCapture(e.pointerId);
  view.x += dx; view.y += dy;
  clampView();
});
const endPointer = e => {
  pointers.delete(e.pointerId);
  if (starDrag && starDrag.pointerId === e.pointerId) starDrag = null;
  if (pointers.size < 2) pinchDist = 0;
  if (!pointers.size) $('svg').classList.remove('dragging');
};
$('svg').addEventListener('pointerup', endPointer);
$('svg').addEventListener('pointercancel', endPointer);
$('svg').addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const g = e.target.closest('.node'); if (g) { e.preventDefault(); jumpTo(+g.dataset.i); }
});

$('ideas').addEventListener('click', e => {
  const x = e.target.closest('[data-untag]'), r = e.target.closest('[data-restore]');
  if (x || r) {
    const li = e.target.closest('li[data-id]'), idea = ideas.find(d => d.id === li.dataset.id);
    const msg = li.querySelector('.kwMsg');
    if (r) return changeIdea(idea.id, { hidden: [] }, msg);
    const t = x.dataset.untag;
    if (x.dataset.kw) return changeIdea(idea.id, { keywords: idea.keywords.filter(k => k.toLowerCase() !== t.toLowerCase()) }, msg);
    return changeIdea(idea.id, { hidden: cleanHidden([...(idea.hidden || []), t]) }, msg);
  }
  const b = e.target.closest('[data-sim]');
  if (!b) return;
  const id = b.dataset.sim;
  openSimilar.has(id) ? openSimilar.delete(id) : openSimilar.add(id);
  renderIdeas();
});
$('ideas').addEventListener('submit', e => {
  const f = e.target.closest('[data-kwform]'); if (!f) return;
  e.preventDefault();
  const idea = ideas.find(d => d.id === f.dataset.kwform), msg = f.querySelector('.kwMsg');
  const add = cleanKeywords(f.kw.value.split(','));
  if (!add.length) { msg.textContent = 'Type a keyword of at least 2 letters.'; return; }
  const keywords = cleanKeywords([...idea.keywords, ...add]);
  const hidden = (idea.hidden || []).filter(h => !add.some(k => k.toLowerCase() === h));
  changeIdea(idea.id, { keywords, hidden }, msg);
});
$('search').addEventListener('input', renderIdeas);
$('groups').addEventListener('click', e => {
  const b = e.target.closest('[data-jump]');
  if (b) jumpTo(+b.dataset.jump);
});

// ---------- form ----------
// Letters only, uppercase, at most 4 (e.g. "j.s." -> "JS").
const cleanInitials = v => v.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4);
const countSentences = t => t.split(/[.!?]+(?:\s|$)/).filter(s => s.trim().split(/\s+/).length >= 2).length;

// Tags and keywords chosen while writing; saved with the idea.
let formKeywords = [], formHidden = [];
function updatePreview() {
  const t = $('fText').value;
  if (t.trim().length < 20 && !formKeywords.length) { $('preview').hidden = true; return; }
  const m = buildModel([...ideas, { text: t, keywords: formKeywords, hidden: formHidden }], { clusters: false });
  const tags = m.tags[m.size - 1];
  $('preview').hidden = false;
  $('previewTags').innerHTML = tags.length ? editChips(tags, m.keywords[m.size - 1], 'data-ftag') : '<span class="none">No tags yet</span>';
  $('fRestore').hidden = !formHidden.length;
  $('fRestore').textContent = `Bring back ${formHidden.length} removed ${formHidden.length === 1 ? 'tag' : 'tags'}`;
  $('fKwAdd').disabled = formKeywords.length >= MAX_KEYWORDS;
}
$('previewTags').addEventListener('click', e => {
  const x = e.target.closest('[data-ftag]'); if (!x) return;
  const t = x.dataset.ftag;
  if (x.dataset.kw) formKeywords = formKeywords.filter(k => k.toLowerCase() !== t.toLowerCase());
  else formHidden = cleanHidden([...formHidden, t]);
  updatePreview();
});
$('fRestore').addEventListener('click', () => { formHidden = []; updatePreview(); });
function addFormKeyword() {
  const add = cleanKeywords($('fKeyword').value.split(','));
  if (!add.length) return;
  formKeywords = cleanKeywords([...formKeywords, ...add]);
  formHidden = formHidden.filter(h => !add.some(k => k.toLowerCase() === h));
  $('fKeyword').value = '';
  updatePreview();
}
$('fKwAdd').addEventListener('click', addFormKeyword);
$('fKeyword').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addFormKeyword(); } });

let previewTimer = null;
$('fText').addEventListener('input', () => {
  const t = $('fText').value;
  const n = countSentences(t);
  const sEl = $('sentences');
  sEl.textContent = `${n} ${n === 1 ? 'sentence' : 'sentences'}${n > 4 ? ' · please keep it to two or three' : ''}`;
  sEl.className = n > 4 ? 'warn' : '';
  $('chars').textContent = `${t.length} / 600`;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(updatePreview, 300);
});

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  const initials = cleanInitials($('fInitials').value);
  const text = $('fText').value.trim().replace(/\s+/g, ' ');
  const err = msg => { $('formError').textContent = msg; };
  if (!initials) return err('Please add your initials.');
  if (text.length < 20) return err('Please describe your idea in at least a full sentence.');
  if (countSentences(text) > 4) return err('Please keep your idea to two or three sentences.');
  if (!addIdea) return err('The board is still connecting. Try again in a moment.');
  if (Date.now() - lastSubmit < 30000) return err('You just shared an idea. Please wait a few seconds before sharing another.');
  err('');
  $('submit').disabled = true;
  $('submit').textContent = 'Sharing…';
  try {
    addFormKeyword(); // a keyword typed but not yet added
    const id = await addIdea({ initials, text, keywords: formKeywords, hidden: formHidden });
    lastSubmit = Date.now();
    myIds.add(id);
    store.set('kindred.mine', [...myIds]);
    store.set('kindred.initials', initials);
    $('fText').value = '';
    formKeywords = []; formHidden = [];
    $('fText').dispatchEvent(new Event('input'));
    if (keywordsBlocked) { keywordsBlocked = false; setStatus('Your idea was saved, but the board isn’t set up to save keywords yet. Ask the organiser to update the Firestore rules.'); }
    refresh();
    $('yours').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (ex) {
    console.error(ex);
    err('That idea could not be saved. Check your connection and try again.');
  } finally {
    $('submit').disabled = false;
    $('submit').textContent = 'Share idea';
  }
});

$('fInitials').value = store.get('kindred.initials', '');
$('fInitials').addEventListener('input', e => { e.target.value = cleanInitials(e.target.value); });

// ---------- start ----------
const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
if (configured) startFirebase(); else startDemo();
