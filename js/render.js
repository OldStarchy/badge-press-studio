/* ---------- drawing ---------- */
function drawImg(ctx, d, cx, cy, s) {
  const im = (pickMode && ctx.canvas === ed && d === curImg() && raws.get(d.id)) || imgs.get(d.id);
  if (!im) return; // picking a key colour shows the un-keyed image
  ctx.save();
  ctx.imageSmoothingEnabled = !d.pixel;
  if (!d.pixel) ctx.imageSmoothingQuality = 'high';
  ctx.translate(cx + d.x * s, cy + d.y * s);
  ctx.rotate((d.rot * Math.PI) / 180);
  const w = d.w * s,
    h = (w * d.ih) / d.iw;
  ctx.drawImage(im, -w / 2, -h / 2, w, h);
  ctx.restore();
}
function paintBadge(ctx, d, cx, cy, s, R, entry) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R * s, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = bgStyle(ctx, d, cx, cy, s);
  ctx.fillRect(cx - R * s, cy - R * s, 2 * R * s, 2 * R * s);
  const e = entry === undefined ? previewEntry(d) : entry;
  for (const L of layersOf(d)) {
    const op = L.opacity ?? 100;
    if (L.hidden || !(op > 0)) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, op / 100);
    ctx.globalCompositeOperation = L.blend || 'source-over';
    if (L.kind === 'image') drawImg(ctx, L, cx, cy, s);
    else if (L.kind === 'shape') drawShape(ctx, L, cx, cy, s, R);
    else drawText(ctx, d, L, cx, cy, s, e);
    ctx.restore();
  }
  ctx.restore();
}
function shapePath(ctx, L, cx, cy, s) {
  const x = cx + L.cx * s,
    y = cy + L.cy * s,
    rx = (Math.max(0, L.sw) / 2) * s,
    ry = (Math.max(0, L.sh) / 2) * s,
    t = ((+L.angle || 0) * Math.PI) / 180,
    c = Math.cos(t),
    sn = Math.sin(t);
  if (L.shape === 'circle') {
    ctx.moveTo(x + rx * c, y + rx * sn);
    ctx.ellipse(x, y, rx, ry, t, 0, Math.PI * 2);
    return;
  }
  const n = Math.max(3, Math.min(24, L.sides | 0)); // corners on the ellipse that fits the width and height, a point at the top, then rotated
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n - Math.PI / 2,
      px = Math.cos(a) * rx,
      py = Math.sin(a) * ry,
      X = x + px * c - py * sn,
      Y = y + px * sn + py * c;
    i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
  }
  ctx.closePath();
}
function drawShape(ctx, L, cx, cy, s, R) {
  const big = (R + 2) * s;
  ctx.fillStyle = L.color || '#000000';
  ctx.beginPath();
  if (L.shape === 'cover') {
    ctx.rect(cx - big, cy - big, 2 * big, 2 * big);
    ctx.fill();
    return;
  }
  if (L.soft > 0 && 'filter' in ctx) ctx.filter = `blur(${(L.soft * s) / 2}px)`;
  if (L.invert) {
    ctx.rect(cx - big * 1.5, cy - big * 1.5, 3 * big, 3 * big);
    shapePath(ctx, L, cx, cy, s);
    ctx.fill('evenodd');
  } else {
    shapePath(ctx, L, cx, cy, s);
    ctx.fill();
  }
  ctx.filter = 'none';
}
function drawThumb(c, d, px) {
  const r = DPR();
  c.width = c.height = px * r;
  const ctx = c.getContext('2d');
  const s = (px * r) / (S.cut + 2);
  paintBadge(ctx, d, (px * r) / 2, (px * r) / 2, s, S.cut / 2);
  ctx.strokeStyle = css('--line');
  ctx.lineWidth = r;
  ctx.beginPath();
  ctx.arc((px * r) / 2, (px * r) / 2, (S.cut / 2) * s, 0, Math.PI * 2);
  ctx.stroke();
}
