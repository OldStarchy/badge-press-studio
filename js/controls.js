/* ---------- controls ---------- */
const r2 = v => Math.round(v * 100) / 100;
function syncControls() {
  const D = sel();
  const on = !!D;
  $('#controls')
    .querySelectorAll('input,button,select')
    .forEach(el => (el.disabled = !on));
  if (!D) return;
  setIdle($('#name'), D.name);
  renderLayers(D);
  const CL = curLayer(D);
  $('#noLayerHint').hidden = !!layersOf(D).length;
  $('#layerHead').hidden = !CL;
  if (CL) setIdle($('#layerName'), CL.name);
  $('#imgProps').hidden = !(CL && CL.kind === 'image');
  $('#textProps').hidden = !(CL && CL.kind === 'text');
  $('#shapeProps').hidden = !(CL && CL.kind === 'shape');
  if (CL) {
    $('#lyOp').value = CL.opacity ?? 100;
    $('#lyOpV').textContent = (CL.opacity ?? 100) + '%';
    $('#lyBlend').value = CL.blend || 'source-over';
  }
  if (CL && CL.kind === 'shape') syncShapeProps(CL);
  if (CL && CL.kind === 'image') {
    const d = CL,
      hasImg = !!imgs.get(d.id);
    setIdle($('#w'), r2(d.w));
    setIdle($('#x'), r2(d.x));
    setIdle($('#y'), r2(d.y));
    setIdle($('#rot'), r2(d.rot));
    $('#zoom').value = Math.log(d.w);
    $('#sampling').value = d.pixel ? 'pixel' : 'smooth';
    [
      '#zoom',
      '#w',
      '#x',
      '#y',
      '#rot',
      '#fillCut',
      '#fillFold',
      '#fillFace',
      '#fitCut',
      '#fitFold',
      '#fitFace',
      '#centre',
      '#rot90',
      '#removeImg',
      '#sampling',
      '#keyOn',
    ].forEach(q => ($(q).disabled = !hasImg));
    const k = keyOf(d);
    $('#keyOn').checked = k.on;
    $('#keyColor').value = k.color;
    $('#keyTol').value = k.tol;
    $('#keyFea').value = k.fea;
    $('#keyTolV').textContent = k.tol + '%';
    $('#keyFeaV').textContent = k.fea + '%';
    $('#keyFields').hidden = !(hasImg && k.on);
    $('#replace').textContent = hasImg ? 'Replace image' : 'Choose image';
  }
  if (CL && CL.kind === 'text') syncTextProps(CL);
  syncBg(D);
  syncData(D);
  refreshColourFields();
  $('#del').textContent = 'Delete design';
  delArmed = false;
}
/* edits can arrive faster than the screen refreshes: save immediately, redraw at most once per frame */
let frameQ = 0;
function changed() {
  const d = sel();
  if (d) saveSoon(d);
  if (frameQ) return;
  frameQ = requestAnimationFrame(() => {
    frameQ = 0;
    drawEditor();
    syncControls();
    renderLib(true);
    if (S.tab === 'preview') Preview.refresh();
  });
}
const num = (id, fn) =>
  $(id).addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    const d = curImg();
    if (!d || !isFinite(v)) return;
    fn(d, v);
    changed();
  });
