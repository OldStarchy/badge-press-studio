/* ---------- editor ---------- */
const ed = $('#ed');
let edScale = 1;
function span() {
  return S.cut + 14;
}
function drawEditor() {
  const r = DPR(),
    cw = ed.clientWidth || 400;
  ed.width = ed.height = Math.round(cw * r);
  const ctx = ed.getContext('2d'),
    W = ed.width,
    s = W / span(),
    c = W / 2;
  edScale = cw / span();
  ctx.clearRect(0, 0, W, W);
  const d = sel();
  const R = S.cut / 2,
    V = S.visible / 2,
    ci = curImg();
  if (d) {
    if (ci && !ci.hidden) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      drawImg(ctx, ci, c, c, s);
      ctx.restore();
    }
    paintBadge(ctx, d, c, c, s, R);
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, R * s, 0, Math.PI * 2);
  ctx.arc(c, c, V * s, 0, Math.PI * 2, true);
  ctx.fillStyle = css('--accent');
  ctx.globalAlpha = 0.16;
  ctx.fill();
  ctx.restore();
  ctx.setLineDash([5 * r, 4 * r]);
  ctx.strokeStyle = css('--accent');
  ctx.lineWidth = 1.5 * r;
  ctx.beginPath();
  ctx.arc(c, c, V * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  {
    const fr = foldR();
    if (fr > V + 1e-6) {
      ctx.save();
      ctx.setLineDash([1.5 * r, 3 * r]);
      ctx.lineCap = 'round';
      ctx.strokeStyle = css('--warn');
      ctx.lineWidth = 1.5 * r;
      ctx.beginPath();
      ctx.arc(c, c, fr * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.strokeStyle = css('--ink');
  ctx.lineWidth = 1.5 * r;
  ctx.beginPath();
  ctx.arc(c, c, R * s, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = css('--muted');
  ctx.lineWidth = r;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.moveTo(c - 6 * r, c);
  ctx.lineTo(c + 6 * r, c);
  ctx.moveTo(c, c - 6 * r);
  ctx.lineTo(c, c + 6 * r);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = css('--muted');
  ctx.font = `${11 * r}px ${css('--f-mono')}`;
  ctx.textAlign = 'center';
  ctx.fillText(`⌀ ${S.cut} mm cut`, c, c + R * s + 16 * r);
  const CL = d && curLayer(d);
  if (CL && CL.kind === 'shape' && !CL.hidden && CL.shape !== 'cover') {
    ctx.save();
    ctx.setLineDash([3 * r, 3 * r]);
    ctx.strokeStyle = css('--ink');
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = r;
    ctx.beginPath();
    shapePath(ctx, CL, c, c, s);
    ctx.stroke();
    ctx.restore();
  }
  if (CL && CL.kind === 'text' && !CL.hidden) {
    ctx.save();
    ctx.setLineDash([3 * r, 3 * r]);
    ctx.strokeStyle = css('--ink');
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = r;
    if (CL.mode === 'arc') {
      const a = CL.arc,
        half = ((a.span / 2) * Math.PI) / 180,
        mid = (a.side === 'top' ? -90 : 90) + (+a.angle || 0),
        m = (mid * Math.PI) / 180;
      for (const rr of [a.rOut, a.rOut - a.band]) {
        ctx.beginPath();
        ctx.arc(c, c, Math.max(0.1, rr) * s, m - half, m + half);
        ctx.stroke();
      }
    } else {
      const b = CL.box;
      ctx.strokeRect(c + (b.x - b.w / 2) * s, c + (b.y - b.h / 2) * s, b.w * s, b.h * s);
    }
    ctx.restore();
    const e = previewEntry(d),
      T = e && layoutFor(d, CL, e);
    if (T && !T.empty && (T.outFace || T.overBox)) {
      ctx.save();
      ctx.strokeStyle = css('--warn');
      ctx.lineWidth = 1.5 * r;
      if (CL.mode === 'arc') {
        ctx.beginPath();
        ctx.arc(c, c, T.reach * s, 0, Math.PI * 2);
        ctx.setLineDash([2 * r, 2 * r]);
        ctx.stroke();
      } else
        for (const ln of T.lines)
          if (ln.x1 > ln.x0) ctx.strokeRect(c + ln.x0 * s, c + ln.top * s, (ln.x1 - ln.x0) * s, (ln.bot - ln.top) * s);
      ctx.restore();
    }
  }
  ed.classList.toggle('anchoring', hov.alt && hov.in && !drag);
  queueMicrotask(drawMini);
  const toPx = p => [c + p.x * s, c + p.y * s];
  if ((hov.alt && hov.in) || (drag && drag.anchor)) {
    ctx.fillStyle = css('--accent');
    ctx.globalAlpha = 0.55;
    for (const q of anchorSnaps()) {
      const [x, y] = toPx(q);
      ctx.beginPath();
      ctx.arc(x, y, 2 * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  gizmo(ctx, ...toPx(S.anchor), r, 1, snapHit);
  if (hov.alt && hov.in && hov.p) gizmo(ctx, ...toPx(anchorTarget(hov.p, hov.shift)), r, 0.5, false);
}
function gizmo(ctx, x, y, r, alpha, hit) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const col = hit ? css('--warn') : css('--accent');
  ctx.lineWidth = 2 * r;
  ctx.strokeStyle = css('--surface');
  ctx.beginPath();
  ctx.arc(x, y, 7 * r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5 * r;
  ctx.strokeStyle = col;
  ctx.beginPath();
  ctx.arc(x, y, 7 * r, 0, Math.PI * 2);
  ctx.moveTo(x - 12 * r, y);
  ctx.lineTo(x - 3 * r, y);
  ctx.moveTo(x + 3 * r, y);
  ctx.lineTo(x + 12 * r, y);
  ctx.moveTo(x, y - 12 * r);
  ctx.lineTo(x, y - 3 * r);
  ctx.moveTo(x, y + 3 * r);
  ctx.lineTo(x, y + 12 * r);
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(x, y, 1.6 * r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
new ResizeObserver(() => drawEditor()).observe(ed);

function toMM(e) {
  const b = ed.getBoundingClientRect();
  return { x: (e.clientX - b.left - b.width / 2) / edScale, y: (e.clientY - b.top - b.height / 2) / edScale };
}
const ptrs = new Map();
let drag = null;
let pickMode = false;
function setPick(on) {
  pickMode = on;
  ed.classList.toggle('pick', on);
  $('#keyPick').setAttribute('aria-pressed', on);
  $('#keyPick').textContent = on ? 'Click image…' : 'Pick';
  drawEditor();
}
function sampleAt(d, p) {
  const raw = raws.get(d.id);
  if (!raw) return null;
  const t = (-d.rot * Math.PI) / 180,
    dx = p.x - d.x,
    dy = p.y - d.y;
  const lx = dx * Math.cos(t) - dy * Math.sin(t),
    ly = dx * Math.sin(t) + dy * Math.cos(t),
    h = (d.w * d.ih) / d.iw;
  const u = Math.floor((lx / d.w + 0.5) * d.iw),
    v = Math.floor((ly / h + 0.5) * d.ih);
  if (u < 0 || v < 0 || u >= d.iw || v >= d.ih) return null;
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d');
  g.drawImage(raw, (u * raw.naturalWidth) / d.iw, (v * raw.naturalHeight) / d.ih, 1, 1, 0, 0, 1, 1);
  const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
  return '#' + [r, gg, b].map(x => x.toString(16).padStart(2, '0')).join('');
}
/* ---------- floating mini preview once the editor scrolls out of view above ---------- */
let edAbove = false;
function drawMini() {
  const m = $('#mini'),
    show = edAbove && S.tab === 'design' && !!sel();
  m.hidden = !show;
  if (!show) return;
  const cv = $('#miniCv'),
    r = DPR(),
    px = Math.round(108 * r);
  if (cv.width !== px) {
    cv.width = cv.height = px;
  }
  const g = cv.getContext('2d');
  g.clearRect(0, 0, px, px);
  g.drawImage(ed, 0, 0, ed.width, ed.height, 0, 0, px, px);
}
new IntersectionObserver(
  ([en]) => {
    edAbove = !en.isIntersecting && en.boundingClientRect.bottom < 0;
    drawMini();
  },
  { threshold: 0 }
).observe(ed);
$('#mini').onclick = () =>
  ed.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    block: 'center',
  });

/* ---------- anchor + snapping ---------- */
const hov = { in: false, alt: false, shift: false, p: null };
let snapHit = false;
const SNAP_PX = 10,
  snapMM = () => SNAP_PX / (edScale || 1);
function anchorSnaps() {
  const out = [{ x: 0, y: 0 }];
  for (const rad of [S.cut / 2, foldR(), S.visible / 2])
    for (let a = 0; a < 360; a += 30) {
      const t = (a * Math.PI) / 180;
      out.push({ x: rad * Math.cos(t), y: rad * Math.sin(t) });
    }
  return out;
}
function anchorTarget(p, noSnap) {
  if (noSnap) return p;
  let best = null,
    bd = snapMM();
  for (const q of anchorSnaps()) {
    const dd = Math.hypot(q.x - p.x, q.y - p.y);
    if (dd < bd) {
      bd = dd;
      best = q;
    }
  }
  return best ? { ...best } : p;
}
function imageHandles(d) {
  const w = d.w,
    h = (d.w * d.ih) / d.iw,
    t = (d.rot * Math.PI) / 180,
    c = Math.cos(t),
    sn = Math.sin(t),
    out = [];
  for (const u of [-0.5, 0, 0.5])
    for (const v of [-0.5, 0, 0.5]) {
      const lx = u * w,
        ly = v * h;
      out.push({ x: lx * c - ly * sn, y: lx * sn + ly * c });
    }
  return out;
}
function snapMove(d) {
  snapHit = false;
  let best = null,
    bd = snapMM();
  const A = S.anchor;
  for (const o of imageHandles(d)) {
    const dd = Math.hypot(d.x + o.x - A.x, d.y + o.y - A.y);
    if (dd < bd) {
      bd = dd;
      best = o;
    }
  }
  if (best) {
    d.x = A.x - best.x;
    d.y = A.y - best.y;
    snapHit = true;
  }
}
function pivot(mode, d, p) {
  return mode === 'badge'
    ? { x: 0, y: 0 }
    : mode === 'image'
      ? { x: d.x, y: d.y }
      : mode === 'anchor'
        ? { ...S.anchor }
        : p;
}
function rotateAbout(d, deg, pv) {
  const t = (deg * Math.PI) / 180,
    c = Math.cos(t),
    sn = Math.sin(t),
    dx = d.x - pv.x,
    dy = d.y - pv.y;
  d.x = pv.x + dx * c - dy * sn;
  d.y = pv.y + dx * sn + dy * c;
  d.rot = r2((((d.rot + deg) % 360) + 360) % 360);
  changed();
}
/* the checkbox shows the effective snapping state: Shift flips it for the duration of a drag */
const snapActive = () => S.moveSnap !== (!!drag && hov.shift);
function syncSnapBox() {
  $('#moveSnap').checked = snapActive();
}
function dragTo(d) {
  const p = drag.last || drag.start;
  d.x = drag.x + p.x - drag.start.x;
  d.y = drag.y + p.y - drag.start.y;
  if (snapActive()) snapMove(d);
  else snapHit = false;
  syncSnapBox();
  changed();
}
function setHov(e) {
  const was = hov.alt;
  hov.alt = e.altKey;
  hov.shift = e.shiftKey;
  if (e.clientX != null) {
    hov.p = toMM(e);
  }
  if (hov.alt || was) drawEditor();
}
ed.addEventListener('pointerenter', e => {
  hov.in = true;
  setHov(e);
});
ed.addEventListener('pointerleave', () => {
  hov.in = false;
  hov.p = null;
  drawEditor();
});
ed.addEventListener('pointermove', e => {
  if (!ptrs.size) setHov(e);
});
for (const t of ['keydown', 'keyup'])
  document.addEventListener(t, e => {
    if (e.key !== 'Alt' && e.key !== 'Shift') return;
    if (hov.in && e.key === 'Alt') e.preventDefault(); // stop Alt from focusing the browser menu while over the editor
    const was = [hov.alt, hov.shift];
    hov.alt = e.altKey;
    hov.shift = e.shiftKey;
    if (drag && !drag.arc && !drag.anchor && was[1] !== hov.shift) {
      const d = curGeo();
      if (d) dragTo(d);
    }
    if (hov.in && (was[0] !== hov.alt || was[1] !== hov.shift)) drawEditor();
  });
window.addEventListener('blur', () => {
  if (hov.alt) {
    hov.alt = false;
    drawEditor();
  }
});
/* touch devices: "Mouse pointer" means the pinch centre for zoom, and isn't offered for rotation */
const isTouch = matchMedia('(pointer: coarse)').matches;
if (isTouch) {
  $('#zoomAt').querySelector('option[value="mouse"]').textContent = 'Pinch centre';
  $('#rotAt').querySelector('option[value="mouse"]').remove();
  if (S.rotAt === 'mouse') S.rotAt = 'image';
  const tm = $('#touchMode');
  tm.hidden = false;
  const syncTm = () =>
    tm.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === S.touchMode));
  tm.querySelectorAll('button').forEach(
    b =>
      (b.onclick = () => {
        S.touchMode = b.dataset.mode;
        store('bp.settings', S);
        syncTm();
      })
  );
  syncTm();
}
const rotateMode = () => isTouch && S.touchMode === 'rotate';
$('#zoomAt').value = S.zoomAt;
$('#rotAt').value = S.rotAt;
$('#moveSnap').checked = S.moveSnap;
$('#rotAt').onchange = e => {
  S.rotAt = e.target.value;
  store('bp.settings', S);
};
$('#moveSnap').onchange = e => {
  S.moveSnap = e.target.checked;
  store('bp.settings', S);
};
$('#anchorReset').onclick = () => {
  S.anchor = { x: 0, y: 0 };
  store('bp.settings', S);
  drawEditor();
};

ed.addEventListener('pointerdown', e => {
  const D = sel();
  if (e.altKey && e.button === 0) {
    e.preventDefault();
    S.anchor = anchorTarget(toMM(e), e.shiftKey);
    store('bp.settings', S);
    drawEditor();
    return;
  }
  if (!D) return;
  const CL = curLayer(D);
  if (CL && CL.kind === 'text' && CL.mode === 'arc' && !pickMode && !(isTouch && S.touchMode === 'anchor')) {
    ed.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, toMM(e));
    ed.classList.add('drag');
    const p = toMM(e);
    drag = ptrs.size === 1 ? { arc: true, start: p, a0: Math.atan2(p.y, p.x), ang: +CL.arc.angle || 0, L: CL } : null;
    return;
  }
  const d = curGeo();
  if (!d && !(isTouch && S.touchMode === 'anchor') && !pickMode) return;
  if (pickMode) {
    const L = curImg();
    const c = L && sampleAt(L, toMM(e));
    setPick(false);
    if (c) {
      const k = keyOf(L);
      k.color = c;
      k.on = true;
      applyKey(L);
      changed();
    }
    return;
  }
  ed.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, toMM(e));
  ed.classList.add('drag');
  if (ptrs.size === 1) {
    drag = { start: toMM(e), x: d ? d.x : 0, y: d ? d.y : 0 };
    if (isTouch && S.touchMode === 'anchor') Object.assign(drag, { anchor: true, ax: S.anchor.x, ay: S.anchor.y });
    if (rotateMode() && d && d.kind === 'image') {
      const pv = pivot(S.rotAt === 'mouse' ? 'image' : S.rotAt, d, null);
      Object.assign(drag, { rotate: true, pv, rot: d.rot, a0: Math.atan2(drag.start.y - pv.y, drag.start.x - pv.x) });
    }
  } else drag = null;
  ed.focus({ preventScroll: true });
});
ed.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  const d = curGeo();
  const prev = [...ptrs.values()];
  ptrs.set(e.pointerId, toMM(e));
  if (ptrs.size === 1 && drag && drag.arc) {
    const p = toMM(e);
    let a = drag.ang + ((Math.atan2(p.y, p.x) - drag.a0) * 180) / Math.PI;
    a = ((a + 540) % 360) - 180; // turn curved text round the centre
    if (snapActive()) a = Math.round(a / 15) * 15;
    drag.L.arc.angle = r2(a);
    changed();
    return;
  }
  if (!d && !(drag && drag.anchor)) return;
  if (ptrs.size === 1 && drag && drag.anchor) {
    const p = toMM(e); // drag the anchor by its offset; snaps to the snap points with Move snapping
    S.anchor = anchorTarget({ x: drag.ax + p.x - drag.start.x, y: drag.ay + p.y - drag.start.y }, !snapActive());
    drawEditor();
  } else if (ptrs.size === 1 && drag && drag.rotate) {
    const p = toMM(e),
      a = Math.atan2(p.y - drag.pv.y, p.x - drag.pv.x);
    let target = drag.rot + ((a - drag.a0) * 180) / Math.PI;
    if (snapActive()) target = Math.round(target / 15) * 15; // 15 degree steps with Move snapping
    d.x = drag.x;
    d.y = drag.y;
    d.rot = drag.rot;
    rotateAbout(d, target - drag.rot, drag.pv);
  } else if (ptrs.size === 1 && drag) {
    drag.last = toMM(e);
    hov.shift = e.shiftKey;
    dragTo(d);
  } else if (ptrs.size === 2) {
    const now = [...ptrs.values()];
    const dist = a => Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
    const f = dist(now) / (dist(prev) || 1);
    const m = { x: (now[0].x + now[1].x) / 2, y: (now[0].y + now[1].y) / 2 };
    scaleAbout(d, f, zoomPoint(d, m));
  }
});
function zoomPoint(d, p) {
  return pivot(S.zoomAt, d, p);
}
$('#zoomAt').onchange = e => {
  S.zoomAt = e.target.value;
  store('bp.settings', S);
};
const up = e => {
  ptrs.delete(e.pointerId);
  if (!ptrs.size) {
    if (drag && drag.anchor) {
      store('bp.settings', S);
      drag = null;
      drawEditor();
    }
    drag = null;
    syncSnapBox();
    ed.classList.remove('drag');
    if (snapHit) {
      snapHit = false;
      drawEditor();
    }
  }
};
ed.addEventListener('pointerup', up);
ed.addEventListener('pointercancel', up);
ed.addEventListener(
  'wheel',
  e => {
    const CL = curLayer();
    if (!CL) return;
    let dy = e.deltaY || e.deltaX;
    if (e.deltaMode === 1) dy *= 33;
    else if (e.deltaMode === 2) dy *= 400;
    if (CL.kind === 'text' && CL.mode === 'arc') {
      e.preventDefault();
      const a = CL.arc,
        k = e.ctrlKey || e.metaKey ? 0.002 : 0.01; // wheel moves curved text in or out
      if (e.altKey) a.angle = r2((((+a.angle || 0) + (dy / 100) * (e.shiftKey ? 0.5 : 5) + 540) % 360) - 180);
      else a.rOut = r2(Math.max(a.band + 0.5, Math.min(S.cut / 2, a.rOut - dy * k)));
      changed();
      return;
    }
    const d = curGeo();
    if (!d) return;
    e.preventDefault();
    if (e.altKey) {
      if (d.kind === 'image') rotateAbout(d, (dy / 100) * (e.shiftKey ? 0.5 : 5), pivot(S.rotAt, d, toMM(e)));
      return;
    }
    const k = e.ctrlKey || e.metaKey ? (e.shiftKey ? 0.00006 : 0.0003) : 0.0015;
    scaleAbout(d, Math.exp(-dy * k), zoomPoint(d, toMM(e)));
  },
  { passive: false }
);
ed.tabIndex = 0;
ed.addEventListener('keydown', e => {
  if (e.key === 'Escape' && pickMode) {
    setPick(false);
    return;
  }
  const d = curGeo();
  if (!d) return;
  const k = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] }[e.key];
  if (k) {
    e.preventDefault();
    d.x += k[0];
    d.y += k[1];
    changed();
  }
});
function scaleAbout(d, f, m) {
  const nw = Math.min(1000, Math.max(3, d.w * f));
  f = nw / d.w;
  d.w = nw;
  d.x = m.x + (d.x - m.x) * f;
  d.y = m.y + (d.y - m.y) * f;
  changed();
}
