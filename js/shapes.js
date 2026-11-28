/* ----- opacity + blend (every layer) and shape layers ----- */
$('#lyOp').addEventListener('input', e => {
  const L = curLayer();
  if (!L) return;
  L.opacity = +e.target.value;
  $('#lyOpV').textContent = e.target.value + '%';
  changed();
});
$('#lyBlend').addEventListener('change', e => {
  const L = curLayer();
  if (!L) return;
  L.blend = e.target.value;
  changed();
});
colourField($('#shColor'));
function shapeEdit(fn) {
  const L = curShape();
  if (!L) return;
  fn(L);
  changed();
  if (S.tab === 'sheet') renderSheet();
}
$('#shKind').addEventListener('change', e =>
  shapeEdit(L => {
    L.shape = e.target.value;
  })
);
$('#shColor').addEventListener('input', e =>
  shapeEdit(L => {
    L.color = e.target.value;
  })
);
for (const [id, k, lo, hi] of [
  ['#shSides', 'sides', 3, 24],
  ['#shW', 'sw', 0.5, 999],
  ['#shH', 'sh', 0.5, 999],
  ['#shRot', 'angle', -3600, 3600],
  ['#shX', 'cx', -999, 999],
  ['#shY', 'cy', -999, 999],
])
  $(id).addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    if (!isFinite(v)) return;
    shapeEdit(L => {
      L[k] = Math.min(hi, Math.max(lo, k === 'sides' ? Math.round(v) : v));
    });
  });
$('#shInvert').addEventListener('change', e =>
  shapeEdit(L => {
    L.invert = e.target.checked;
  })
);
$('#shSoft').addEventListener('input', e => {
  $('#shSoftV').textContent = e.target.value + ' mm';
  shapeEdit(L => {
    L.soft = +e.target.value;
  });
});
$('#shFace').onclick = () =>
  shapeEdit(L => {
    L.sw = L.sh = S.visible;
    L.cx = 0;
    L.cy = 0;
  });
$('#shSquare').onclick = () =>
  shapeEdit(L => {
    L.sh = L.sw;
  });
$('#shCentre').onclick = () =>
  shapeEdit(L => {
    L.cx = 0;
    L.cy = 0;
  });
const SHAPE_PRESETS = {
  dim: { name: 'Dim', shape: 'cover', color: '#000000', opacity: 40, blend: 'source-over' },
  fade: { name: 'Fade', shape: 'cover', color: '#ffffff', opacity: 45, blend: 'source-over' },
  grey: { name: 'Desaturate', shape: 'cover', color: '#808080', opacity: 100, blend: 'saturation' },
  spot: {
    name: 'Spotlight',
    shape: 'circle',
    color: '#000000',
    opacity: 55,
    blend: 'source-over',
    invert: true,
    soft: 3,
    cx: 0,
    cy: 0,
    get sw() {
      return Math.round(S.visible * 0.72 * 2) / 2;
    },
    get sh() {
      return Math.round(S.visible * 0.72 * 2) / 2;
    },
  },
};
const presetNames = new Set(['shape', ...Object.values(SHAPE_PRESETS).map(p => p.name.toLowerCase())]);
document.querySelectorAll('[data-shape-preset]').forEach(
  b =>
    (b.onclick = () =>
      shapeEdit(L => {
        const p = SHAPE_PRESETS[b.dataset.shapePreset],
          D = sel();
        for (const k of ['shape', 'color', 'opacity', 'blend', 'invert', 'soft', 'cx', 'cy', 'sw', 'sh'])
          if (p[k] !== undefined) L[k] = p[k];
        if (p.invert === undefined) L.invert = false;
        if (p.soft === undefined) L.soft = 0;
        if (presetNames.has(L.name.replace(/\s+\d+$/, '').toLowerCase()))
          L.name = uniqueName({ layers: D.layers.filter(x => x !== L) }, p.name);
      }))
);
function syncShapeProps(L) {
  $('#shKind').value = L.shape;
  setIdle($('#shColor'), L.color);
  setIdle($('#shSides'), L.sides);
  const geo = L.shape !== 'cover';
  $('#shGeo').hidden = !geo;
  $('#shSidesWrap').hidden = L.shape !== 'polygon';
  for (const [id, v] of [
    ['#shW', r2(L.sw)],
    ['#shH', r2(L.sh)],
    ['#shRot', r2(L.angle)],
    ['#shX', r2(L.cx)],
    ['#shY', r2(L.cy)],
  ])
    setIdle($(id), v);
  $('#shInvert').checked = !!L.invert;
  $('#shSoft').value = L.soft || 0;
  $('#shSoftV').textContent = (L.soft || 0) + ' mm';
}
/* a new shape goes just above the top image layer, so it dims the art but not the text above it */
$('#addShapeLayer').onclick = () => {
  const D = sel();
  if (!D) return;
  const ls = layersOf(D),
    L = hydrate(newShapeLayer(uniqueName(D, 'Dim')));
  let at = 0;
  ls.forEach((x, i) => {
    if (x.kind === 'image') at = i + 1;
  });
  ls.splice(at, 0, L);
  D.cur = L.id;
  changed();
  if (S.tab === 'sheet') renderSheet();
};
