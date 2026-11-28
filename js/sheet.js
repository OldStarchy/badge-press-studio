/* ---------- badge size ---------- */
function syncSize() {
  $('#cut').value = S.cut;
  $('#vis').value = S.visible;
  $('#fold').value = S.fold;
  $('#specline').textContent =
    `⌀${S.cut} mm blanks · ⌀${S.visible} mm face · ${perSheet()} per ${S.paper === 'a4' ? 'A4' : 'Letter'} sheet`;
}
['#cut', '#vis', '#fold'].forEach(id =>
  $(id).addEventListener('change', () => {
    let c = parseFloat($('#cut').value),
      v = parseFloat($('#vis').value),
      f = parseFloat($('#fold').value);
    if (!(c >= 10)) c = S.cut;
    if (!(v > 0)) v = S.visible;
    if (v >= c) v = c - 1;
    if (!(f >= 0.5)) f = Math.max(0.5, f > 0 ? f : S.fold);
    f = Math.min(f, (c - v) / 2);
    S.cut = c;
    S.visible = v;
    S.fold = f;
    store('bp.settings', S);
    syncSize();
    drawEditor();
    renderLib();
    if (S.tab === 'sheet') renderSheet();
  })
);

/* ---------- sheet layout ---------- */
function hexRows(Wu, Hu, D, P, startOff) {
  const out = [];
  if (Wu < D || Hu < D) return out;
  const dy = (P * Math.sqrt(3)) / 2;
  const nr = Math.floor((Hu - D) / dy + 1e-9) + 1;
  for (let r = 0; r < nr; r++) {
    const off = (r + startOff) % 2 ? P / 2 : 0;
    const n = Math.floor((Wu - D - off) / P + 1e-9) + 1;
    for (let i = 0; i < n; i++) out.push([D / 2 + off + i * P, D / 2 + r * dy]);
  }
  return out;
}
function gridPts(Wu, Hu, D, P) {
  const out = [];
  const nx = Math.floor((Wu - D) / P + 1e-9) + 1,
    ny = Math.floor((Hu - D) / P + 1e-9) + 1;
  if (Wu < D || Hu < D) return out;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push([D / 2 + i * P, D / 2 + j * P]);
  return out;
}
function layout() {
  const [pw, ph] = PAPERS[S.paper];
  const D = S.cut,
    P = D + S.gap,
    m = S.margin,
    Wu = pw - 2 * m,
    Hu = ph - 2 * m;
  const tr = a => a.map(([x, y]) => [y, x]);
  const cands = [
    [gridPts(Wu, Hu, D, P), [0, 90]],
    [hexRows(Wu, Hu, D, P, 0), [0, 60, 120]],
    [hexRows(Wu, Hu, D, P, 1), [0, 60, 120]],
    [tr(hexRows(Hu, Wu, D, P, 0)), [90, 30, 150]],
    [tr(hexRows(Hu, Wu, D, P, 1)), [90, 30, 150]],
  ];
  let bestC = cands[0];
  for (const c of cands) if (c[0].length > bestC[0].length) bestC = c;
  const best = bestC[0],
    dirs = bestC[1];
  if (!best.length) return { pw, ph, pts: [], dirs };
  const xs = best.map(p => p[0]),
    ys = best.map(p => p[1]);
  const bw = Math.max(...xs) - Math.min(...xs) + D,
    bh = Math.max(...ys) - Math.min(...ys) + D;
  const ox = (pw - bw) / 2 - (Math.min(...xs) - D / 2),
    oy = (ph - bh) / 2 - (Math.min(...ys) - D / 2);
  const pts = best.map(([x, y]) => [x + ox, y + oy]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return { pw, ph, pts, dirs, bottom: (ph - bh) / 2 };
}
const perSheet = () => layout().pts.length;
/* what gets printed: each design's quantity × (every data row × its @copies), or × 1 when the design has no data rows */
function sheetSeq() {
  const seq = [];
  for (const d of designs) {
    const q = Math.max(0, qty[d.id] | 0);
    if (!q) continue;
    for (const e of entriesOf(d)) for (let k = 0; k < q * e.copies; k++) seq.push({ d, e });
  }
  return seq;
}
function pagesFor(L) {
  const seq = sheetSeq();
  const n = L.pts.length || 1,
    pages = [];
  for (let i = 0; i < seq.length; i += n) pages.push(seq.slice(i, i + n));
  if (!pages.length) pages.push([]);
  return pages;
}
function drawSheet(ctx, L, page, s, opts = {}) {
  const D = S.cut,
    bleed = 0;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, L.pw * s, L.ph * s);
  page.forEach((it, i) => {
    const [x, y] = L.pts[i];
    paintBadge(ctx, it.d, x * s, y * s, s, D / 2 + bleed, it.e);
  });
  if (opts.vectorGuides) return;
  L.pts.forEach(([x, y], i) => {
    if (!page[i] && !S.emptyGuides) return;
    if (S.ring) {
      ctx.strokeStyle = rgba(S.guideColor, S.guideAlpha);
      ctx.lineWidth = Math.max(0.5, S.guideW * s);
      ctx.beginPath();
      ctx.arc(x * s, y * s, (S.visible / 2) * s, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(S.cutColor, S.cutAlpha);
    ctx.lineWidth = Math.max(0.5, S.cutW * s);
    ctx.beginPath();
    ctx.arc(x * s, y * s, (D / 2) * s, 0, Math.PI * 2);
    ctx.stroke();
  });
  if (S.tickMode !== 'none') {
    const segs = tickSegs(L, i => !!page[i] || S.emptyGuides);
    ctx.lineCap = 'butt';
    for (const [col, w] of [[rgba(S.guideColor, S.guideAlpha), Math.max(0.5, S.guideW * s)]]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of segs) {
        ctx.moveTo(x0 * s, y0 * s);
        ctx.lineTo(x1 * s, y1 * s);
      }
      ctx.stroke();
    }
  }
  if (S.scaleBar && L.bottom >= 6) {
    const y = (L.ph - L.bottom / 2) * s,
      x0 = (L.pw / 2 - 25) * s,
      x1 = (L.pw / 2 + 25) * s;
    ctx.strokeStyle = '#999';
    ctx.lineWidth = Math.max(0.6, 0.2 * s);
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.moveTo(x0, y - s);
    ctx.lineTo(x0, y + s);
    ctx.moveTo(x1, y - s);
    ctx.lineTo(x1, y + s);
    ctx.stroke();
  }
}

/* ---------- sheet UI ---------- */
function renderSheet() {
  const L = layout(),
    n = L.pts.length,
    ql = $('#qlist');
  ql.innerHTML = '';
  if (!designs.length) ql.innerHTML = '<p class="empty">Make a design first, then set how many to print.</p>';
  for (const d of designs) {
    const row = document.createElement('div');
    row.className = 'qrow';
    const c = document.createElement('canvas');
    c.className = 'th';
    drawThumb(c, d, 40);
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = d.name || 'Untitled';
    nm.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    if (hasRows(d)) {
      const es = entriesOf(d),
        per = es.reduce((a, e) => a + e.copies, 0),
        note = document.createElement('span');
      note.className = 'qnote';
      note.textContent = `${es.length} data row${es.length === 1 ? '' : 's'}${per !== es.length ? ` (${per} badges)` : ''} × sets`;
      nm.append(note);
    }
    const st = document.createElement('div');
    st.className = 'stepper';
    const minus = document.createElement('button');
    minus.className = 'btn';
    minus.textContent = '−';
    minus.setAttribute('aria-label', 'One fewer ' + d.name);
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.min = 0;
    inp.id = 'q-' + d.id;
    inp.value = qty[d.id] | 0;
    inp.setAttribute('aria-label', 'Quantity of ' + d.name);
    const plus = document.createElement('button');
    plus.className = 'btn';
    plus.textContent = '+';
    plus.setAttribute('aria-label', 'One more ' + d.name);
    const fill = document.createElement('button');
    fill.className = 'btn sm';
    fill.textContent = 'Fill sheet';
    fill.title = 'Top up the current sheet with this design';
    const set = v => {
      qty[d.id] = Math.max(0, v | 0);
      store('bp.qty', qty);
      renderSheet();
    };
    minus.onclick = () => set((qty[d.id] | 0) - 1);
    plus.onclick = () => set((qty[d.id] | 0) + 1);
    inp.onchange = () => set(parseInt(inp.value) || 0);
    fill.onclick = () => {
      const tot = sheetSeq().length;
      const room = n ? (n - (tot % n)) % n || n : 0;
      set((qty[d.id] | 0) + room);
    };
    if (hasRows(d)) fill.hidden = true;
    st.append(minus, inp, plus, fill);
    row.append(c, nm, st);
    ql.append(row);
  }
  const total = sheetSeq().length,
    pages = pagesFor(L),
    spare = n ? pages.length * n - total : 0,
    tw = warningCount(true);
  $('#summary').textContent = n
    ? `${n} per sheet · ${total} badge${total === 1 ? '' : 's'} → ${pages.length} sheet${pages.length === 1 ? '' : 's'}${total ? ` · ${spare} empty spot${spare === 1 ? '' : 's'}` : ''}${tw ? ` · ⚠ ${tw} badge${tw === 1 ? '' : 's'} with text warnings (see Badge data)` : ''}`
    : 'Badge is too big for this paper and margin.';
  const box = $('#pages');
  box.innerHTML = '';
  pages.forEach((pg, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'pg';
    const c = document.createElement('canvas');
    const cssW = pvWidth(L),
      r = Math.min(DPR(), Math.sqrt(36e6 / ((cssW * cssW * L.ph) / L.pw))),
      wpx = Math.round(cssW * r),
      s = wpx / L.pw;
    c.width = wpx;
    c.height = Math.round(L.ph * s);
    c.style.width = cssW + 'px';
    drawSheet(c.getContext('2d'), L, pg, s);
    const cap = document.createElement('span');
    cap.textContent = pages.length > 1 ? `Sheet ${i + 1} of ${pages.length}` : total ? 'Sheet 1' : 'Blank template';
    wrap.append(c, cap);
    box.append(wrap);
  });
  syncSize();
}
/* faint guides: black at 20% opacity (reads as light grey on white, and darkens the art only slightly), 0.1 mm wide */
function rgba(hex, a) {
  const [r, g, b] = hexRGB(hex || '#000000');
  return `rgba(${r},${g},${b},${Math.min(100, Math.max(0, +a || 0)) / 100})`;
}
function strokePdf(doc, hex, alpha, w, draw) {
  doc.saveGraphicsState();
  const op = Math.min(100, Math.max(0, +alpha || 0)) / 100;
  try {
    doc.setGState(new doc.GState({ 'stroke-opacity': op, opacity: op }));
  } catch (e) {}
  const [r, g, b] = hexRGB(hex || '#000000');
  doc.setDrawColor(r, g, b);
  doc.setLineWidth(w);
  doc.setLineCap('butt');
  draw();
  doc.restoreGraphicsState();
}
const faintPdf = (doc, draw) => strokePdf(doc, S.guideColor, S.guideAlpha, S.guideW, draw);
/* alignment ticks per printed circle, crossing the cut line, every 90/60/30 degrees from horizontal, so opposite ticks
   line up through the centre even after the sheet is cut up. */
const tickDirs = () => ({ 90: [0, 90], 60: [0, 60, 120], 30: [0, 30, 60, 90, 120, 150] })[S.tickMode] || [];
function tickSegs(L, shown) {
  const out = [],
    R = S.cut / 2,
    P = S.cut + S.gap,
    pts = L.pts || [],
    r0 = Math.max(S.visible / 2 + 0.5, R - 1.5);
  if (r0 >= R) return out;
  const near = (x, y) => pts.some(q => Math.abs(q[0] - x) < 0.05 && Math.abs(q[1] - y) < 0.05);
  pts.forEach(([x, y], i) => {
    if (!shown(i)) return;
    for (const a0 of tickDirs())
      for (const a of [a0, a0 + 180]) {
        const t = (a * Math.PI) / 180,
          c = Math.cos(t),
          sn = Math.sin(t);
        const r1 = R + (near(x + c * P, y + sn * P) ? Math.min(1, S.gap / 2) : 1); // cross the cut line; stop halfway to a neighbour
        out.push([x + c * r0, y + sn * r0, x + c * r1, y + sn * r1]);
      }
  });
  return out;
}
const MMPX = 96 / 25.4;
function pvWidth(L) {
  const z = S.pvZoom;
  if (z === 'small') return Math.min(300, innerWidth * 0.8);
  if (z === 'medium') return Math.min(520, innerWidth * 0.85);
  const k = z === 'actual' ? 1 : +z || 1;
  return L.pw * MMPX * k;
}
function syncSheetSettings() {
  $('#pages').classList.toggle('zoomed', !['small', 'medium'].includes(S.pvZoom));
  $('#pvZoom').value = S.pvZoom;
  for (const k of ['cutColor', 'guideColor']) {
    $('#' + k).value = S[k];
  }
  for (const k of ['cutAlpha', 'cutW', 'guideAlpha', 'guideW']) $('#' + k).value = S[k];
  refreshColourFields();
  $('#tickMode').value = S.tickMode;
  $('#paper').value = S.paper;
  $('#margin').value = S.margin;
  $('#gap').value = S.gap;
  $('#ring').checked = S.ring;
  $('#emptyG').checked = S.emptyGuides;
  $('#scaleBar').checked = S.scaleBar;
}
$('#paper').onchange = e => {
  S.paper = e.target.value;
  saveS();
};
$('#margin').onchange = e => {
  const v = parseFloat(e.target.value);
  S.margin = isFinite(v) ? Math.max(0, v) : 5;
  saveS();
};
$('#gap').onchange = e => {
  const v = parseFloat(e.target.value);
  S.gap = isFinite(v) ? Math.max(0, v) : 1;
  saveS();
};
$('#ring').onchange = e => {
  S.ring = e.target.checked;
  saveS();
};
colourField($('#cutColor'));
colourField($('#guideColor'));
let lsT = 0;
const saveSLater = () => {
  clearTimeout(lsT);
  lsT = setTimeout(() => {
    store('bp.settings', S);
    renderSheet();
  }, 120);
};
for (const k of ['cutColor', 'guideColor'])
  $('#' + k).addEventListener('input', e => {
    S[k] = e.target.value;
    saveSLater();
  });
for (const [k, lo, hi] of [
  ['cutAlpha', 0, 100],
  ['guideAlpha', 0, 100],
  ['cutW', 0.02, 2],
  ['guideW', 0.02, 2],
])
  $('#' + k).addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    if (!isFinite(v)) return;
    S[k] = Math.min(hi, Math.max(lo, v));
    saveSLater();
  });
