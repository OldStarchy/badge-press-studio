/* ---------- layers: a design is a background plus an ordered stack (bottom first) of image and text layers ---------- */
const IMG_FIELDS = ['img', 'iw', 'ih', 'w', 'x', 'y', 'rot', 'pixel', 'key'];
function newImageLayer(name) {
  return {
    id: uid(),
    kind: 'image',
    name: name || 'Image',
    hidden: false,
    img: null,
    iw: 1,
    ih: 1,
    w: S.cut,
    x: 0,
    y: 0,
    rot: 0,
    pixel: false,
    key: defKey(),
  };
}
function newTextLayer(mode, name, tpl) {
  const Rv = S.visible / 2,
    r = Rv - 1,
    h = Math.round(Rv * 0.7 * 2) / 2;
  return {
    id: uid(),
    kind: 'text',
    mode,
    name,
    hidden: false,
    tpl: tpl ?? '',
    font: 'Arial',
    weight: '700',
    style: 'normal',
    color: '#111111',
    outW: 0,
    outC: '#ffffff',
    lineH: 1.05,
    track: mode === 'arc' ? 0.04 : 0,
    box: { x: 0, y: 0, w: Math.round(2 * Math.sqrt(Math.max(1, r * r - (h / 2) ** 2)) * 2) / 2, h },
    align: 'center',
    valign: 'middle',
    keep: true,
    arc: {
      side: 'top',
      angle: 0,
      rOut: Math.round((Rv - 0.6) * 4) / 4,
      band: Math.round(Rv * 0.22 * 4) / 4,
      span: 160,
    },
    margin: 0.5,
    minPt: null,
    maxPt: null,
    warnPt: 6,
  };
}
/* text box layers expose x/y/w/rot like images (non-enumerable, so never saved) so drag, snap, zoom and nudge work unchanged */
function newShapeLayer(name) {
  return {
    id: uid(),
    kind: 'shape',
    name: name || 'Shape',
    hidden: false,
    opacity: 40,
    blend: 'source-over',
    shape: 'cover',
    color: '#000000',
    sides: 6,
    sw: S.visible,
    sh: S.visible,
    cx: 0,
    cy: 0,
    angle: 0,
    invert: false,
    soft: 0,
  };
}
/* shape layers expose x/y/w/rot like images (non-enumerable) so drag, snap, zoom, rotate and nudge work unchanged */
function hydrateShape(L) {
  if (L._h) return L;
  if (L.sw === undefined && L.r > 0) {
    L.sw = L.sh = L.r * 2;
  }
  delete L.r; // older shapes had one radius
  const dt = newShapeLayer('');
  for (const k in dt) if (L[k] === undefined) L[k] = dt[k];
  Object.defineProperty(L, '_h', { value: true });
  Object.defineProperties(L, {
    x: {
      get() {
        return this.cx;
      },
      set(v) {
        this.cx = v;
      },
    },
    y: {
      get() {
        return this.cy;
      },
      set(v) {
        this.cy = v;
      },
    },
    w: {
      get() {
        return this.sw;
      },
      set(v) {
        const k = Math.max(0.5, v) / this.sw;
        this.sw *= k;
        this.sh = Math.max(0.5, this.sh * k);
      },
    }, // zoom keeps the proportions
    rot: {
      get() {
        return this.angle;
      },
      set(v) {
        this.angle = v;
      },
    },
    iw: {
      get() {
        return this.sw;
      },
    },
    ih: {
      get() {
        return this.sh;
      },
    },
  });
  return L;
}
function hydrate(L) {
  if (L.opacity === undefined) L.opacity = 100;
  if (!L.blend) L.blend = 'source-over';
  if (L.kind === 'shape') return hydrateShape(L);
  if (L.kind !== 'text' || L._h) return L;
  const dt = newTextLayer(L.mode || 'box', '');
  for (const k in dt) if (L[k] === undefined) L[k] = dt[k];
  for (const k of ['box', 'arc']) L[k] = { ...dt[k], ...(L[k] || {}) };
  Object.defineProperty(L, '_h', { value: true });
  Object.defineProperties(L, {
    x: {
      get() {
        return this.box.x;
      },
      set(v) {
        this.box.x = v;
      },
    },
    y: {
      get() {
        return this.box.y;
      },
      set(v) {
        this.box.y = v;
      },
    },
    w: {
      get() {
        return this.box.w;
      },
      set(v) {
        const k = v / this.box.w;
        this.box.w = v;
        this.box.h = Math.max(0.5, this.box.h * k);
      },
    },
    rot: {
      get() {
        return 0;
      },
      set() {},
    },
    iw: {
      get() {
        return this.box.w;
      },
    },
    ih: {
      get() {
        return this.box.h;
      },
    },
  });
  return L;
}
function layersOf(d) {
  if (!Array.isArray(d.layers)) {
    d.layers = []; // migrate a single-image design
    if (d.img || d.iw > 1) {
      const L = newImageLayer('Image');
      for (const k of IMG_FIELDS) if (d[k] !== undefined) L[k] = d[k];
      L.id = d.id + '-img';
      d.layers.push(L);
    }
    for (const k of IMG_FIELDS) delete d[k];
    delete d.text;
  }
  if (!d.data || typeof d.data !== 'object') d.data = { cols: [], rows: [], preview: 0 };
  for (const L of d.layers) {
    hydrate(L);
    if (L.kind === 'image' && !L.key) L.key = defKey();
  }
  return d.layers;
}
const imageLayers = d => layersOf(d).filter(L => L.kind === 'image');
const textLayers = d => layersOf(d).filter(L => L.kind === 'text');
function curLayer(d = sel()) {
  if (!d) return null;
  const ls = layersOf(d);
  return ls.find(L => L.id === d.cur) || ls[ls.length - 1] || null;
}
const curImg = () => {
  const L = curLayer();
  return L && L.kind === 'image' ? L : null;
};
const curShape = () => {
  const L = curLayer();
  return L && L.kind === 'shape' ? L : null;
};
const curGeo = () => {
  const L = curLayer();
  return (
    L &&
    (L.kind === 'image'
      ? imgs.get(L.id)
        ? L
        : null
      : L.kind === 'shape'
        ? L.shape === 'cover'
          ? null
          : L
        : L.mode === 'box'
          ? L
          : null)
  );
}; // what drag / zoom / nudge move
/* colour key: rebuild the drawable image from the original with near-key pixels made transparent */
const defKey = () => ({ on: false, color: '#ffffff', tol: 12, fea: 0 });
const keyOf = L => L.key || (L.key = defKey());
function hexRGB(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function applyKey(d) {
  const raw = raws.get(d.id);
  if (!raw) {
    imgs.delete(d.id);
    return;
  }
  const k = keyOf(d);
  if (!k.on) {
    imgs.set(d.id, raw);
    return;
  }
  const c = document.createElement('canvas');
  c.width = d.iw;
  c.height = d.ih;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(raw, 0, 0, d.iw, d.ih);
  const id = g.getImageData(0, 0, d.iw, d.ih),
    p = id.data,
    [kr, kg, kb] = hexRGB(k.color),
    t = (k.tol / 100) * 441.673,
    f = (k.fea / 100) * 441.673;
  for (let i = 0; i < p.length; i += 4) {
    const dr = p[i] - kr,
      dg = p[i + 1] - kg,
      db = p[i + 2] - kb,
      dist = Math.sqrt(dr * dr + dg * dg + db * db);
    if (dist <= t) p[i + 3] = 0;
    else if (f > 0 && dist < t + f) p[i + 3] = Math.round((p[i + 3] * (dist - t)) / f);
  }
  g.putImageData(id, 0, 0);
  imgs.set(d.id, c);
}
let keyRaf = 0;
function keySoon(d) {
  cancelAnimationFrame(keyRaf);
  keyRaf = requestAnimationFrame(() => {
    applyKey(d);
    changed();
  });
}

/* background fills */
const defFill = () => ({
  type: 'solid',
  color: '#ffffff',
  stops: [
    { c: '#ffffff', p: 0 },
    { c: '#2E4FE0', p: 100 },
  ],
  angle: 90,
  repeat: 1,
  mirror: false,
});
const fillOf = d => d.fill || (d.fill = { ...defFill(), color: d.bg || '#ffffff' });
const hard = (a, b) => [
  { c: a, p: 0 },
  { c: a, p: 50 },
  { c: b, p: 50 },
  { c: b, p: 100 },
];
const PRESETS = [
  ['White', { type: 'solid', color: '#ffffff' }],
  ['Black', { type: 'solid', color: '#111111' }],
  [
    'Sunrise',
    {
      type: 'linear',
      angle: 180,
      repeat: 1,
      mirror: false,
      stops: [
        { c: '#FFC371', p: 0 },
        { c: '#FF5F6D', p: 100 },
      ],
    },
  ],
  [
    'Deep sea',
    {
      type: 'linear',
      angle: 160,
      repeat: 1,
      mirror: false,
      stops: [
        { c: '#1BFFFF', p: 0 },
        { c: '#2E3192', p: 100 },
      ],
    },
  ],
  ['Candy stripes', { type: 'linear', angle: 45, repeat: 9, mirror: false, stops: hard('#ffffff', '#E63946') }],
  [
    'Glow',
    {
      type: 'radial',
      repeat: 1,
      mirror: false,
      stops: [
        { c: '#FFF7C2', p: 0 },
        { c: '#FFB347', p: 60 },
        { c: '#C0392B', p: 100 },
      ],
    },
  ],
  ['Target', { type: 'radial', repeat: 5, mirror: false, stops: hard('#D62828', '#ffffff') }],
  [
    'Ripple',
    {
      type: 'radial',
      repeat: 6,
      mirror: true,
      stops: [
        { c: '#1D3557', p: 0 },
        { c: '#A8DADC', p: 100 },
      ],
    },
  ],
  ['Sunburst rays', { type: 'conic', angle: 0, repeat: 16, mirror: false, stops: hard('#FFD23F', '#FF9F1C') }],
  [
    'Soft rays',
    {
      type: 'conic',
      angle: 0,
      repeat: 12,
      mirror: true,
      stops: [
        { c: '#7B2FF7', p: 0 },
        { c: '#F107A3', p: 100 },
      ],
    },
  ],
  [
    'Colour wheel',
    {
      type: 'conic',
      angle: 0,
      repeat: 1,
      mirror: false,
      stops: ['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ff0000'].map((c, i) => ({
        c,
        p: Math.round((i / 6) * 100),
      })),
    },
  ],
];
function addStops(g, f) {
  const st = [...f.stops].sort((a, b) => a.p - b.p),
    N = Math.max(1, f.repeat | 0);
  for (let k = 0; k < N; k++) {
    const seq = f.mirror && k % 2 ? st.map(s => ({ c: s.c, p: 100 - s.p })).reverse() : st;
    for (const s of seq) g.addColorStop(Math.min(1, Math.max(0, (k + s.p / 100) / N)), s.c);
  }
}
function bgStyle(ctx, d, cx, cy, s) {
  const f = fillOf(d);
  if (f.type === 'solid') return f.color;
  const Rc = (S.cut / 2) * s,
    a = ((f.angle || 0) * Math.PI) / 180;
  let g;
  if (f.type === 'linear') {
    const vx = Math.sin(a) * Rc,
      vy = -Math.cos(a) * Rc;
    g = ctx.createLinearGradient(cx - vx, cy - vy, cx + vx, cy + vy);
  } else if (f.type === 'radial') g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Rc);
  else {
    if (!ctx.createConicGradient) return f.stops[0].c;
    g = ctx.createConicGradient(a - Math.PI / 2, cx, cy);
  }
  addStops(g, f);
  return g;
}
const sel = () => designs.find(d => d.id === selId);
