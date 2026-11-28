/* ---------- text layers + badge data ("mail merge"): one badge per data row ---------- */
const PT = 25.4 / 72; // 1 pt in mm
const SYSTEM_FONTS = [
  'Arial',
  'Helvetica',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Georgia',
  'Times New Roman',
  'Garamond',
  'Courier New',
  'Impact',
  'Comic Sans MS',
  'system-ui',
];
const GOOGLE_SUGGEST = [
  'Bebas Neue',
  'Oswald',
  'Anton',
  'Roboto',
  'Roboto Condensed',
  'Montserrat',
  'Poppins',
  'Inter',
  'Lato',
  'Open Sans',
  'Nunito',
  'Fredoka',
  'Raleway',
  'Playfair Display',
  'Merriweather',
  'Cinzel',
  'Lobster',
  'Pacifico',
  'Caveat',
  'Permanent Marker',
  'Bangers',
  'Luckiest Guy',
  'Righteous',
  'Press Start 2P',
  'VT323',
  'Silkscreen',
  'Pixelify Sans',
];
$('#fontList').innerHTML = [...SYSTEM_FONTS, ...GOOGLE_SUGGEST].map(f => `<option value="${f}">`).join('');

/* ----- data rows → entries. A row whose first cell starts with @ is a directive for the rows below it ----- */
const isDirRow = r =>
  String((r && r[0]) ?? '')
    .trim()
    .startsWith('@');
const hasRows = d => textLayers(d).length > 0 && d.data.rows.some(r => !isDirRow(r) && r.some(c => String(c).trim()));
const styleOf = L => ({ font: L.font, weight: L.weight, style: L.style, color: L.color });
const DIRECTIVE =
  /^@(?:([^.@]+?)\.)?(font|weight|italic|upright|normal|roman|style|color|colour|copies|reset)\b\s*(.*)$/i;