num('#w', (d, v) => (d.w = Math.max(1, v)));
num('#x', (d, v) => (d.x = v));
num('#y', (d, v) => (d.y = v));
num('#rot', (d, v) => (d.rot = v));
$('#zoom').addEventListener('input', e => {
  const d = curImg();
  if (!d) return;
  scaleAbout(d, Math.exp(+e.target.value) / d.w, { x: d.x, y: d.y });
});
$('#name').addEventListener('input', e => {
  const d = sel();
  if (!d) return;
  d.name = e.target.value;
  saveSoon(d);
  renderLib();
});
$('#layerName').addEventListener('input', e => {
  const L = curLayer();
  if (!L) return;
  L.name = e.target.value;
  changed();
});
/* colour fields: swatch + editable hex + copy/paste with an in-app colour clipboard */
let colourClip = null;
const ICON_COPY =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';
function normHex(v) {
  v = String(v).trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(v))
    v = v
      .split('')
      .map(h => h + h)
      .join('');
  return /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toLowerCase() : null;
}
function setColourInput(ci, v) {
  if (ci.value === v) return;
  ci.value = v;
  ci.dispatchEvent(new Event('input', { bubbles: true }));
}
function colourField(ci) {
  const w = document.createElement('div');
  w.className = 'cfield';
  const hx = document.createElement('input');
  hx.type = 'text';
  hx.className = 'hex';
  hx.spellcheck = false;
  hx.maxLength = 7;
  hx.value = ci.value;
  hx.id = ci.id + '-hex';
  hx.setAttribute('aria-label', (ci.getAttribute('aria-label') || 'Colour') + ' hex');
  const cp = document.createElement('button');
  cp.type = 'button';
  cp.className = 'btn ibtn';
  cp.innerHTML = ICON_COPY;
  cp.title = 'Copy colour';
  cp.setAttribute('aria-label', 'Copy colour');
  const ps = document.createElement('button');
  ps.type = 'button';
  ps.className = 'btn ibtn paste';
  ps.innerHTML = '<span class="sw"></span>';
  ps.setAttribute('aria-label', 'Paste copied colour');
  hx.addEventListener('input', () => {
    const v = normHex(hx.value);
    if (v) setColourInput(ci, v);
  });
  hx.addEventListener('blur', () => {
    hx.value = ci.value;
  });
  hx.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      hx.value = ci.value;
      hx.select();
    }
  });
  ci.addEventListener('input', () => {
    if (document.activeElement !== hx) hx.value = ci.value;
  });
  cp.onclick = () => {
    colourClip = ci.value;
    try {
      navigator.clipboard?.writeText(colourClip).catch(() => {});
    } catch (e) {}
    refreshColourFields();
    cp.classList.add('done');
    setTimeout(() => cp.classList.remove('done'), 700);
  };
  ps.onclick = () => {
    if (colourClip) {
      setColourInput(ci, colourClip);
      hx.value = colourClip;
    }
  };
  ci.replaceWith(w);
  w.append(ci, hx, cp, ps);
  w._sync = () => {
    if (document.activeElement !== hx) hx.value = ci.value;
    ps.disabled = !colourClip || ci.disabled;
    ps.title = colourClip ? 'Paste ' + colourClip : 'Copy a colour first';
    ps.firstChild.style.background = colourClip || 'transparent';
    hx.disabled = cp.disabled = ci.disabled;
  };
  w._sync();
  return w;
}
function refreshColourFields() {
  document.querySelectorAll('.cfield').forEach(w => w._sync && w._sync());
}
colourField($('#bgColor'));
colourField($('#keyColor'));
$('#bgColor').setAttribute('aria-label', 'Background colour');
$('#keyColor').setAttribute('aria-label', 'Key colour');

/* key controls */
$('#keyOn').addEventListener('change', e => {
  const d = curImg();
  if (!d) return;
  const k = keyOf(d);
  k.on = e.target.checked;
  if (k.on && !k.picked) {
    const raw = raws.get(d.id);
    if (raw) {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const g = c.getContext('2d');
      g.drawImage(raw, 0, 0, 1, 1, 0, 0, 1, 1);
      const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
      k.color = '#' + [r, gg, b].map(x => x.toString(16).padStart(2, '0')).join('');
    }
  }
  applyKey(d);
  changed();
});
$('#keyColor').addEventListener('input', e => {
  const d = curImg();
  if (!d) return;
  const k = keyOf(d);
  k.color = e.target.value;
  k.picked = true;
  keySoon(d);
});
$('#keyTol').addEventListener('input', e => {
  const d = curImg();
  if (!d) return;
  keyOf(d).tol = +e.target.value;
  $('#keyTolV').textContent = e.target.value + '%';
  keySoon(d);
});
$('#keyFea').addEventListener('input', e => {
  const d = curImg();
  if (!d) return;
  keyOf(d).fea = +e.target.value;
  $('#keyFeaV').textContent = e.target.value + '%';
  keySoon(d);
});
$('#keyPick').onclick = () => setPick(!pickMode);

/* background controls */
$('#bgPreset').innerHTML =
  '<option value="">Choose a preset…</option>' +
  PRESETS.map((p, i) => `<option value="${i}">${p[0]}</option>`).join('');
