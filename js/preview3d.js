/* ---------- 3D preview: a pin-back button built as a lathe whose profile is parameterised by arc length,
   so the flat printed circle wraps over the dome, round the rim and under the back without stretching ---------- */
const Preview = (() => {
  let T = null,
    renderer,
    scene,
    camera,
    badge,
    paperMesh,
    backGroup,
    tex,
    loading = null,
    camDist = 1,
    home = null;
  const cv = $('#pv3d'),
    msg = $('#pvMsg');
  function loadThree() {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (loading) return loading;
    loading = new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
      sc.onload = () => res(window.THREE);
      sc.onerror = () => {
        loading = null;
        rej(new Error('three'));
      };
      document.head.append(sc);
    });
    return loading;
  }
  function profile() {
    // [r,z,arcLength] from the face centre outwards, round the lip and under the back
    const P = S.cut / 2,
      Rv = S.visible / 2,
      depth = Math.max(0.5, +S.fold || 0.5),
      re = 0.45,
      rb = 0.3,
      SIDE = (40 * Math.PI) / 180,
      D = Math.PI / 180;
    const Rf = Math.max(1, Rv - re * 0.5),
      hs = (Rf * Math.tan(6 * D)) / 2; // face crown: ~6 degrees at the edge (matches a real pressed badge)
    const pts = [];
    let x = 0,
      z = depth + hs,
      h = 0;
    for (let i = 0; i <= 48; i++) {
      const r = (Rf * i) / 48;
      pts.push([r, depth + hs * (1 - (r / Rf) ** 2)]);
    }
    x = Rf;
    z = depth;
    h = -Math.atan((2 * hs) / Rf);
    const arc = (rad, to, n) => {
      const cx = x + rad * Math.cos(h - Math.PI / 2),
        cz = z + rad * Math.sin(h - Math.PI / 2),
        h0 = h; // clockwise turn
      for (let i = 1; i <= n; i++) {
        h = h0 + ((to - h0) * i) / n;
        x = cx + rad * Math.cos(h + Math.PI / 2);
        z = cz + rad * Math.sin(h + Math.PI / 2);
        pts.push([x, z]);
      }
    };
    const line = (L, n) => {
      const x0 = x,
        z0 = z;
      for (let i = 1; i <= n; i++) {
        x = x0 + (Math.cos(h) * L * i) / n;
        z = z0 + (Math.sin(h) * L * i) / n;
        pts.push([x, z]);
      }
    };
    arc(re, -(Math.PI - SIDE), 14); // sharp front lip
    const dzBack = rb * (Math.sin(-(Math.PI - SIDE) + Math.PI / 2) - Math.sin(-Math.PI + Math.PI / 2)); // z lost turning the back edge
    line(Math.max(0, (z - dzBack) / Math.sin(SIDE)), 10); // fold slopes back toward the middle at 40 degrees
    const backR = x;
    arc(rb, -Math.PI, 8);
    line(Math.max(0, x), 30); // round the back edge, then flat inward
    const out = [[pts[0][0], pts[0][1], 0]];
    let acc = 0; // cut the profile off where the paper runs out (arc length = cut radius)
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-9) continue;
      if (acc + L >= P) {
        const t = (P - acc) / L;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, P]);
        break;
      }
      acc += L;
      out.push([b[0], b[1], acc]);
    }
    return { prof: out, H: depth, hs, outer: Rf + re, backR };
  }
  function paperGeometry(prof) {
    const SEG = 432,
      PLEATS = 72,
      pos = [],
      uv = [],
      idx = [],
      P = S.cut / 2,
      Rv = S.visible / 2,
      n = prof.length;
    for (let j = 0; j < n; j++) {
      const [r, z, s] = prof[j];
      // profile normal (for crimp pleats where the excess paper bunches up past the face edge)
      const a = prof[Math.max(0, j - 1)],
        b = prof[Math.min(n - 1, j + 1)],
        tr = b[0] - a[0],
        tz = b[1] - a[1],
        tl = Math.hypot(tr, tz) || 1,
        nr = tz / tl,
        nz = -tr / tl;
      const amp = 0.09 * Math.min(1, Math.max(0, (s - Rv - 0.4) / 1.2));
      for (let k = 0; k <= SEG; k++) {
        const th = (k / SEG) * Math.PI * 2,
          c = Math.cos(th),
          sn = Math.sin(th),
          w = amp * Math.sin(PLEATS * th);
        const rr = r + nr * w,
          zz = z + nz * w;
        pos.push(rr * c, rr * sn, zz);
        uv.push(0.5 + (s / (2 * P)) * c, 0.5 + (s / (2 * P)) * sn);
      }
    }
    for (let j = 0; j < n - 1; j++)
      for (let k = 0; k < SEG; k++) {
        const a = j * (SEG + 1) + k,
          b = a + SEG + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const COLLAR = 0.9;
  function buildBack(R) {
    // cream plastic back: a collar, a flat outer ring, a recessed centre, two pin holes, a vertical pin
    const g = new T.Group(),
      D2 = T.DoubleSide,
      plastic = new T.MeshPhongMaterial({ color: 0xe4dccb, specular: 0x1a1a1a, shininess: 18, side: D2 }),
      dark = new T.MeshPhongMaterial({ color: 0x50565d, specular: 0x444444, shininess: 50, side: D2 }),
      steel = new T.MeshPhongMaterial({ color: 0xd3d7dc, specular: 0xaaaaaa, shininess: 120 });
    R = Math.max(2, R);
    const Ri = R * 0.84,
      rec = 0.35,
      zb = -COLLAR;
    const tube = (r, h, z) => {
      const m = new T.Mesh(new T.CylinderGeometry(r, r, h, 120, 1, true), plastic);
      m.rotation.x = Math.PI / 2;
      m.position.z = z;
      return m;
    };
    const face = (geo, z, mat) => {
      const m = new T.Mesh(geo, mat || plastic);
      m.rotation.x = Math.PI;
      m.position.z = z;
      return m;
    };
    g.add(
      tube(R, COLLAR, -COLLAR / 2),
      face(new T.RingGeometry(Ri, R, 120), zb),
      tube(Ri, rec, zb + rec / 2),
      face(new T.CircleGeometry(Ri, 120), zb + rec)
    );
    const hy = Ri * 0.68,
      hr = Ri * 0.17;
    for (const y of [hy, -hy]) {
      const h = face(new T.CircleGeometry(hr, 40), zb + rec - 0.02, dark);
      h.position.y = y;
      g.add(h);
    }
    const pz = zb - 0.35,
      pin = new T.Mesh(new T.CylinderGeometry(0.36, 0.36, hy * 2, 16), steel);
    pin.position.set(0, 0, pz);
    g.add(pin); // pin runs top to bottom
    const loop = new T.Mesh(new T.TorusGeometry(0.75, 0.24, 10, 28), steel);
    loop.rotation.y = Math.PI / 2;
    loop.position.set(0, hy + 0.2, pz + 0.35);
    g.add(loop); // coiled hinge
    const hook = new T.Mesh(new T.TorusGeometry(0.7, 0.24, 10, 24, Math.PI * 1.15), steel);
    hook.rotation.y = Math.PI / 2;
    hook.rotation.x = Math.PI;
    hook.position.set(0, -hy, pz + 0.3);
    g.add(hook);
    return g;
  }
  function textureFor(d) {
    const N = 1024,
      c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d');
    paintBadge(g, d, N / 2, N / 2, N / S.cut, S.cut / 2);
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }
  function build() {
    const d = sel(),
      old = scene.getObjectByName('pivot'),
      keepQ = old ? old.quaternion.clone() : home.clone();
    if (old) {
      scene.remove(old);
      old.traverse(o => {
        o.geometry && o.geometry.dispose();
        o.material && o.material.dispose();
      });
    }
    if (tex) tex.dispose();
    tex = null;
    if (!d) {
      render();
      return;
    }
    const { prof, H, hs, outer, backR } = profile();
    tex = textureFor(d);
    paperMesh = new T.Mesh(
      paperGeometry(prof),
      new T.MeshPhongMaterial({ map: tex, specular: 0x2a2a2a, shininess: 35, side: T.DoubleSide })
    );
    badge = new T.Group();
    badge.add(paperMesh);
    badge.add(buildBack(backR - 0.7)); // the back collar covers the tucked-under paper
    const pivot = new T.Group();
    badge.position.z = -(H + hs - COLLAR) / 2;
    pivot.add(badge);
    pivot.quaternion.copy(keepQ);
    pivot.name = 'pivot';
    scene.add(pivot);
    badge = pivot;
    camDist = Math.max(camDist, 0);
    fit(outer);
    render();
  }
  let fitR = 20;
  function fit(outer) {
    fitR = outer;
    camera.near = 1;
    camera.far = outer * 40;
    camera.position.set(0, 0, ((outer * 2.15) / Math.tan((camera.fov * Math.PI) / 360)) * camDistK);
    camera.updateProjectionMatrix();
  }
  let camDistK = 1;
  function resize() {
    if (!renderer || S.tab !== 'preview') return;
    const w = cv.clientWidth || 400;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, w, false);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    render();
  }
  function render() {
    if (renderer) renderer.render(scene, camera);
  }
  async function open() {
    if (!T) {
      msg.textContent = 'Loading 3D…';
      try {
        T = await loadThree();
      } catch (e) {
        msg.textContent = 'The 3D library could not load. Check your connection and reload.';
        return;
      }
      renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      renderer.outputEncoding = T.sRGBEncoding;
      scene = new T.Scene();
      camera = new T.PerspectiveCamera(28, 1, 1, 2000);
      scene.add(new T.AmbientLight(0xffffff, 0.55));
      const key = new T.DirectionalLight(0xffffff, 0.75);
      key.position.set(-30, 45, 80);
      scene.add(key);
      const rim = new T.DirectionalLight(0xffffff, 0.45);
      rim.position.set(40, -30, -60);
      scene.add(rim);
      home = new T.Quaternion().setFromEuler(new T.Euler(-0.38, 0.42, 0));
      new ResizeObserver(resize).observe(cv);
      bindControls();
      msg.textContent = 'Drag to turn · scroll or pinch to zoom · double-click to reset';
    }
    resize();
    build();
  }
  function refresh() {
    if (T && S.tab === 'preview') build();
  }
  function bindControls() {
    const ptr = new Map();
    let last = null;
    const turn = (dx, dy) => {
      const piv = scene.getObjectByName('pivot');
      if (!piv) return;
      const len = Math.hypot(dx, dy);
      if (!len) return;
      const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(dy / len, dx / len, 0), len * 0.009);
      piv.quaternion.premultiply(q).normalize();
      render();
    }; // arcball-style, no gimbal lock
    const zoom = f => {
      camDistK = Math.min(4, Math.max(0.45, camDistK * f));
      fit(fitR);
      render();
    };
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      cv.classList.add('drag');
    });
    cv.addEventListener('pointermove', e => {
      if (!ptr.has(e.pointerId)) return;
      const prev = ptr.get(e.pointerId),
        before = [...ptr.values()];
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptr.size === 1) turn(e.clientX - prev.x, e.clientY - prev.y);
      else if (ptr.size === 2) {
        const now = [...ptr.values()],
          dist = a => Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        zoom(dist(before) / (dist(now) || 1));
      }
    });
    const up = e => {
      ptr.delete(e.pointerId);
      if (!ptr.size) cv.classList.remove('drag');
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener(
      'wheel',
      e => {
        e.preventDefault();
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 33;
        zoom(Math.exp(dy * 0.0012));
      },
      { passive: false }
    );
    const reset = () => {
      const piv = scene.getObjectByName('pivot');
      if (piv) piv.quaternion.copy(home);
      camDistK = 1;
      fit(fitR);
      render();
    };
    cv.addEventListener('dblclick', reset);
    $('#pvReset').onclick = reset;
  }
  return { open, refresh };
})();
