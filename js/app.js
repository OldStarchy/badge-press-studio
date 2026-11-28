/* ---------- tabs ---------- */
function showTab(t) {
  S.tab = t;
  store('bp.settings', S);
  for (const k of ['design', 'preview', 'sheet']) {
    $('#view-' + k).hidden = t !== k;
    $('#tab-' + k).setAttribute('aria-selected', t === k);
  }
  if (t === 'sheet') renderSheet();
  else {
    drawEditor();
    renderLib();
  }
  if (t === 'preview') Preview.open();
  drawMini();
}
$('#tab-design').onclick = () => showTab('design');
$('#tab-sheet').onclick = () => showTab('sheet');
$('#tab-preview').onclick = () => showTab('preview');
$('#toPreview').onclick = () => showTab('preview');
$('#pvEdit').onclick = () => showTab('design');

/* ---------- examples (first run only) ---------- */
function example(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 900;
  const g = c.getContext('2d'),
    m = 450;
  if (kind === 0) {
    g.fillStyle = '#FFC93C';
    g.fillRect(0, 0, 900, 900);
    g.fillStyle = '#FF8A3D';
    for (let i = 0; i < 24; i += 2) {
      g.beginPath();
      g.moveTo(m, m);
      g.arc(m, m, 700, (i * Math.PI) / 12, ((i + 1) * Math.PI) / 12);
      g.fill();
    }
    g.fillStyle = '#2E4FE0';
    g.beginPath();
    g.arc(m, m, 250, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '800 120px "Bricolage Grotesque", system-ui, sans-serif';
    g.fillText('HELLO', m, m + 6);
  } else {
    g.fillStyle = '#E9F6F3';
    g.fillRect(0, 0, 900, 900);
    g.fillStyle = '#1B998B';
    g.save();
    g.translate(m, m);
    g.rotate(-Math.PI / 4);
    for (let x = -800; x < 800; x += 90) g.fillRect(x, -800, 45, 1600);
    g.restore();
    g.fillStyle = '#14171C';
    g.beginPath();
    g.arc(m, m, 200, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#E9F6F3';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '800 150px "Bricolage Grotesque", system-ui, sans-serif';
    g.fillText('Nº7', m, m + 8);
  }
  return c.toDataURL('image/png');
}

/* ---------- boot ---------- */
(async () => {
  syncSize();
  syncSheetSettings();
  await DB.open();
  designs = (await DB.all()).sort((a, b) => a.order - b.order);
  let seeded = false;
  try {
    seeded = !!localStorage.getItem('bp.seeded');
  } catch (e) {}
  if (!designs.length && !seeded) {
    try {
      await document.fonts.ready;
    } catch (e) {}
    ['Sunburst (example)', 'Stripes (example)'].forEach((n, i) => {
      const d = blank(n);
      d.order = Date.now() + i;
      const L = newImageLayer('Artwork');
      L.img = example(i);
      L.iw = L.ih = 900;
      d.layers.push(L);
      d.cur = L.id;
      designs.push(d);
      DB.put(d);
    });
    try {
      localStorage.setItem('bp.seeded', '1');
    } catch (e) {}
  }
  designs.forEach(layersOf);
  await Promise.all(designs.flatMap(d => imageLayers(d).map(loadImg)));
  designs.forEach(d => {
    lastState[d.id] = snap(d);
  }); // baseline so the first edit after load can be undone
  selId = designs[0]?.id || null;
  showTab(['sheet', 'preview'].includes(S.tab) ? S.tab : 'design');
  syncControls();
})();