$('#bgPreset').addEventListener('change', e => {
  const d = sel();
  if (!d || e.target.value === '') return;
  const f = fillOf(d),
    p = JSON.parse(JSON.stringify(PRESETS[+e.target.value][1]));
  Object.assign(f, p);
  f.preset = +e.target.value;
  bgChanged(true, true);
});
function bgChanged(rebuild, keepPreset) {
  const d = sel();
  if (!d) return;
  if (!keepPreset) delete fillOf(d).preset;
  if (rebuild) $('#stops').dataset.for = '';
  saveSoon(d);
  drawEditor();
  syncBg(d);
  renderLib(true);
}
$('#bgType').addEventListener('change', e => {
  const d = sel();
  if (!d) return;
  fillOf(d).type = e.target.value;
  bgChanged(true);
});
$('#bgColor').addEventListener('input', e => {
  const d = sel();
  if (!d) return;
  fillOf(d).color = e.target.value;
  bgChanged();
});
$('#bgAngle').addEventListener('input', e => {
  const d = sel();
  const v = parseFloat(e.target.value);
  if (!d || !isFinite(v)) return;
  fillOf(d).angle = v;
  bgChanged();
});
$('#bgRep').addEventListener('input', e => {
  const d = sel();
  const v = parseInt(e.target.value);
  if (!d || !(v >= 1)) return;
  fillOf(d).repeat = Math.min(96, v);
  bgChanged();
});
$('#bgMirror').addEventListener('change', e => {
  const d = sel();
  if (!d) return;
  fillOf(d).mirror = e.target.checked;
  bgChanged();
});
$('#addStop').onclick = () => {
  const d = sel();
  if (!d) return;
  const f = fillOf(d),
    st = [...f.stops].sort((a, b) => a.p - b.p);
  let gi = 0,
    gs = -1;
  for (let i = 0; i < st.length - 1; i++) {
    const g = st[i + 1].p - st[i].p;
    if (g > gs) {
      gs = g;
      gi = i;
    }
  }
  f.stops.push({ c: st[gi]?.c || '#888888', p: Math.round(st.length > 1 ? (st[gi].p + st[gi + 1].p) / 2 : 50) });
  bgChanged(true);
};
/* don't rewrite a field the user is typing in ("6." would become "6") */
const setIdle = (el, v) => {
  if (document.activeElement !== el) el.value = v;
};
function syncBg(d) {
  const f = fillOf(d),
    grad = f.type !== 'solid';
  $('#bgPreset').value = f.preset != null && PRESETS[f.preset] ? String(f.preset) : '';
  $('#bgType').value = f.type;
  $('#bgColor').value = f.color;
  setIdle($('#bgAngle'), f.angle || 0);
  setIdle($('#bgRep'), f.repeat || 1);
  $('#bgMirror').checked = !!f.mirror;
  $('#bgColorWrap').hidden = grad;
  $('#bgAngleWrap').hidden = !(f.type === 'linear' || f.type === 'conic');
  $('#bgRepWrap').hidden = !grad;
  $('#bgMirrorWrap').hidden = !grad;
  $('#stops').hidden = !grad;
  $('#stopBtns').hidden = !grad;
  const box = $('#stops');
  if (box.dataset.for !== d.id || box.children.length !== f.stops.length) {
    box.dataset.for = d.id;
    box.innerHTML = '';
    f.stops.forEach((s, i) => {
      const row = document.createElement('div');
      row.className = 'stop';
      const c = document.createElement('input');
      c.type = 'color';
      c.value = s.c;
      c.id = 'stop-c-' + i;
      c.setAttribute('aria-label', 'Stop ' + (i + 1) + ' colour');
      const cf = colourField(c);
      const u = document.createElement('div');
      u.className = 'unit';
      const p = document.createElement('input');
      p.type = 'number';
      p.min = 0;
      p.max = 100;
      p.step = 1;
      p.value = s.p;
      p.id = 'stop-p-' + i;
      p.setAttribute('aria-label', 'Stop ' + (i + 1) + ' position');
      const sp = document.createElement('span');
      sp.textContent = '%';
      u.append(p, sp);
      const x = document.createElement('button');
      x.className = 'btn ibtn';
      x.textContent = '✕';
      x.title = 'Remove stop';
      x.setAttribute('aria-label', 'Remove stop ' + (i + 1));
      x.disabled = f.stops.length <= 2;
      c.oninput = () => {
        s.c = c.value;
        bgChanged();
      };
      p.oninput = () => {
        const v = parseFloat(p.value);
        if (isFinite(v)) {
          s.p = Math.min(100, Math.max(0, v));
          bgChanged();
        }
      };
      x.onclick = () => {
        f.stops.splice(i, 1);
        bgChanged(true);
      };
      row.append(cf, u, x);
      box.append(row);
    });
  }
  box.querySelectorAll('.ibtn[title="Remove stop"]').forEach(b => (b.disabled = f.stops.length <= 2));
  refreshColourFields();
}
$('#sampling').addEventListener('change', e => {
  const d = curImg();
  if (!d) return;
  d.pixel = e.target.value === 'pixel';
  changed();
});
function rotatedBox(d) {
  const t = (d.rot * Math.PI) / 180,
    w = d.w,
    h = (d.w * d.ih) / d.iw,
    c = Math.abs(Math.cos(t)),
    s = Math.abs(Math.sin(t));
  return [w * c + h * s, w * s + h * c];
}
/* three circles: cut line, visible fold edge (face + fold width), front face. Rotation is about the image centre, so it doesn't change coverage. */
const foldR = () => Math.min(S.cut / 2, S.visible / 2 + (+S.fold || 0));
const radii = { Cut: () => S.cut / 2, Fold: foldR, Face: () => S.visible / 2 };
for (const [k, rf] of Object.entries(radii)) {
  $('#fill' + k).onclick = () => {
    const d = curImg();
    if (!d) return;
    const D = 2 * rf();
    d.w = D * Math.max(1, d.iw / d.ih);
    d.x = 0;
    d.y = 0;
    changed();
  }; // shorter side = diameter
  $('#fit' + k).onclick = () => {
    const d = curImg();
    if (!d) return;
    const D = 2 * rf();
    d.w = (D * d.iw) / Math.hypot(d.iw, d.ih);
    d.x = 0;
    d.y = 0;
    changed();
  }; // diagonal = diameter
}
$('#centre').onclick = () => {
  const d = curImg();
  if (!d) return;
  d.x = 0;
  d.y = 0;
  changed();
};
$('#rot90').onclick = () => {
  const d = curImg();
  if (!d) return;
  d.rot = (((d.rot + 90) % 360) + 360) % 360;
  changed();
};
$('#removeImg').onclick = () => {
  const d = curImg();
  if (!d) return;
  d.img = null;
  imgs.delete(d.id);
  raws.delete(d.id);
  rawSrc.delete(d.id);
  changed();
};
$('#replace').onclick = () => {
  fileTarget = 'replace';
  $('#file').click();
};
$('#newImg').onclick = () => {
  fileTarget = 'new';
  $('#file').click();
};
$('#newBlank').onclick = () => {
  const d = blank('Blank badge');
  designs.push(d);
  DB.put(d);
  select(d.id);
  scheduleCommit(d);
};
$('#dup').onclick = async () => {
  const s = sel();
  if (!s) return;
  const d = snap(s);
  d.id = uid();
  d.name = s.name + ' copy';
  d.order = Date.now();
  const map = {};
  for (const L of d.layers) {
    const n = uid();
    map[L.id] = n;
    L.id = n;
  }
  d.cur = map[s.cur] || null;
  layersOf(d);
  designs.push(d);
  DB.put(d);
  await Promise.all(imageLayers(d).map(loadImg));
  select(d.id);
  scheduleCommit(d);
};
let delArmed = false;
$('#del').onclick = () => {
  const d = sel();
  if (!delArmed) {
    delArmed = true;
    $('#del').textContent = 'Confirm delete';
    return;
  }
  flushCommits();
  undoStack.push(removeDesign(d));
  redoStack.length = 0;
  syncUndo();
};

function blank(name) {
  return {
    id: uid(),
    name,
    order: Date.now(),
    fill: defFill(),
    layers: [],
    cur: null,
    data: { cols: [], rows: [], preview: 0 },
  };
}
