/* ---------- project files: every design (images embedded as data URLs), quantities and the print/badge settings ---------- */
const PROJECT_FORMAT = 'badge-press-studio-project',
  PROJECT_KEYS = [
    'cut',
    'visible',
    'fold',
    'paper',
    'margin',
    'gap',
    'ring',
    'emptyGuides',
    'scaleBar',
    'tickMode',
    'cutColor',
    'cutAlpha',
    'cutW',
    'guideColor',
    'guideAlpha',
    'guideW',
    'anchor',
  ];
function saveFile(name, blob) {
  const a = document.createElement('a'),
    u = URL.createObjectURL(blob);
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30000);
}
function projMsg(text, { err = false, choice = false, auto = 0 } = {}) {
  const b = $('#projBar');
  b.hidden = !text;
  b.classList.toggle('err', err);
  $('#projMsg').textContent = text || '';
  $('#projChoice').hidden = !choice;
  clearTimeout(projMsg.t);
  if (auto)
    projMsg.t = setTimeout(() => {
      b.hidden = true;
    }, auto);
}
$('#projSave').onclick = () => {
  flushCommits();
  const settings = {};
  for (const k of PROJECT_KEYS) settings[k] = S[k];
  const proj = {
    format: PROJECT_FORMAT,
    version: 2,
    saved: new Date().toISOString(),
    settings,
    designs: designs.map(d => ({ ...d })),
    qty: { ...qty },
  };
  const day = new Date().toISOString().slice(0, 10),
    name = `badge-project-${day}.json`;
  saveFile(name, new Blob([JSON.stringify(proj)], { type: 'application/json' }));
  projMsg(`Saved ${designs.length} design${designs.length === 1 ? '' : 's'} to ${name}.`, { auto: 4000 });
};
let pendingProj = null;
$('#projOpen').onclick = () => $('#projFile').click();
$('#projFile').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  let p;
  try {
    p = JSON.parse(await f.text());
  } catch (_) {
    projMsg(`${f.name} isn't a project file (it isn't valid JSON).`, { err: true, auto: 6000 });
    return;
  }
  if (!p || p.format !== PROJECT_FORMAT || !Array.isArray(p.designs)) {
    projMsg(`${f.name} isn't a Badge Press Studio project.`, { err: true, auto: 6000 });
    return;
  }
  if ((p.version | 0) > 2) {
    projMsg(`${f.name} was saved by a newer version of the app. Reload the page and try again.`, {
      err: true,
      auto: 8000,
    });
    return;
  }
  pendingProj = p;
  const n = p.designs.length;
  if (!designs.length) return applyProject('replace');
  projMsg(`${f.name}: ${n} design${n === 1 ? '' : 's'}. Replace what's here, or add them alongside?`, { choice: true });
});
$('#projCancel').onclick = () => {
  pendingProj = null;
  projMsg('');
};
$('#projReplace').onclick = () => applyProject('replace');
$('#projAdd').onclick = () => applyProject('add');
function cleanImageFields(o) {
  if (typeof o.img !== 'string' || !/^data:image\//.test(o.img)) o.img = null; // only embedded images, never URLs
  for (const k of ['w', 'x', 'y', 'rot', 'iw', 'ih']) {
    const v = +o[k];
    o[k] = isFinite(v) ? v : 0;
  }
  if (!o.key || typeof o.key !== 'object') o.key = defKey();
  o.iw = o.iw > 0 ? o.iw : 1;
  o.ih = o.ih > 0 ? o.ih : 1;
  o.w = o.w > 0 ? o.w : S.cut;
  o.pixel = !!o.pixel;
}
function cleanDesign(raw, newId) {
  if (!raw || typeof raw !== 'object') return null;
  const d = { ...raw };
  delete d.layers;
  Object.assign(d, { id: newId ? uid() : String(raw.id || uid()), name: String(raw.name || 'Untitled').slice(0, 60) });
  if (!d.fill || typeof d.fill !== 'object' || !Array.isArray(d.fill.stops) || d.fill.stops.length < 2)
    d.fill = defFill();
  if (Array.isArray(raw.layers)) {
    for (const k of IMG_FIELDS) delete d[k];
    d.layers = raw.layers
      .filter(L => L && typeof L === 'object' && (L.kind === 'image' || L.kind === 'text' || L.kind === 'shape'))
      .map(L => {
        const o = JSON.parse(JSON.stringify({ ...L, img: null }));
        o.img = L.img;
        o.id = newId ? uid() : String(L.id || uid());
        o.name = String(o.name || (o.kind === 'image' ? 'Image' : 'Text')).slice(0, 40);
        o.hidden = !!o.hidden;
        o.opacity = Math.min(100, Math.max(0, isFinite(+o.opacity) ? +o.opacity : 100));
        o.blend = typeof o.blend === 'string' ? o.blend : 'source-over';
        if (o.kind === 'image') cleanImageFields(o);
        else if (o.kind === 'shape') {
          delete o.img;
          o.shape = ['cover', 'circle', 'polygon'].includes(o.shape) ? o.shape : 'cover';
          o.color = normHex(o.color || '') || '#000000';
          for (const k of ['sides', 'r', 'sw', 'sh', 'cx', 'cy', 'angle', 'soft']) {
            const v = +o[k];
            if (!isFinite(v)) delete o[k];
          }
          o.invert = !!o.invert;
        } else {
          o.mode = o.mode === 'arc' ? 'arc' : 'box';
          o.tpl = String(o.tpl ?? '');
          delete o.img;
        }
        return o;
      });
  } else if (raw.img !== undefined || raw.iw !== undefined) cleanImageFields(d);
  const dt = raw.data;
  d.data = { cols: [], rows: [], preview: 0 };
  if (dt && Array.isArray(dt.cols) && Array.isArray(dt.rows)) {
    d.data.cols = dt.cols.map(c => String(c).slice(0, 60));
    d.data.rows = dt.rows.filter(Array.isArray).map(r => r.map(c => String(c ?? '')));
  }
  layersOf(d);
  d.cur = d.layers[d.layers.length - 1]?.id || null;
  return d;
}
async function applyProject(mode) {
  const p = pendingProj;
  pendingProj = null;
  if (!p) return;
  projMsg('Loading project…');
  const replace = mode === 'replace',
    idMap = {};
  const incoming = p.designs
    .map(raw => {
      const d = cleanDesign(raw, !replace);
      if (d && raw && raw.id) idMap[raw.id] = d.id;
      return d;
    })
    .filter(Boolean);
  if (replace) {
    DB.clear();
    designs = [];
    qty = {};
    imgs.clear();
    raws.clear();
    rawSrc.clear();
    undoStack.length = redoStack.length = 0;
    for (const k in lastState) delete lastState[k];
    if (p.settings && typeof p.settings === 'object')
      for (const k of PROJECT_KEYS) if (k in p.settings) S[k] = p.settings[k];
    S.fold = Math.max(0.5, +S.fold || 1.5);
    if (!S.anchor || !isFinite(+S.anchor.x) || !isFinite(+S.anchor.y)) S.anchor = { x: 0, y: 0 };
    store('bp.settings', S);
  }
  const base = Date.now();
  incoming.forEach((d, i) => {
    d.order = base + i;
    designs.push(d);
    DB.put(d);
  });
  if (p.qty && typeof p.qty === 'object')
    for (const [id, n] of Object.entries(p.qty)) if (idMap[id] && n > 0) qty[idMap[id]] = n | 0;
  store('bp.qty', qty);
  await Promise.all(incoming.flatMap(d => imageLayers(d).map(loadImg)));
  incoming.forEach(d => {
    lastState[d.id] = snap(d);
  });
  syncSize();
  syncSheetSettings();
  syncUndo();
  select(incoming[0]?.id || designs[0]?.id || null);
  showTab(S.tab);
  projMsg(
    `${replace ? 'Opened' : 'Added'} ${incoming.length} design${incoming.length === 1 ? '' : 's'}${replace ? ' and the project settings' : ''}.`,
    { auto: 4000 }
  );
}
