/* ---------- images in ---------- */
let fileTarget = 'new';
$('#file').addEventListener('change', e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) ingest(f, fileTarget);
});
async function ingest(file, target) {
  const url = URL.createObjectURL(file);
  const im = new Image();
  await new Promise(r => {
    im.onload = r;
    im.onerror = r;
    im.src = url;
  });
  let iw = im.naturalWidth || im.width,
    ih = im.naturalHeight || im.height;
  if (!iw || !ih) {
    URL.revokeObjectURL(url);
    return;
  }
  const MAX = 2400;
  let k = Math.min(1, MAX / Math.max(iw, ih));
  if (/svg/.test(file.type)) k = MAX / Math.max(iw, ih);
  const c = document.createElement('canvas');
  c.width = Math.round(iw * k);
  c.height = Math.round(ih * k);
  const cg = c.getContext('2d');
  const small = Math.max(iw, ih) <= 256 && !/svg/.test(file.type);
  cg.imageSmoothingEnabled = !small;
  cg.drawImage(im, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  const data = /jpe?g/.test(file.type) ? c.toDataURL('image/jpeg', 0.92) : c.toDataURL('image/png');
  const base = file.name.replace(/\.[^.]+$/, '').slice(0, 40);
  let D = target === 'new' ? null : sel(),
    L = target === 'replace' ? curImg() : null;
  if (!D) {
    D = blank(base.slice(0, 60) || 'New badge');
    designs.push(D);
  }
  if (!L) {
    L = newImageLayer(base || 'Image');
    layersOf(D).push(L);
  }
  D.cur = L.id;
  const fresh = !L.img;
  L.img = data;
  L.iw = c.width;
  L.ih = c.height;
  L.x = 0;
  L.y = 0;
  L.rot = 0;
  if (fresh || small) L.pixel = small;
  L.w = S.cut / Math.min(1, L.ih / L.iw); // fill the cut circle
  await loadImg(L);
  DB.put(D);
  select(D.id);
  scheduleCommit(D);
  return D;
}
const stage = $('#stage');
let dragDepth = 0;
stage.addEventListener('dragenter', e => {
  e.preventDefault();
  dragDepth++;
  $('#drop').hidden = false;
});
stage.addEventListener('dragleave', () => {
  if (--dragDepth <= 0) {
    dragDepth = 0;
    $('#drop').hidden = true;
  }
});
stage.addEventListener('dragover', e => e.preventDefault());
const dropTarget = () => (!sel() ? 'new' : curImg() ? 'replace' : 'layer');
stage.addEventListener('drop', e => {
  e.preventDefault();
  dragDepth = 0;
  $('#drop').hidden = true;
  const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/'));
  if (f) ingest(f, dropTarget());
});
{
  const pb = $('#pasteBox'),
    ph = pb.dataset.ph;
  let t = 0;
  const say = m => {
    pb.dataset.ph = m;
    clearTimeout(t);
    t = setTimeout(() => (pb.dataset.ph = ph), 1800);
  };
  const pick = dt =>
    [...(dt?.files || [])].find(f => f.type.startsWith('image/')) ||
    [...(dt?.items || [])].find(i => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile();
  pb.addEventListener('beforeinput', e => e.preventDefault());
  pb.addEventListener('input', () => {
    pb.textContent = '';
  });
  pb.addEventListener('paste', e => {
    e.preventDefault();
    e.stopPropagation();
    pb.textContent = '';
    const f = pick(e.clipboardData);
    if (f) {
      say('Added as a new design');
      ingest(f, 'new');
    } else say('No image on the clipboard');
  });
  pb.addEventListener('dragover', e => {
    e.preventDefault();
    e.stopPropagation();
    pb.classList.add('over');
  });
  pb.addEventListener('dragleave', () => pb.classList.remove('over'));
  pb.addEventListener('drop', e => {
    e.preventDefault();
    e.stopPropagation();
    pb.classList.remove('over');
    const f = pick(e.dataTransfer);
    if (f) {
      say('Added as a new design');
      ingest(f, 'new');
    } else say('That was not an image');
  });
}
document.addEventListener('paste', e => {
  if (S.tab !== 'design' || e.target.matches('input,textarea')) return;
  const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
  if (it) {
    e.preventDefault();
    ingest(it.getAsFile(), dropTarget());
  }
});

/* ---------- library ---------- */
function fillLib(box) {
  box.innerHTML = '';
  if (!designs.length) {
    box.innerHTML = '<p class="empty">No designs yet. Make one on the Design tab.</p>';
    return;
  }
  for (const d of designs) {
    const b = document.createElement('button');
    b.className = 'item';
    b.setAttribute('aria-current', d.id === selId);
    const c = document.createElement('canvas');
    c.className = 'th';
    c.dataset.id = d.id;
    drawThumb(c, d, 40);
    const n = document.createElement('span');
    n.className = 'nm';
    n.textContent = d.name || 'Untitled';
    b.append(c, n);
    b.onclick = () => select(d.id);
    box.append(b);
  }
}
function renderLib(thumbsOnly) {
  const lib = $('#lib');
  if (thumbsOnly) {
    const d = sel();
    if (!d) return; // only the selected design can have changed; skip lists on hidden tabs
    document.querySelectorAll('#lib canvas.th,#pvLib canvas.th').forEach(c => {
      if (c.dataset.id === d.id && c.offsetParent) drawThumb(c, d, 40);
    });
    return;
  }
  fillLib($('#pvLib'));
  lib.innerHTML = '';
  if (!designs.length) {
    lib.innerHTML = '<p class="empty">No designs yet. Start with an image.</p>';
    return;
  }
  for (const d of designs) {
    const b = document.createElement('button');
    b.className = 'item';
    b.setAttribute('aria-current', d.id === selId);
    const c = document.createElement('canvas');
    c.className = 'th';
    c.dataset.id = d.id;
    drawThumb(c, d, 40);
    const n = document.createElement('span');
    n.className = 'nm';
    n.textContent = d.name || 'Untitled';
    b.append(c, n);
    b.onclick = () => select(d.id);
    lib.append(b);
  }
}
function select(id) {
  selId = id;
  {
    const d0 = designs.find(x => x.id === id);
    if (d0) layersOf(d0);
  }
  if (S.tab === 'preview') queueMicrotask(() => Preview.refresh());
  {
    const d = designs.find(x => x.id === id);
    if (d && !lastState[id]) lastState[id] = snap(d);
  }
  syncUndo();
  renderLib();
  syncControls();
  drawEditor();
}