$('#lsReset').onclick = () => {
  Object.assign(S, {
    cutColor: '#000000',
    cutAlpha: 100,
    cutW: 0.3,
    guideColor: '#000000',
    guideAlpha: 20,
    guideW: 0.1,
  });
  saveS();
};
$('#pvZoom').onchange = e => {
  S.pvZoom = e.target.value;
  saveS();
};
$('#emptyG').onchange = e => {
  S.emptyGuides = e.target.checked;
  saveS();
};
$('#scaleBar').onchange = e => {
  S.scaleBar = e.target.checked;
  saveS();
};
$('#tickMode').onchange = e => {
  S.tickMode = e.target.value;
  saveS();
};
$('#clearQ').onclick = () => {
  qty = {};
  store('bp.qty', qty);
  renderSheet();
};
function saveS() {
  store('bp.settings', S);
  syncSheetSettings();
  renderSheet();
}

/* ---------- PDF ---------- */
function buildPdf() {
  const L = layout();
  if (!L.pts.length) throw new Error('Badge is too big for this paper and margin.');
  const pages = pagesFor(L),
    { jsPDF } = window.jspdf,
    doc = new jsPDF({ unit: 'mm', format: [L.pw, L.ph], orientation: 'portrait', compress: true });
  const s = 300 / 25.4,
    c = document.createElement('canvas');
  c.width = Math.round(L.pw * s);
  c.height = Math.round(L.ph * s);
  const ctx = c.getContext('2d');
  pages.forEach((pg, pi) => {
    if (pi) doc.addPage([L.pw, L.ph], 'portrait');
    if (pg.length) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawSheet(ctx, L, pg, s, { vectorGuides: true });
      const crisp = pg.some(it => layersOf(it.d).some(L => !L.hidden && (L.pixel || L.kind === 'text')));
      doc.addImage(
        crisp ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.93),
        crisp ? 'PNG' : 'JPEG',
        0,
        0,
        L.pw,
        L.ph,
        undefined,
        'FAST'
      );
    }
    L.pts.forEach(([x, y], i) => {
      if (!pg[i] && !S.emptyGuides) return;
      if (S.ring) {
        faintPdf(doc, () => doc.circle(x, y, S.visible / 2, 'S'));
      }
      strokePdf(doc, S.cutColor, S.cutAlpha, S.cutW, () => doc.circle(x, y, S.cut / 2, 'S'));
    });
    if (S.tickMode !== 'none') {
      const segs = tickSegs(L, i => !!pg[i] || S.emptyGuides);
      doc.setLineCap('butt');
      faintPdf(doc, () => {
        for (const g of segs) doc.line(...g);
      });
    }
    if (S.scaleBar && L.bottom >= 6) {
      const y = L.ph - L.bottom / 2,
        x0 = L.pw / 2 - 25,
        x1 = L.pw / 2 + 25;
      doc.setDrawColor(150);
      doc.setLineWidth(0.2);
      doc.line(x0, y, x1, y);
      doc.line(x0, y - 1, x0, y + 1);
      doc.line(x1, y - 1, x1, y + 1);
      doc.setFontSize(6);
      doc.setTextColor(150);
      doc.text('50 mm  ·  print at 100% / Actual size', L.pw / 2, y - 1.3, { align: 'center' });
    }
  });
  const total = pages.reduce((a, p) => a + p.length, 0),
    name = `badges-${S.cut}mm-${total || 'blank'}.pdf`;
  return { doc, name, blob: doc.output('blob') };
}
async function pdfAction(btn, fn) {
  const st = $('#status');
  if (!window.jspdf) {
    st.textContent = 'The PDF library did not load. Reload the page and try again.';
    return;
  }
  btn.disabled = true;
  st.textContent = 'Building PDF…';
  await new Promise(r => setTimeout(r, 30));
  try {
    await fn(buildPdf(), st);
  } catch (e) {
    st.textContent = e.message || 'Something went wrong building the PDF.';
  }
  btn.disabled = false;
}
/* Print only exists outside Claude (the standalone copy): the artifact frame cannot open a print dialog */
if (!window.claude) {
  const pb = $('#printPdf');
  pb.hidden = false;
  pb.onclick = () =>
    pdfAction(pb, ({ blob }, st) => {
      const url = URL.createObjectURL(blob),
        f = document.createElement('iframe');
      f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
      f.onload = () => {
        try {
          f.contentWindow.focus();
          f.contentWindow.print();
          st.textContent = 'Print at 100% / Actual size, not "Fit to page".';
        } catch (e) {
          window.open(url, '_blank');
          st.textContent = 'Opened the PDF in a new tab. Print it from there at 100%.';
        }
        setTimeout(() => {
          f.remove();
          URL.revokeObjectURL(url);
        }, 60000);
      };
      f.src = url;
      document.body.append(f);
    });
}
$('#pdf').onclick = () =>
  pdfAction($('#pdf'), async ({ doc, name, blob }, st) => {
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : undefined;
    if (dl === undefined) {
      doc.save(name);
      st.textContent = `Saved ${name}. Print at 100% (Actual size).`;
    } else if (dl === null) {
      st.textContent =
        'Downloads are not available in this view. Open the page in claude.ai or the Claude app to save the PDF.';
    } else {
      try {
        await dl.save({ filename: name, data: blob });
        st.textContent = `Saved ${name}. Print at 100% (Actual size).`;
      } catch (e) {
        st.textContent =
          e && e.code === 'declined'
            ? 'Download cancelled.'
            : e && e.code === 'rate_limited'
              ? 'A save prompt is already open. Finish that one first.'
              : 'The PDF could not be saved here. ' + ((e && e.message) || '');
      }
    }
  });