const entryCache = new WeakMap();
function entriesOf(d) {
  const tls = textLayers(d),
    dt = d.data;
  const key = JSON.stringify([dt.cols, dt.rows, tls.map(L => [L.id, L.name, L.font, L.weight, L.style, L.color])]);
  const c = entryCache.get(d);
  if (c && c.key === key) return c.list;
  const list = parseEntries(d, tls);
  entryCache.set(d, { key, list });
  return list;
}
function parseEntries(d, tls) {
  const dt = d.data,
    out = [];
  out.problems = [];
  const base = () => Object.fromEntries(tls.map(L => [L.id, styleOf(L)]));
  let styles = base(),
    copies = 1;
  if (!hasRows(d)) {
    out.push({ vals: null, styles, copies: 1, row: -1, index: 0 });
    return out;
  }
  dt.rows.forEach((r, i) => {
    if (isDirRow(r)) {
      const cell = String(r[0]).trim(),
        m = cell.match(DIRECTIVE);
      if (!m) {
        out.problems.push({ row: i, msg: `“${cell.slice(0, 30)}” isn't a directive I know` });
        return;
      }
      const [, target, kw0, v0] = m,
        kw = kw0.toLowerCase();
      let v = (v0 || String(r[1] ?? '')).trim().replace(/^["']|["']$/g, ''); // value can sit in the next cell
      let targets = tls;
      if (target) {
        const t = tls.filter(L => L.name.trim().toLowerCase() === target.trim().toLowerCase());
        if (!t.length) {
          out.problems.push({ row: i, msg: `no text layer called “${target}”` });
          return;
        }
        targets = t;
      }
      const set = (k, val) => {
        for (const L of targets) styles[L.id] = { ...styles[L.id], [k]: val };
      };
      if (kw === 'font') {
        if (v) set('font', v);
        else out.problems.push({ row: i, msg: '@font needs a font name' });
      } else if (kw === 'weight') {
        const w =
          {
            thin: '100',
            light: '300',
            normal: '400',
            regular: '400',
            medium: '500',
            semibold: '600',
            bold: '700',
            black: '900',
          }[v.toLowerCase()] || (/^[1-9]00$/.test(v) ? v : null);
        if (w) set('weight', w);
        else out.problems.push({ row: i, msg: `@weight “${v}” isn't 100–900, bold or normal` });
      } else if (kw === 'italic') set('style', 'italic');
      else if (kw === 'upright' || kw === 'normal' || kw === 'roman') set('style', 'normal');
      else if (kw === 'style') set('style', /italic/i.test(v) ? 'italic' : 'normal');
      else if (kw === 'color' || kw === 'colour') {
        const h = normHex(v);
        if (h) set('color', h);
        else out.problems.push({ row: i, msg: `@color “${v}” isn't a hex colour` });
      } else if (kw === 'copies') {
        const n = parseInt(v);
        if (n >= 0) copies = Math.min(999, n);
        else out.problems.push({ row: i, msg: '@copies needs a number' });
      } else if (kw === 'reset') {
        if (target) {
          const b = base();
          for (const L of targets) styles[L.id] = b[L.id];
        } else {
          styles = base();
          copies = 1;
        }
      }
      return;
    }
    if (!r.some(c => String(c).trim())) return; // blank rows are skipped
    const vals = {};
    dt.cols.forEach((c, j) => {
      vals[c.trim().toLowerCase()] = String(r[j] ?? '');
    });
    out.push({ vals, styles: { ...styles }, copies, row: i, index: out.length });
  });
  if (!out.length) out.push({ vals: null, styles, copies: 1, row: -1, index: 0 });
  return out;
}
/* {Column} placeholders. Without data rows the placeholder shows its column name so the layout can be judged */
function fillTpl(L, e) {
  const missing = [];
  const text = String(L.tpl || '').replace(/\{([^{}]+)\}/g, (m, k) => {
    const key = k.trim().toLowerCase();
    if (!e || !e.vals) return k.trim();
    if (key in e.vals) return e.vals[key];
    missing.push(k.trim());
    return '';
  });
  return { text, missing };
}
const previewEntry = d => {
  const list = entriesOf(d);
  d.data.preview = Math.min(Math.max(0, d.data.preview | 0), list.length - 1);
  return list[d.data.preview];
};

/* ----- ~ non-breaking space, | line break, \ escapes ----- */
function tokenize(text) {
  const paras = [[]];
  let word = '',
    esc = false;
  const endWord = () => {
    if (word) {
      paras[paras.length - 1].push(word);
      word = '';
    }
  };
  for (const ch of text) {
    if (esc) {
      word += ch;
      esc = false;
      continue;
    }
    if (ch === '\\') {
      esc = true;
      continue;
    }
    if (ch === '~' || ch === ' ') {
      word += ' ';
      continue;
    }
    if (ch === '|') {
      endWord();
      paras.push([]);
      continue;
    }
    if (ch === ' ' || ch === '\t') {
      endWord();
      continue;
    }
    word += ch;
  }
  if (esc) word += '\\';
  endWord();
  return paras;
}
const fontCss = (st, px) =>
  `${st.style === 'italic' ? 'italic' : 'normal'} ${st.weight || 400} ${px}px "${String(st.font || 'Arial').replace(/"/g, '')}", sans-serif`;
const mctx = document.createElement('canvas').getContext('2d'),
  metricCache = new Map();
function fontMetrics(st) {
  const k = fontCss(st, 100);
  let m = metricCache.get(k);
  if (m) return m;
  mctx.font = k;
  const t = mctx.measureText('Hgjé');
  m = {
    asc: (t.fontBoundingBoxAscent || t.actualBoundingBoxAscent || 90) / 100,
    desc: (t.fontBoundingBoxDescent || t.actualBoundingBoxDescent || 25) / 100,
    widths: new Map(),
    space: 0,
  };
  m.space = mctx.measureText(' ').width / 100;
  metricCache.set(k, m);
  return m;
}
function textW(st, m, w) {
  let v = m.widths.get(w);
  if (v === undefined) {
    mctx.font = fontCss(st, 100);
    v = mctx.measureText(w).width / 100;
    m.widths.set(w, v);
  }
  return v;
}

/* ----- layout: binary-search the biggest size that fits; results cached per text + settings ----- */
let fontGen = 0;
const layoutCache = new Map();
function layoutFor(d, L, e) {
  const st = (e && e.styles[L.id]) || styleOf(L),
    { text, missing } = fillTpl(L, e);
  const key = [
    text,
    fontCss(st, 1),
    L.mode,
    JSON.stringify(L.box),
    JSON.stringify(L.arc),
    L.align,
    L.valign,
    L.lineH,
    L.track,
    L.keep,
    L.margin,
    L.minPt,
    L.maxPt,
    S.visible,
    S.cut,
    S.fold,
    fontGen,
  ].join('\u0001');
  let T = layoutCache.get(key);
  if (!T) {
    T = L.mode === 'arc' ? layoutArc(L, st, text) : layoutBox(L, st, text);
    T.st = st;
    if (layoutCache.size > 6000) layoutCache.clear();
    layoutCache.set(key, T);
  }
  return missing.length ? { ...T, missing } : T;
}
function finish(L, res, r) {
  const Rv = S.visible / 2;
  return Object.assign(res, {
    pt: res.sz / PT,
    reach: r,
    outFace: r > Rv + 1e-3,
    outFold: r > foldR() + 1e-3,
    outCut: r > S.cut / 2 + 1e-3,
  });
}
function layoutBox(L, st, text) {
  const b = L.box,
    lim = S.visible / 2 - (+L.margin || 0),
    m = fontMetrics(st),
    paras = tokenize(text),
    lh = Math.max(0.5, +L.lineH || 1.05),
    boxH = m.asc + m.desc;
  const empty = !paras.some(p => p.length);
  if (empty) return finish(L, { sz: 0, lines: [], empty: true }, 0);
  const wrap = sz => {
    const lines = [];
    for (const words of paras) {
      let cur = [],
        cw = 0;
      for (const w of words) {
        const ww = textW(st, m, w),
          nw = cur.length ? cw + m.space + ww : ww;
        if (cur.length && nw * sz > b.w) {
          lines.push({ s: cur.join(' '), w: cw });
          cur = [w];
          cw = ww;
        } else {
          cur.push(w);
          cw = nw;
        }
      }
      lines.push({ s: cur.join(' '), w: cw });
    }
    return lines;
  };
  const place = (sz, lines) => {
    const H = ((lines.length - 1) * lh + boxH) * sz;
    const y0 = L.valign === 'top' ? b.y - b.h / 2 : L.valign === 'bottom' ? b.y + b.h / 2 - H : b.y - H / 2;
    return lines.map((ln, i) => {
      const w = ln.w * sz,
        top = y0 + i * lh * sz,
        x0 = L.align === 'left' ? b.x - b.w / 2 : L.align === 'right' ? b.x + b.w / 2 - w : b.x - w / 2;
      return { ...ln, x0, x1: x0 + w, top, bot: top + boxH * sz, base: top + m.asc * sz };
    });
  };
  const reach = rects =>
    Math.max(
      0,
      ...rects
        .filter(r => r.x1 > r.x0)
        .flatMap(r => [
          [r.x0, r.top],
          [r.x1, r.top],
          [r.x0, r.bot],
          [r.x1, r.bot],
        ])
        .map(([x, y]) => Math.hypot(x, y))
    );
  const fits = sz => {
    const lines = wrap(sz),
      H = ((lines.length - 1) * lh + boxH) * sz;
    if (H > b.h + 1e-6 || lines.some(ln => ln.w * sz > b.w + 1e-6)) return false;
    return !L.keep || reach(place(sz, lines)) <= lim + 1e-6;
  };
  const cap = Math.min(L.maxPt > 0 ? L.maxPt * PT : Infinity, b.h / boxH, 200),
    minSz = L.minPt > 0 ? L.minPt * PT : 0;
  let sz = 0.05;
  if (fits(cap)) sz = cap;
  else if (fits(sz)) {
    let lo = sz,
      hi = cap;
    for (let i = 0; i < 32; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    sz = lo;
  }
  const forced = sz < minSz;
  if (forced) sz = minSz;
  const lines = place(sz, wrap(sz)),
    H = ((lines.length - 1) * lh + boxH) * sz;
  return finish(
    L,
    { sz, lines, forced, overBox: H > b.h + 1e-3 || lines.some(ln => ln.x1 - ln.x0 > b.w + 1e-3) },
    reach(lines)
  );
}
function layoutArc(L, st, text) {
  const a = L.arc,
    m = fontMetrics(st),
    chars = Array.from(
      tokenize(text)
        .map(p => p.join(' '))
        .join(' ')
    ),
    track = +L.track || 0;
  if (!chars.length) return finish(L, { sz: 0, chars: [], empty: true }, 0);
  const ws = chars.map(ch => textW(st, m, ch)),
    Wem = ws.reduce((x, y) => x + y, 0) + track * (chars.length - 1),
    boxH = m.asc + m.desc,
    span = (Math.max(5, +a.span || 160) * Math.PI) / 180;
  const rBase = sz => a.rOut - (a.side === 'top' ? m.asc : m.desc) * sz; // glyphs hang from the outer edge of the band
  const fits = sz => boxH * sz <= a.band + 1e-6 && rBase(sz) > 0 && Wem * sz <= rBase(sz) * span + 1e-6;
  const cap = Math.min(L.maxPt > 0 ? L.maxPt * PT : Infinity, a.band / boxH, 200),
    minSz = L.minPt > 0 ? L.minPt * PT : 0;
  let sz = 0.05;
  if (fits(cap)) sz = cap;
  else if (fits(sz)) {
    let lo = sz,
      hi = cap;
    for (let i = 0; i < 32; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    sz = lo;
  }
  const forced = sz < minSz;
  if (forced) sz = minSz;
  const rb = Math.max(0.1, rBase(sz));
  return finish(
    L,
    {
      sz,
      chars: chars.map((ch, i) => ({ ch, w: ws[i] * sz })),
      track: track * sz,
      rBase: rb,
      Wmm: Wem * sz,
      forced,
      overBox: Wem * sz > rb * span + 1e-3 || boxH * sz > a.band + 1e-3,
      inner: a.rOut - boxH * sz,
    },
    a.rOut
  );
}
function drawText(ctx, d, L, cx, cy, s, e) {
  const T = layoutFor(d, L, e);
  if (T.empty || !T.sz) return;
  const st = T.st;
  ctx.save();
  ctx.font = fontCss(st, T.sz * s);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  const ow = ((+L.outW || 0) / 100) * T.sz * s * 2,
    ink = st.color || L.color;
  const put = (str, x, y) => {
    if (ow > 0) {
      ctx.strokeStyle = L.outC || '#ffffff';
      ctx.lineWidth = ow;
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = ink;
    ctx.fillText(str, x, y);
  };
  if (L.mode === 'arc') {
    const a = L.arc,
      dir = a.side === 'top' ? 1 : -1,
      mid = (((a.side === 'top' ? -90 : 90) + (+a.angle || 0)) * Math.PI) / 180,
      tot = T.Wmm / T.rBase;
    let x = 0;
    const start = mid - (dir * tot) / 2;
    for (const c of T.chars) {
      const ang = start + (dir * (x + c.w / 2)) / T.rBase;
      ctx.save();
      ctx.translate(cx + Math.cos(ang) * T.rBase * s, cy + Math.sin(ang) * T.rBase * s);
      ctx.rotate(ang + (dir * Math.PI) / 2);
      put(c.ch, (-c.w / 2) * s, 0);
      ctx.restore();
      x += c.w + T.track;
    }
  } else for (const ln of T.lines) put(ln.s, cx + ln.x0 * s, cy + ln.base * s);
  ctx.restore();
}

/* ----- warnings ----- */
function layerIssues(d, L, e) {
  const T = layoutFor(d, L, e),
    out = [];
  if (T.missing) out.push({ sev: 'e', msg: `no column called {${T.missing.join('}, {')}}` });
  if (T.empty) return out;
  if (T.outCut) out.push({ sev: 'e', msg: 'runs past the cut line and gets cut off' });
  else if (T.outFold) out.push({ sev: 'e', msg: 'wraps round past the visible rim' });
  else if (T.outFace) out.push({ sev: 'w', msg: 'spills onto the folded rim' });
  if (T.overBox)
    out.push({
      sev: 'w',
      msg:
        L.mode === 'arc'
          ? `longer than the ${L.arc.span}° arc at the ${L.minPt} pt minimum`
          : `doesn't fit the box at the ${L.minPt} pt minimum`,
    });
  if (L.warnPt > 0 && T.pt < L.warnPt) out.push({ sev: 'w', msg: `only ${T.pt.toFixed(1)} pt` });
  if (fontState.get(T.st.font) === 'missing')
    out.push({ sev: 'w', msg: `font “${T.st.font}” not found, using a fallback` });
  return out;
}
function entryIssues(d, e) {
  const out = [];
  for (const L of textLayers(d)) if (!L.hidden) for (const i of layerIssues(d, L, e)) out.push({ ...i, layer: L });
  return out;
}
function warningCount(printedOnly) {
  let n = 0;
  for (const d of designs) {
    if (printedOnly && !(qty[d.id] > 0)) continue;
    for (const e of entriesOf(d)) if (entryIssues(d, e).length) n++;
  }
  return n;
}

/* ----- fonts: system fonts are used as-is; anything else is fetched from Google Fonts on first use ----- */
const fontState = new Map(); // family -> 'loading' | 'ok' | 'missing'
function fontAvailable(fam) {
  const probe = 'mmmmmmmmmmlli WW@#';
  for (const fb of ['monospace', 'serif']) {
    mctx.font = `72px ${fb}`;
    const a = mctx.measureText(probe).width;
    mctx.font = `72px "${fam}", ${fb}`;
    if (mctx.measureText(probe).width !== a) return true;
  }
  return false;
}
function ensureFonts(d) {
  const fams = new Set();
  for (const L of textLayers(d)) fams.add(L.font);
  for (const e of entriesOf(d)) for (const k in e.styles) fams.add(e.styles[k].font);
  for (const fam of fams) {
    if (!fam || fontState.has(fam)) continue;
    if (fam === 'system-ui' || fontAvailable(fam)) {
      fontState.set(fam, 'ok');
      continue;
    }
    fontState.set(fam, 'loading');
    const enc = encodeURIComponent(fam).replace(/%20/g, '+');
    for (const v of ['', ':wght@700', ':ital@1', ':ital,wght@1,700', ':wght@300', ':wght@900']) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = `https://fonts.googleapis.com/css2?family=${enc}${v}&display=block`;
      document.head.append(l);
    }
    Promise.race([
      Promise.all(['400', '700'].map(w => document.fonts.load(`${w} 32px "${fam}"`).catch(() => {}))),
      new Promise(r => setTimeout(r, 6000)),
    ]).then(() =>
      setTimeout(() => {
        fontState.set(fam, fontAvailable(fam) ? 'ok' : 'missing');
        fontsChanged();
      }, 150)
    );
  }
}
function fontsChanged() {
  fontGen++;
  metricCache.clear();
  layoutCache.clear();
  drawEditor();
  renderLib(true);
  const d = sel();
  if (d) syncData(d);
  if (S.tab === 'sheet') renderSheet();
  if (S.tab === 'preview') Preview.refresh();
}
document.fonts &&
  document.fonts.addEventListener &&
  document.fonts.addEventListener('loadingdone', () => {
    for (const [f, st] of fontState) if (st !== 'ok' && fontAvailable(f)) fontState.set(f, 'ok');
    fontsChanged();
  });

/* ----- layer list ----- */
const uniqueName = (d, base) => {
  const names = new Set(layersOf(d).map(L => L.name.toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  let i = 2;
  while (names.has(`${base} ${i}`.toLowerCase())) i++;
  return `${base} ${i}`;
};
let layerSig = '';
/* buttons look their layer up by id when clicked: undo/redo swaps in fresh layer objects without rebuilding this list */
function layerOp(id, fn) {
  const D = sel();
  if (!D) return;
  const ls = layersOf(D),
    i = ls.findIndex(L => L.id === id);
  if (i < 0) return;
  fn(D, ls, i, ls[i]);
  changed();
  if (S.tab === 'sheet') renderSheet();
}
function renderLayers(D) {
  const ls = layersOf(D),
    cur = curLayer(D);
  const sig =
    D.id +
    '|' +
    (cur && cur.id) +
    '|' +
    ls
      .map(L =>
        [
          L.id,
          L.name,
          L.hidden,
          L.kind,
          L.mode,
          L.tpl,
          L.shape,
          L.opacity,
          L.blend,
          L.color,
          L.sides,
          L.invert,
          L.kind === 'shape' && Math.abs(L.sw - L.sh) < 0.01,
          L.img ? tagOf(L.img) : '',
        ].join(',')
      )
      .join(';');
  if (sig === layerSig) return;
  layerSig = sig;
  const box = $('#layerList');
  box.innerHTML = '';
  [...ls].reverse().forEach(L => {
    const i = ls.indexOf(L),
      id = L.id,
      row = document.createElement('div');
    row.className = 'lyr' + (L.hidden ? ' off' : '');
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', L === cur);
    row.tabIndex = 0;
    const eye = document.createElement('button');
    eye.className = 'btn ibtn';
    eye.textContent = L.hidden ? '–' : '👁';
    eye.title = L.hidden ? 'Show layer' : 'Hide layer';
    eye.setAttribute('aria-label', (L.hidden ? 'Show ' : 'Hide ') + L.name);
    eye.onclick = ev => {
      ev.stopPropagation();
      layerOp(id, (D, ls, i, L) => {
        L.hidden = !L.hidden;
      });
    };
    let kind;
    if (L.kind === 'image' && imgs.get(L.id)) {
      kind = document.createElement('canvas');
      kind.className = 'kind';
      const r = DPR();
      kind.width = kind.height = 24 * r;
      const g = kind.getContext('2d'),
        im = imgs.get(L.id),
        k = (24 * r) / Math.max(L.iw, L.ih);
      g.drawImage(im, (24 * r - L.iw * k) / 2, (24 * r - L.ih * k) / 2, L.iw * k, L.ih * k);
    } else {
      kind = document.createElement('span');
      kind.className = 'kind';
      kind.textContent = L.kind === 'image' ? '▢' : L.kind === 'shape' ? '◐' : L.mode === 'arc' ? '⌒' : 'T';
      if (L.kind === 'shape') {
        kind.style.background = L.color;
        kind.style.opacity = Math.max(0.35, (L.opacity ?? 100) / 100);
        kind.textContent = '';
      }
    }
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = L.name;
    const sm = document.createElement('small');
    const bl = L.blend && L.blend !== 'source-over' ? ' · ' + $(`#lyBlend option[value="${L.blend}"]`).textContent : '',
      op = (L.opacity ?? 100) < 100 ? ` · ${L.opacity}%` : '';
    sm.textContent =
      L.kind === 'image'
        ? (L.img ? '' : 'empty') + op + bl
        : L.kind === 'shape'
          ? {
              cover: 'whole badge',
              circle: Math.abs(L.sw - L.sh) < 0.01 ? 'circle' : 'ellipse',
              polygon: `${L.sides}-gon`,
            }[L.shape] +
            (L.invert ? ', outside' : '') +
            op +
            bl
          : (L.tpl.length > 24 ? L.tpl.slice(0, 23) + '…' : L.tpl) + op + bl;
    nm.append(sm);
    const acts = document.createElement('span');
    acts.className = 'acts';
    const mk = (t, lbl, fn, dis) => {
      const b = document.createElement('button');
      b.className = 'btn ibtn';
      b.textContent = t;
      b.title = lbl;
      b.setAttribute('aria-label', lbl + ' ' + L.name);
      b.disabled = !!dis;
      b.onclick = ev => {
        ev.stopPropagation();
        layerOp(id, fn);
      };
      return b;
    };
    acts.append(
      mk(
        '▲',
        'Move up',
        (D, ls, i, L) => {
          if (i < ls.length - 1) {
            ls.splice(i, 1);
            ls.splice(i + 1, 0, L);
          }
        },
        i === ls.length - 1
      ),
      mk(
        '▼',
        'Move down',
        (D, ls, i, L) => {
          if (i > 0) {
            ls.splice(i, 1);
            ls.splice(i - 1, 0, L);
          }
        },
        i === 0
      ),
      mk('✕', 'Delete layer', (D, ls, i, L) => {
        ls.splice(i, 1);
        if (L.kind === 'image') {
          imgs.delete(L.id);
          raws.delete(L.id);
          rawSrc.delete(L.id);
        }
        if (D.cur === L.id) D.cur = ls[Math.min(i, ls.length - 1)]?.id || null;
      })
    );
    const pick = () => {
      layerOp(id, D => {
        D.cur = id;
      });
      setPick(false);
    };
    row.onclick = pick;
    row.onkeydown = ev => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        pick();
      }
    };
    row.append(eye, kind, nm, acts);
    box.append(row);
  });
}
/* a new text layer reads from the first column no other text layer uses yet, adding one if needed */
function addTextLayer(mode) {
  const D = sel();
  if (!D) return;
  const dt = D.data,
    used = new Set(
      textLayers(D).flatMap(L => [...L.tpl.matchAll(/\{([^{}]+)\}/g)].map(m => m[1].trim().toLowerCase()))
    );
  let col = dt.cols.find(c => c.trim() && !used.has(c.trim().toLowerCase()));
  if (!col) {
    col = dt.cols.length ? uniqueCol(dt, mode === 'arc' ? 'Ring' : 'Text') : mode === 'arc' ? 'Ring' : 'Name';
    dt.cols.push(col);
    dt.rows.forEach(r => {
      if (!isDirRow(r)) r[dt.cols.length - 1] = '';
    });
  }
  const ci = dt.cols.indexOf(col),
    sample = mode === 'arc' ? 'CURVED TEXT ALONG THE EDGE' : 'Your Name';
  if (!dt.rows.some(r => !isDirRow(r))) dt.rows.push(dt.cols.map((c, j) => (j === ci ? sample : '')));
  const L = newTextLayer(mode, uniqueName(D, mode === 'arc' ? 'Curved text' : 'Text'), `{${col}}`);
  giveStyle(L, curText() ? takeStyle(curText()) : lastTextStyle);
  layersOf(D).push(L);
  D.cur = L.id;
  gridSig = '';
  changed();
  if (S.tab === 'sheet') renderSheet();
}
const uniqueCol = (dt, base) => {
  const have = new Set(dt.cols.map(c => c.trim().toLowerCase()));
  if (!have.has(base.toLowerCase())) return base;
  let i = 2;
  while (have.has(`${base} ${i}`.toLowerCase())) i++;
  return `${base} ${i}`;
};
$('#addTextLayer').onclick = () => addTextLayer('box');
$('#addArcLayer').onclick = () => addTextLayer('arc');
$('#addImgLayer').onclick = () => {
  if (!sel()) return;
  fileTarget = 'layer';
  $('#file').click();
};

/* ----- text styles: copy/paste between layers, and new layers start from the last text layer you had selected ----- */
const STYLE_KEYS = [
  'font',
  'weight',
  'style',
  'color',
  'outW',
  'outC',
  'align',
  'valign',
  'minPt',
  'maxPt',
  'warnPt',
  'margin',
  'keep',
];
const MODE_KEYS = { box: ['lineH'], arc: ['track'] }; // only meaningful for one kind of text, so only carried between the same kind
function takeStyle(L) {
  const st = { mode: L.mode };
  for (const k of [...STYLE_KEYS, ...MODE_KEYS[L.mode]]) st[k] = L[k];
  return st;
}
function giveStyle(L, st) {
  if (!st) return;
  for (const k of STYLE_KEYS) if (st[k] !== undefined) L[k] = st[k];
  if (st.mode === L.mode) for (const k of MODE_KEYS[L.mode]) if (st[k] !== undefined) L[k] = st[k];
}
let styleClip = null,
  lastTextStyle = null;
try {
  styleClip = JSON.parse(localStorage.getItem('bp.textStyle') || 'null');
} catch (e) {}
let styleMsgT = 0;
const styleMsg = t => {
  const m = $('#txStyleMsg');
  m.textContent = t;
  clearTimeout(styleMsgT);
  styleMsgT = setTimeout(() => {
    m.textContent = '';
  }, 2200);
};
$('#txCopyStyle').onclick = () => {
  const L = curText();
  if (!L) return;
  styleClip = takeStyle(L);
  try {
    localStorage.setItem('bp.textStyle', JSON.stringify(styleClip));
  } catch (e) {}
  syncStyleButtons();
  styleMsg('Style copied');
};
$('#txPasteStyle').onclick = () => {
  if (!styleClip) return;
  textEdit(L => giveStyle(L, styleClip));
  styleMsg('Style pasted');
};
function syncStyleButtons() {
  const p = $('#txPasteStyle');
  p.disabled = !styleClip || !curText();
  p.title = styleClip
    ? `Paste ${styleClip.font} ${styleClip.weight}${styleClip.style === 'italic' ? ' italic' : ''}, ${styleClip.color}${styleClip.outW > 0 ? ` with a ${styleClip.outW}% outline` : ''}`
    : "Copy a text layer's style first";
}

/* ----- text layer properties ----- */
colourField($('#txColor'));
colourField($('#txOutC'));
const tnum = v => {
  const n = parseFloat(v);
  return isFinite(n) ? n : null;
};
const curText = () => {
  const L = curLayer();
  return L && L.kind === 'text' ? L : null;
};
function textEdit(fn) {
  const L = curText();
  if (!L) return;
  fn(L);
  changed();
  if (S.tab === 'sheet') renderSheet();
}
$('#txTpl').addEventListener('input', e =>
  textEdit(L => {
    L.tpl = e.target.value;
  })
);
$('#txFont').addEventListener('change', e =>
  textEdit(L => {
    L.font = e.target.value.trim() || 'Arial';
  })
);
$('#txWeight').addEventListener('change', e =>
  textEdit(L => {
    L.weight = e.target.value;
  })
);
$('#txStyle').addEventListener('change', e =>
  textEdit(L => {
    L.style = e.target.value;
  })
);
$('#txColor').addEventListener('input', e =>
  textEdit(L => {
    L.color = e.target.value;
  })
);
$('#txOutC').addEventListener('input', e =>
  textEdit(L => {
    L.outC = e.target.value;
  })
);
for (const [id, k, lo, hi] of [
  ['#txOutW', 'outW', 0, 40],
  ['#txLineH', 'lineH', 0.6, 3],
  ['#txTrack', 'track', -0.2, 1],
  ['#txMargin', 'margin', 0, 10],
  ['#txWarnPt', 'warnPt', 0, 72],
])
  $(id).addEventListener('input', e => {
    const v = tnum(e.target.value);
    if (v === null) return;
    textEdit(L => {
      L[k] = Math.min(hi, Math.max(lo, v));
    });
  });
for (const [id, k] of [
  ['#txMin', 'minPt'],
  ['#txMax', 'maxPt'],
])
  $(id).addEventListener('input', e => {
    const v = tnum(e.target.value);
    textEdit(L => {
      L[k] = v > 0 ? v : null;
    });
  });
for (const [id, k, lo] of [
  ['#txBW', 'w', 1],
  ['#txBH', 'h', 1],
  ['#txBX', 'x', -999],
  ['#txBY', 'y', -999],
])
  $(id).addEventListener('input', e => {
    const v = tnum(e.target.value);
    if (v === null) return;
    textEdit(L => {
      L.box[k] = Math.max(lo, v);
    });
  });
for (const [id, k, lo, hi] of [
  ['#txAng', 'angle', -360, 360],
  ['#txROut', 'rOut', 0.5, 999],
  ['#txBand', 'band', 0.3, 999],
  ['#txSpan', 'span', 5, 355],
])
  $(id).addEventListener('input', e => {
    const v = tnum(e.target.value);
    if (v === null) return;
    textEdit(L => {
      L.arc[k] = Math.min(hi, Math.max(lo, v));
    });
  });
$('#txSide').addEventListener('change', e =>
  textEdit(L => {
    L.arc.side = e.target.value;
  })
);
$('#txAlign').addEventListener('change', e =>
  textEdit(L => {
    L.align = e.target.value;
  })
);
$('#txVAlign').addEventListener('change', e =>
  textEdit(L => {
    L.valign = e.target.value;
  })
);
$('#txKeep').addEventListener('change', e =>
  textEdit(L => {
    L.keep = e.target.checked;
  })
);
$('#txBoxCentre').onclick = () =>
  textEdit(L => {
    L.box.x = 0;
    L.box.y = 0;
  });
$('#txBoxFace').onclick = () =>
  textEdit(L => {
    const r = S.visible / 2 - (+L.margin || 0),
      y = Math.abs(L.box.y),
      h = Math.min(L.box.h, 2 * (r - y) - 0.5); // widest box of this height with its corners on the face
    L.box.h = Math.max(1, Math.round(h * 2) / 2);
    const far = y + L.box.h / 2;
    L.box.w = Math.max(1, Math.floor(2 * Math.sqrt(Math.max(0, r * r - far * far)) * 2) / 2);
    L.box.x = 0;
  });
$('#txArcFace').onclick = () =>
  textEdit(L => {
    L.arc.rOut = Math.round((S.visible / 2 - (+L.margin || 0)) * 4) / 4;
  });
function syncTextProps(L) {
  lastTextStyle = takeStyle(L);
  syncStyleButtons();
  setIdle($('#txTpl'), L.tpl);
  setIdle($('#txFont'), L.font);
  $('#txWeight').value = L.weight;
  $('#txStyle').value = L.style;
  setIdle($('#txColor'), L.color);
  setIdle($('#txOutC'), L.outC);
  $('#txOutCWrap').hidden = !(L.outW > 0);
  const arc = L.mode === 'arc';
  $('#txBoxProps').hidden = arc;
  $('#txArcProps').hidden = !arc;
  $('#txLineHWrap').hidden = arc;
  $('#txTrackWrap').hidden = !arc;
  for (const [id, v] of [
    ['#txOutW', L.outW],
    ['#txLineH', L.lineH],
    ['#txTrack', L.track],
    ['#txMargin', L.margin],
    ['#txWarnPt', L.warnPt],
    ['#txMin', L.minPt ?? ''],
    ['#txMax', L.maxPt ?? ''],
    ['#txBW', L.box.w],
    ['#txBH', L.box.h],
    ['#txBX', L.box.x],
    ['#txBY', L.box.y],
    ['#txAng', L.arc.angle],
    ['#txROut', L.arc.rOut],
    ['#txBand', L.arc.band],
    ['#txSpan', L.arc.span],
  ])
    setIdle($(id), v);
  $('#txAlign').value = L.align;
  $('#txVAlign').value = L.valign;
  $('#txKeep').checked = !!L.keep;
  $('#txSide').value = L.arc.side;
}

/* ----- badge data grid ----- */
let gridSig = '',
  dataTextMode = false;
{
  const sum = $('#dataSum'),
    prev = document.createElement('button'),
    next = document.createElement('button');
  for (const [b, t, l] of [
    [prev, '‹', 'Preview previous row'],
    [next, '›', 'Preview next row'],
  ]) {
    b.className = 'btn sm';
    b.textContent = t;
    b.title = l;
    b.setAttribute('aria-label', l);
  }
  sum.before(prev);
  sum.after(next);
  prev.onclick = () => stepRow(-1);
  next.onclick = () => stepRow(1);
}
function stepRow(dir) {
  const d = sel();
  if (!d) return;
  const n = entriesOf(d).length;
  d.data.preview = ((d.data.preview | 0) + dir + n) % n;
  previewChanged(d);
}
function previewChanged(d) {
  drawEditor();
  renderLib(true);
  syncData(d);
  if (S.tab === 'preview') Preview.refresh();
}
function dataEdit(fn, structural) {
  const d = sel();
  if (!d) return;
  fn(d.data, d);
  if (structural) gridSig = '';
  changed();
  if (S.tab === 'sheet') renderSheet();
}
const rowAt = (dt, r) => {
  while (dt.rows.length <= r) dt.rows.push([]);
  return dt.rows[r];
};
function syncData(D) {
  const dt = D.data,
    panel = $('#dataPanel');
  const tl = textLayers(D);
  $('#dataText').hidden = !dataTextMode;
  $('#gridWrap').hidden = dataTextMode;
  $('#dataMode').textContent = dataTextMode ? 'Edit as grid' : 'Edit as text';
  $('#dataMode').setAttribute('aria-pressed', dataTextMode);
  const es = entriesOf(D);
  ensureFonts(D);
  const rowsOn = hasRows(D);
  const issues = new Map();
  let bad = 0;
  for (const e of es) {
    const iss = entryIssues(D, e);
    if (iss.length) {
      bad++;
      issues.set(e.row, iss);
    }
  }
  const pe = previewEntry(D),
    badges = es.reduce((a, e) => a + e.copies, 0);
  $('#dataSum').textContent = !tl.length
    ? 'Add a text layer to use data'
    : rowsOn
      ? `Row ${pe.row + 1}: badge ${pe.index + 1} of ${es.length}${badges !== es.length ? ` (${badges} with copies)` : ''}`
      : 'No rows yet: text layers show their {Column} names';
  if (dataTextMode) {
    setIdle($('#dataText'), [dt.cols, ...dt.rows].map(r => r.map(csvCell).join(',')).join('\n'));
  } else {
    const sig = D.id + '|' + dt.cols.length + '|' + dt.rows.length;
    if (sig !== gridSig) {
      gridSig = sig;
      buildGrid(D);
    }
    const tb = $('#dgrid');
    tb.querySelectorAll('thead input').forEach((inp, j) => setIdle(inp, dt.cols[j] ?? ''));
    tb.querySelectorAll('tbody tr').forEach((tr, r) => {
      const row = dt.rows[r] || [];
      tr.querySelectorAll('input').forEach((inp, j) => setIdle(inp, row[j] ?? ''));
      tr.classList.toggle('dir', isDirRow(row));
      tr.classList.toggle('cur', rowsOn && pe.row === r);
      const rn = tr.firstChild,
        iss = issues.get(r);
      const mark = iss
        ? iss.some(i => i.sev === 'e')
          ? '<span class="st e">✕</span>'
          : '<span class="st w">!</span>'
        : '';
      const html = mark + (r + 1);
      if (rn._h !== html) {
        rn._h = html;
        rn.innerHTML = html;
      }
      rn.title = iss ? iss.map(i => `${i.layer.name}: ${i.msg}`).join('\n') : '';
    });
  }
  const w = $('#dataWarn');
  w.innerHTML = '';
  const line = (cls, t, fn) => {
    const el = document.createElement(fn ? 'button' : 'div');
    el.className = cls;
    el.textContent = t;
    if (fn) {
      el.onclick = fn;
      el.style.cssText = 'all:unset;cursor:pointer;color:var(--warn)';
    }
    w.append(el);
  };
  for (const p of es.problems) line('bad', `Row ${p.row + 1}: ${p.msg}`);
  let shown = 0;
  for (const e of es) {
    const iss = issues.get(e.row);
    if (!iss) continue;
    if (++shown > 30) break;
    const label = e.row < 0 ? 'Preview' : `Row ${e.row + 1}`;
    line('bad', `${label}: ${iss.map(i => `${i.layer.name} ${i.msg}`).join('; ')}`, () => {
      D.data.preview = e.index;
      previewChanged(D);
    });
  }
  if (bad > 30) line('ok', `…and ${bad - 30} more rows with warnings`);
  if (tl.length && rowsOn && !bad && !es.problems.length) {
    const sizes = es.flatMap(e => tl.filter(L => !L.hidden).map(L => layoutFor(D, L, e).pt)).filter(x => x > 0);
    if (sizes.length)
      line(
        'ok',
        `All ${es.length} rows fit · text ${Math.min(...sizes).toFixed(1)}–${Math.max(...sizes).toFixed(1)} pt`
      );
  }
  panel.classList.toggle('hasdata', rowsOn);
}
function buildGrid(D) {
  const dt = D.data,
    t = $('#dgrid');
  t.innerHTML = '';
  const thead = document.createElement('thead'),
    hr = document.createElement('tr');
  const c0 = document.createElement('th');
  c0.className = 'rn';
  c0.textContent = '#';
  hr.append(c0);
  dt.cols.forEach((c, j) => {
    const th = document.createElement('th'),
      wrap = document.createElement('div');
    wrap.className = 'colh';
    const inp = document.createElement('input');
    inp.dataset.r = '-1';
    inp.dataset.c = j;
    inp.id = `dh-${j}`;
    inp.setAttribute('aria-label', `Column ${j + 1} name`);
    inp.placeholder = 'Column name';
    const x = document.createElement('button');
    x.textContent = '✕';
    x.title = 'Delete column';
    x.setAttribute('aria-label', `Delete column ${c || j + 1}`);
    x.onclick = () =>
      dataEdit(dt => {
        dt.cols.splice(j, 1);
        dt.rows.forEach(r => {
          if (!isDirRow(r) || j > 0) r.splice(j, 1);
        });
      }, true);
    wrap.append(inp, x);
    th.append(wrap);
    hr.append(th);
  });
  const thx = document.createElement('th');
  thx.className = 'x';
  hr.append(thx);
  thead.append(hr);
  t.append(thead);
  const tb = document.createElement('tbody');
  dt.rows.forEach((row, r) => {
    const tr = document.createElement('tr');
    const rn = document.createElement('td');
    rn.className = 'rn';
    tr.append(rn);
    const n = Math.max(dt.cols.length, 1);
    for (let j = 0; j < n; j++) {
      const td = document.createElement('td'),
        inp = document.createElement('input');
      inp.dataset.r = r;
      inp.dataset.c = j;
      inp.id = `dc-${r}-${j}`;
      inp.setAttribute('aria-label', `Row ${r + 1} ${dt.cols[j] || 'column ' + (j + 1)}`);
      td.append(inp);
      tr.append(td);
    }
    const tx = document.createElement('td');
    tx.className = 'x';
    const x = document.createElement('button');
    x.textContent = '✕';
    x.title = 'Delete row';
    x.setAttribute('aria-label', `Delete row ${r + 1}`);
    x.onclick = () =>
      dataEdit(dt => {
        dt.rows.splice(r, 1);
      }, true);
    tx.append(x);
    tr.append(tx);
    tb.append(tr);
  });
  t.append(tb);
}
/* typing, focusing and pasting in the grid */
$('#dgrid').addEventListener('input', e => {
  const inp = e.target;
  if (inp.tagName !== 'INPUT') return;
  const r = +inp.dataset.r,
    c = +inp.dataset.c;
  dataEdit((dt, D) => {
    if (r < 0) {
      const old = dt.cols[c] ?? '',
        nu = inp.value;
      dt.cols[c] = nu; // renaming a column follows through to {placeholders}
      if (old.trim())
        for (const L of textLayers(D))
          L.tpl = L.tpl.replace(
            new RegExp('\\{\\s*' + old.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\}', 'gi'),
            `{${nu.trim()}}`
          );
    } else rowAt(dt, r)[c] = inp.value;
  });
});
$('#dgrid').addEventListener('focusin', e => {
  const inp = e.target;
  if (inp.tagName !== 'INPUT') return;
  const r = +inp.dataset.r,
    d = sel();
  if (!d || r < 0) return;
  const en = entriesOf(d).find(x => x.row === r);
  if (en && en.index !== d.data.preview) {
    d.data.preview = en.index;
    previewChanged(d);
  }
});
$('#dgrid').addEventListener('keydown', e => {
  const inp = e.target;
  if (inp.tagName !== 'INPUT') return;
  const r = +inp.dataset.r,
    c = +inp.dataset.c;
  const go = rr => {
    const el = document.getElementById(rr < 0 ? `dh-${c}` : `dc-${rr}-${c}`);
    if (el) {
      el.focus();
      el.select();
    }
    return !!el;
  };
  if (e.key === 'Enter' || e.key === 'ArrowDown') {
    e.preventDefault();
    if (!go(r + 1) && e.key === 'Enter' && r >= 0) {
      dataEdit(dt => {
        dt.rows.push([]);
      }, true);
      setTimeout(() => go(r + 1));
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    go(r - 1);
  }
});
/* text mode is CSV: a cell is quoted only when it holds a comma, a quote, a line break or edge spaces */
const csvCell = c => {
  const v = String(c ?? '');
  return /[",\n\r]|^\s|\s$/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
};
/* quoted cells ("a, b" and "say ""hi""") as Excel and Sheets write them. Spreadsheet pastes are tab-separated */
function parseTable(text, force) {
  const t = text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  if (!t) return [];
  const delim = force || (t.includes('\t') ? '\t' : /,/.test(t) ? ',' : null);
  if (!delim) return t.split('\n').map(l => [l]);
  const fin = (c, qd) => (delim === ',' && !qd ? c.trim() : c); // typed CSV: "Name, Role" means "Role"; a quoted cell keeps its spaces
  const rows = [];
  let row = [],
    cell = '',
    q = false,
    quoted = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch === '\n' ? ' ' : ch;
      continue;
    }
    if (ch === '"' && !quoted && cell.trim() === '') {
      q = true;
      quoted = true;
      cell = '';
    } else if (ch === delim) {
      row.push(fin(cell, quoted));
      cell = '';
      quoted = false;
    } else if (ch === '\n') {
      row.push(fin(cell, quoted));
      rows.push(row);
      row = [];
      cell = '';
      quoted = false;
    } else cell += ch;
  }
  row.push(fin(cell, quoted));
  rows.push(row);
  return rows;
}
$('#dgrid').addEventListener('paste', e => {
  const inp = e.target;
  if (inp.tagName !== 'INPUT') return;
  const text = e.clipboardData?.getData('text/plain') || '';
  if (!/[\t\n]/.test(text.replace(/\n$/, ''))) return;
  e.preventDefault();
  const tbl = parseTable(text),
    r0 = +inp.dataset.r,
    c0 = +inp.dataset.c;
  dataEdit(dt => {
    let rows = tbl,
      start = r0;
    if (r0 < 0) {
      tbl[0].forEach((h, j) => {
        dt.cols[c0 + j] = h.trim();
      });
      rows = tbl.slice(1);
      start = 0;
    } // pasted onto the header: first line names the columns
    const width = Math.max(...rows.map(r => r.length), 0);
    while (dt.cols.length < c0 + width) dt.cols.push(uniqueCol(dt, 'Column'));
    rows.forEach((r, i) => {
      const row = rowAt(dt, start + i);
      r.forEach((v, j) => {
        row[c0 + j] = v;
      });
    });
  }, true);
});
$('#dataText').addEventListener('input', e =>
  dataEdit(dt => {
    const tbl = parseTable(e.target.value, ',');
    dt.cols = (tbl[0] || []).map(c => c.trim());
    dt.rows = tbl.slice(1);
  }, false)
);
$('#dataMode').onclick = () => {
  dataTextMode = !dataTextMode;
  gridSig = '';
  const d = sel();
  if (d) syncData(d);
};
$('#dataAddRow').onclick = () => {
  dataEdit(dt => {
    if (!dt.cols.length) dt.cols.push('Name');
    dt.rows.push([]);
  }, true);
  const d = sel();
  setTimeout(() => {
    const el = document.getElementById(`dc-${d.data.rows.length - 1}-0`);
    if (el) el.focus();
  });
};
$('#dataAddCol').onclick = () => {
  dataEdit(dt => {
    dt.cols.push(uniqueCol(dt, 'Column'));
  }, true);
  const d = sel();
  setTimeout(() => {
    const el = document.getElementById(`dh-${d.data.cols.length - 1}`);
    if (el) {
      el.focus();
      el.select();
    }
  });
};
let clearArmed = 0;
$('#dataClear').onclick = () => {
  const b = $('#dataClear');
  if (!clearArmed) {
    clearArmed = setTimeout(() => {
      clearArmed = 0;
      b.textContent = 'Clear data';
    }, 3000);
    b.textContent = 'Confirm clear';
    return;
  }
  clearTimeout(clearArmed);
  clearArmed = 0;
  b.textContent = 'Clear data';
  dataEdit(dt => {
    dt.rows = [];
    dt.preview = 0;
  }, true);
};
