const $ = s => document.querySelector(s);
const PAPERS = { a4: [210, 297], letter: [215.9, 279.4] };
const DPR = () => Math.min(window.devicePixelRatio || 1, 3);
function load(k, def) {
  try {
    const v = localStorage.getItem(k);
    return v ? { ...def, ...JSON.parse(v) } : def;
  } catch (e) {
    return def;
  }
}
function store(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch (e) {}
}
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

let S = load('bp.settings', {
  cut: 44,
  visible: 32,
  paper: 'a4',
  margin: 5,
  gap: 1,
  ring: true,
  emptyGuides: true,
  scaleBar: true,
  ticks: true,
  bleed: 0,
  cutColor: '#000000',
  cutAlpha: 100,
  cutW: 0.3,
  guideColor: '#000000',
  guideAlpha: 20,
  guideW: 0.1,
  pvZoom: 'small',
  zoomAt: 'mouse',
  rotAt: 'image',
  touchMode: 'move',
  moveSnap: true,
  anchor: { x: 0, y: 0 },
  tab: 'design',
  ovs: 0,
  ovsUnit: 'px',
});
if (S.tickMode == null) S.tickMode = S.ticks === false ? 'none' : '30';
if (S.fold == null) S.fold = 1.5;
S.fold = Math.max(0.5, S.fold);
let qty = load('bp.qty', {});
let designs = [],
  selId = null;
const imgs = new Map(); // keyed by image-layer id

/* ---------- storage (IndexedDB, per browser) ---------- */
const DB = {
  db: null,
  async open() {
    try {
      this.db = await new Promise((res, rej) => {
        const r = indexedDB.open('badge-press', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('designs', { keyPath: 'id' });
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    } catch (e) {
      this.db = null;
    }
  },
  async all() {
    if (!this.db) return [];
    try {
      return await new Promise((res, rej) => {
        const q = this.db.transaction('designs').objectStore('designs').getAll();
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      });
    } catch (e) {
      return [];
    }
  },
  put(d) {
    try {
      this.db && this.db.transaction('designs', 'readwrite').objectStore('designs').put(d);
    } catch (e) {}
  },
  del(id) {
    try {
      this.db && this.db.transaction('designs', 'readwrite').objectStore('designs').delete(id);
    } catch (e) {}
  },
  clear() {
    try {
      this.db && this.db.transaction('designs', 'readwrite').objectStore('designs').clear();
    } catch (e) {}
  },
};
const timers = {};
function saveSoon(d) {
  clearTimeout(timers[d.id]);
  timers[d.id] = setTimeout(() => DB.put(d), 350);
  scheduleCommit(d);
}

/* ---------- undo / redo: edits settle into one step after a short pause ---------- */
const undoStack = [],
  redoStack = [],
  lastState = {},
  commitT = {};
/* snapshots deep-copy everything except image data URLs, which stay as shared (immutable) strings */
function snap(d) {
  const pool = [];
  const j = JSON.stringify(d, (k, v) =>
    k === 'img' && typeof v === 'string' ? (pool.push(v), '\u0000' + (pool.length - 1)) : v
  );
  return JSON.parse(j, (k, v) => (k === 'img' && typeof v === 'string' && v[0] === '\u0000' ? pool[+v.slice(1)] : v));
}
const imgTag = new Map();
let imgTagN = 0;
const tagOf = v => {
  let t = imgTag.get(v);
  if (!t) {
    t = '#' + ++imgTagN;
    imgTag.set(v, t);
  }
  return t;
};
function sameState(a, b) {
  const f = (k, v) =>
    k === 'cur' || k === 'preview' ? undefined : k === 'img' && typeof v === 'string' ? tagOf(v) : v; // selection and preview row aren't undo steps
  return JSON.stringify(a, f) === JSON.stringify(b, f);
}
function scheduleCommit(d) {
  clearTimeout(commitT[d.id]);
  commitT[d.id] = setTimeout(() => commit(d.id), 450);
  syncUndo();
}
function commit(id) {
  clearTimeout(commitT[id]);
  delete commitT[id];
  const d = designs.find(x => x.id === id);
  if (!d) return;
  const cur = snap(d),
    prev = lastState[id];
  lastState[id] = cur;
  if (!prev || sameState(prev, cur)) return;
  undoStack.push({ type: 'edit', id, state: prev });
  if (undoStack.length > 200) undoStack.shift();
  redoStack.length = 0;
  syncUndo();
}
function flushCommits() {
  Object.keys(commitT).forEach(commit);
}
async function restore(d, state) {
  for (const k of Object.keys(d)) if (!(k in state)) delete d[k];
  Object.assign(d, snap(state));
  layersOf(d);
  lastState[d.id] = snap(d);
  DB.put(d);
  await Promise.all(imageLayers(d).map(L => (rawSrc.get(L.id) !== L.img ? loadImg(L) : applyKey(L))));
  $('#stops').dataset.for = '';
  select(d.id);
}
function removeDesign(d) {
  const e = { type: 'del', design: snap(d), index: designs.indexOf(d), qty: qty[d.id] };
  designs = designs.filter(x => x.id !== d.id);
  DB.del(d.id);
  for (const L of imageLayers(d)) {
    imgs.delete(L.id);
    raws.delete(L.id);
  }
  delete qty[d.id];
  store('bp.qty', qty);
  select(designs[0]?.id || null);
  return e;
}
async function step(from, to) {
  flushCommits();
  const e = from.pop();
  if (!e) {
    syncUndo();
    return;
  }
  if (e.type === 'edit') {
    const d = designs.find(x => x.id === e.id);
    if (!d) {
      syncUndo();
      return;
    }
    to.push({ type: 'edit', id: d.id, state: snap(d) });
    await restore(d, e.state);
  } else if (e.type === 'del') {
    const d = snap(e.design);
    designs.splice(Math.min(e.index, designs.length), 0, d);
    if (e.qty) qty[d.id] = e.qty;
    store('bp.qty', qty);
    layersOf(d);
    DB.put(d);
    lastState[d.id] = snap(d);
    await Promise.all(imageLayers(d).map(loadImg));
    to.push({ type: 'undel', id: d.id });
    select(d.id);
  } else if (e.type === 'undel') {
    const d = designs.find(x => x.id === e.id);
    if (d) to.push(removeDesign(d));
  }
  syncUndo();
  if (S.tab === 'sheet') renderSheet();
}
const undo = () => step(undoStack, redoStack),
  redo = () => step(redoStack, undoStack);
$('#undoBtn').onclick = undo;
$('#redoBtn').onclick = redo;
function syncUndo() {
  const u = $('#undoBtn'),
    r = $('#redoBtn');
  if (!u) return;
  u.disabled = !undoStack.length && !Object.keys(commitT).length;
  r.disabled = !redoStack.length;
}
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k !== 'z' && k !== 'y') return;
  const t = e.target;
  if (t.closest && t.closest('input,textarea,select,[contenteditable="true"]')) return;
  if (S.tab !== 'design') return;
  e.preventDefault();
  if (k === 'y' || e.shiftKey) redo();
  else undo();
});
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const raws = new Map(),
  rawSrc = new Map();
function loadImg(L) {
  if (!L || !L.img) {
    if (L) {
      imgs.delete(L.id);
      raws.delete(L.id);
      rawSrc.delete(L.id);
    }
    return Promise.resolve();
  }
  const src = L.img;
  return new Promise(res => {
    const im = new Image();
    im.onload = () => {
      raws.set(L.id, im);
      rawSrc.set(L.id, src);
      applyKey(L);
      res();
    };
    im.onerror = () => res();
    im.src = src;
  });
}
