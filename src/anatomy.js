import * as THREE from 'three';

// 解剖の「目安」表示：背骨・あばら骨・ヒレ（大腰筋）・サーロイン（ロース芯）を、
// 牛の外形（メッシュの断面）から割り出した位置に、図鑑用に簡略化して配置する。

const BONE = new THREE.Color('#eee3cc');

export function sliceContour(geometry, zc) {
  const pos = geometry.attributes.position;
  const idx = geometry.index;
  const n = idx ? idx.count : pos.count;
  const get = (i) => (idx ? idx.getX(i) : i);
  const kq = (v) => Math.round(v * 1e5);
  const vkey = (i) => `${kq(pos.getX(i))},${kq(pos.getY(i))},${kq(pos.getZ(i))}`;
  const pts = new Map();
  const adj = new Map();
  const add = (a, b) => {
    if (a === b) return;
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push(b);
    adj.get(b).push(a);
  };
  const cross = (i, j) => {
    const zi = pos.getZ(i) - zc, zj = pos.getZ(j) - zc;
    if ((zi > 0) === (zj > 0)) return null;
    let ki = vkey(i), kj = vkey(j);
    if (ki > kj) { [ki, kj] = [kj, ki]; }
    const key = ki + '|' + kj;
    if (!pts.has(key)) {
      const t = zi / (zi - zj);
      pts.set(key, [pos.getX(i) + (pos.getX(j) - pos.getX(i)) * t, pos.getY(i) + (pos.getY(j) - pos.getY(i)) * t]);
    }
    return key;
  };
  for (let t = 0; t < n; t += 3) {
    const a = get(t), b = get(t + 1), c = get(t + 2);
    const ks = [cross(a, b), cross(b, c), cross(c, a)].filter(Boolean);
    if (ks.length === 2) add(ks[0], ks[1]);
  }
  const seen = new Set();
  let best = null, bestArea = 0;
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let prev = null, cur = start;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      loop.push(pts.get(cur));
      const nb = adj.get(cur).find((k) => k !== prev && !seen.has(k));
      prev = cur;
      cur = nb;
    }
    if (loop.length < 8) continue;
    let area = 0;
    for (let i = 0; i < loop.length; i++) {
      const p = loop[i], q = loop[(i + 1) % loop.length];
      area += p[0] * q[1] - q[0] * p[1];
    }
    if (Math.abs(area) > bestArea) { bestArea = Math.abs(area); best = area < 0 ? loop.reverse() : loop; }
  }
  return best || [];
}

function dorsalProfile(geometry) {
  const pos = geometry.attributes.position;
  const bins = new Float32Array(100).fill(-1);
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getX(i)) > 0.035) continue;
    const b = Math.floor((pos.getZ(i) + 1) * 50);
    if (b >= 0 && b < 100) bins[b] = Math.max(bins[b], pos.getY(i));
  }
  return (z) => {
    const f = (z + 1) * 50 - 0.5;
    const i = Math.max(0, Math.min(98, Math.floor(f)));
    const a = bins[i] < 0 ? bins[i + 1] : bins[i];
    const b = bins[i + 1] < 0 ? a : bins[i + 1];
    return a + (b - a) * Math.min(1, Math.max(0, f - i));
  };
}

// 断面が楕円の「チューブ」を、半径関数つきで掃引する
function sweep(points, radius, { aspect = 1.25, radial = 28, segments = 90, wobble = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const frames = curve.computeFrenetFrames(segments, false);
  const verts = [], norms = [], uvs = [], index = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const T = frames.tangents[i];
    const side = new THREE.Vector3().crossVectors(up, T).normalize();
    const vup = new THREE.Vector3().crossVectors(T, side).normalize();
    const r = radius(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const w = 1 + wobble * Math.sin(a * 3 + t * 17) * Math.sin(t * 9);
      const cx = Math.cos(a) * r * aspect * w, cy = Math.sin(a) * r * w;
      const v = p.clone().addScaledVector(side, cx).addScaledVector(vup, cy);
      verts.push(v.x, v.y, v.z);
      const nrm = side.clone().multiplyScalar(Math.cos(a) / aspect).addScaledVector(vup, Math.sin(a)).normalize();
      norms.push(nrm.x, nrm.y, nrm.z);
      uvs.push(t, j / radial);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function fiberTexture(base, streak, fat) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 256);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 520; i++) {
    const y = rnd() * 256;
    g.strokeStyle = streak;
    g.globalAlpha = 0.12 + rnd() * 0.2;
    g.lineWidth = 0.6 + rnd() * 1.6;
    g.beginPath();
    const x0 = rnd() * 512;
    g.moveTo(x0, y);
    g.bezierCurveTo(x0 + 60, y + (rnd() - 0.5) * 6, x0 + 120, y + (rnd() - 0.5) * 6, x0 + 200, y + (rnd() - 0.5) * 8);
    g.stroke();
  }
  if (fat) {
    for (let i = 0; i < 160; i++) {
      g.globalAlpha = 0.35 + rnd() * 0.35;
      g.fillStyle = fat;
      g.beginPath();
      g.ellipse(rnd() * 512, rnd() * 256, 2 + rnd() * 10, 0.8 + rnd() * 2.2, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function buildAnatomy(cowGeometry) {
  const group = new THREE.Group();
  group.name = 'anatomy';
  const topY = dorsalProfile(cowGeometry);

  const boneMat = new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.62, metalness: 0 });
  const ribMat = new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.65, transparent: true, opacity: 0.6, depthWrite: true });

  // --- 背骨（目安） ---
  const spineCurve = new THREE.CatmullRomCurve3([
    [0.6, 0.37], [0.5, 0.31], [0.4, 0.285], [0.25, 0.275], [0.1, 0.272], [-0.12, 0.27], [-0.35, 0.265],
    [-0.55, 0.285], [-0.7, 0.305], [-0.8, 0.3], [-0.88, 0.27],
  ].map(([z, y]) => new THREE.Vector3(0, y, z)));
  const spinePoint = (z) => {
    // spineCurve 上で z に最も近い点
    let best = 0, bd = Infinity;
    for (let i = 0; i <= 400; i++) {
      const p = spineCurve.getPoint(i / 400);
      const d = Math.abs(p.z - z);
      if (d < bd) { bd = d; best = i / 400; }
    }
    return { p: spineCurve.getPoint(best), t: spineCurve.getTangent(best) };
  };
  const skeleton = new THREE.Group();
  const segs = [];
  const addRange = (z0, z1, count, kind) => {
    for (let i = 0; i < count; i++) segs.push({ z: z0 + ((z1 - z0) * (i + 0.5)) / count, len: Math.abs(z1 - z0) / count, kind, i, count });
  };
  addRange(0.6, 0.43, 7, 'cervical');
  addRange(0.43, -0.13, 13, 'thoracic');
  addRange(-0.13, -0.56, 6, 'lumbar');
  addRange(-0.56, -0.77, 1, 'sacrum');
  addRange(-0.77, -0.9, 4, 'caudal');
  const lumbarZ = [];
  const thoracicZ = [];
  for (const s of segs) {
    const { p, t } = spinePoint(s.z);
    const rBody = s.kind === 'caudal' ? 0.014 : s.kind === 'cervical' ? 0.026 : 0.03;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rBody, rBody * 1.05, s.len * (s.kind === 'sacrum' ? 0.95 : 0.78), 18), boneMat);
    body.position.copy(p);
    body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), t);
    skeleton.add(body);
    if (s.kind === 'caudal') continue;
    const top = topY(s.z) - (s.kind === 'cervical' ? 0.1 : 0.035);
    const h = Math.max(0.03, top - p.y);
    const sp = new THREE.Mesh(s.kind === 'sacrum' ? new THREE.BoxGeometry(0.012, h, s.len * 0.8) : new THREE.CylinderGeometry(0.0045, 0.008, h, 8), boneMat);
    if (s.kind !== 'sacrum') sp.scale.z = 1.8;
    sp.position.set(0, p.y + h / 2, s.z - (s.kind === 'thoracic' ? s.len * 0.15 : 0));
    sp.rotation.x = s.kind === 'thoracic' ? -0.18 : s.kind === 'lumbar' ? 0.12 : 0;
    skeleton.add(sp);
    if (s.kind === 'lumbar') {
      lumbarZ.push(s.z);
      const tp = new THREE.Mesh(new THREE.BoxGeometry(0.19 + s.i * 0.008, 0.009, s.len * 0.32), boneMat);
      tp.position.set(0, p.y + 0.008, s.z);
      skeleton.add(tp);
    }
    if (s.kind === 'thoracic') thoracicZ.push({ z: s.z, y: p.y, i: s.i });
  }
  // --- あばら骨：外形の断面を内側へ寄せた曲線 ---
  for (const { z, y: vy, i } of thoracicZ) {
    const loop = sliceContour(cowGeometry, z);
    if (loop.length < 10) continue;
    let minY = Infinity;
    for (const p of loop) minY = Math.min(minY, p[1]);
    const endY = Math.max(-0.15, i < 8 ? minY + 0.05 : minY + 0.05 + (i - 7) * 0.045);
    const cy = (vy + minY) / 2;
    for (const side of [1, -1]) {
      const half = loop.filter((p) => p[0] * side > 0.01 && p[1] < vy + 0.02 && p[1] > endY).sort((a, b) => b[1] - a[1]);
      if (half.length < 4) continue;
      const pts = [new THREE.Vector3(side * 0.03, vy + 0.01, z)];
      const step = Math.max(1, Math.floor(half.length / 9));
      for (let k = 0; k < half.length; k += step) {
        const [x, y] = half[k];
        const dx = x, dy = y - cy, d = Math.hypot(dx, dy);
        const inset = Math.min(0.055, d * 0.3);
        pts.push(new THREE.Vector3(x - (dx / d) * inset, y - (dy / d) * inset, z + (y - vy) * 0.32));
      }
      if (pts.length < 4) continue;
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.0065, 8, false), ribMat);
      skeleton.add(rib);
    }
  }
  skeleton.traverse((o) => { o.renderOrder = 1; });
  group.add(skeleton);

  // --- ヒレ（大腰筋）左右 ---
  const hireTex = fiberTexture('#a3222a', '#5e0d14', '#e8c7b4');
  hireTex.repeat.set(3, 1);
  const hireMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: hireTex, roughness: 0.42, metalness: 0.0, emissive: new THREE.Color('#c1121f'), emissiveIntensity: 0,
  });
  const hireRadius = (t) => {
    const k = [[0, 0.009], [0.12, 0.018], [0.35, 0.03], [0.6, 0.038], [0.8, 0.04], [0.93, 0.03], [1, 0.016]];
    for (let i = 1; i < k.length; i++) {
      if (t <= k[i][0]) {
        const u = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]);
        const s = u * u * (3 - 2 * u);
        return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * s;
      }
    }
    return 0.016;
  };
  const tenderloins = [];
  for (const side of [1, -1]) {
    const pts = [[0.032, 0.222, -0.08], [0.04, 0.214, -0.2], [0.048, 0.205, -0.32], [0.056, 0.196, -0.44], [0.066, 0.182, -0.55], [0.08, 0.145, -0.63], [0.093, 0.1, -0.68]]
      .map(([x, y, z]) => new THREE.Vector3(x * side, y, z));
    const m = new THREE.Mesh(sweep(pts, hireRadius, { aspect: 1.22, wobble: 0.04 }), hireMat);
    m.renderOrder = 1;
    m.name = 'tenderloin';
    tenderloins.push(m);
    group.add(m);
  }

  // --- サーロイン（ロース芯）の透かし表示 ---
  const sirMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e06666'), transparent: true, opacity: 0.3, roughness: 0.6, depthWrite: false,
  });
  const sirloins = [];
  for (const side of [1, -1]) {
    const pts = [[0.07, 0.335, -0.17], [0.075, 0.33, -0.3], [0.078, 0.33, -0.42], [0.075, 0.338, -0.52]]
      .map(([x, y, z]) => new THREE.Vector3(x * side, y, z));
    const m = new THREE.Mesh(sweep(pts, (t) => 0.043 * (0.35 + 0.65 * Math.sin(Math.PI * t) ** 0.5), { aspect: 1.45 }), sirMat);
    m.renderOrder = 3;
    sirloins.push(m);
    group.add(m);
  }

  // --- 断面のふた ---
  const capCanvas = document.createElement('canvas');
  capCanvas.width = capCanvas.height = 1024;
  const capTex = new THREE.CanvasTexture(capCanvas);
  capTex.colorSpace = THREE.SRGBColorSpace;
  capTex.anisotropy = 4;
  const cap = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.55, side: THREE.DoubleSide }));
  cap.renderOrder = 1;
  cap.visible = false;
  group.add(cap);
  let capInfo = null;

  function updateCap(loop, zc, selected) {
    if (loop.length < 10) { cap.visible = false; return; }
    const shape = new THREE.Shape(loop.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ShapeGeometry(shape, 1);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of loop) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const S = Math.max(x1 - x0, y1 - y0) * 1.04;
    const ox = (x0 + x1) / 2 - S / 2, oy = (y0 + y1) / 2 - S / 2;
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - ox) / S, (p.getY(i) - oy) / S);
    g.translate(0, 0, zc);
    cap.geometry.dispose();
    cap.geometry = g;

    const W = capCanvas.width;
    const cx = (x) => ((x - ox) / S) * W;
    const cy = (y) => W - ((y - oy) / S) * W;
    const ctx = capCanvas.getContext('2d');
    ctx.clearRect(0, 0, W, W);
    const path = (pts, k = 0, c = [0, (y0 + y1) / 2]) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const dx = x - c[0], dy = y - c[1], d = Math.hypot(dx, dy) || 1;
        const X = x - (dx / d) * k, Y = y - (dy / d) * k;
        if (i) ctx.lineTo(cx(X), cy(Y)); else ctx.moveTo(cx(X), cy(Y));
      });
      ctx.closePath();
    };
    const sp = spinePoint(zc).p;
    const sc = W / S;
    // 皮・皮下脂肪
    path(loop); ctx.fillStyle = '#f0e2c6'; ctx.fill();
    // 筋肉の層
    path(loop, 0.018); ctx.fillStyle = '#b4473f'; ctx.fill();
    marble(ctx, W, 0.35);
    // 腹腔（内臓が入る空間）
    ctx.save();
    ctx.beginPath(); ctx.rect(0, cy(sp.y - 0.085), W, W); ctx.clip();
    path(loop, 0.06, [0, (y0 + sp.y) / 2]); ctx.fillStyle = '#4a3431'; ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx(0), cy(sp.y - 0.085), 0.2 * sc, 0.07 * sc, 0, 0, Math.PI); ctx.restore();
    // サーロイン（ロース芯）
    const sirY = sp.y + 0.068, sirX = 0.075;
    const hireY = sp.y - 0.064, hireX = 0.05 + Math.max(0, -0.3 - zc) * 0.05;
    const hireR = 0.034;
    const sel = (id) => selected === id;
    for (const s of [1, -1]) {
      meatEllipse(ctx, cx(s * sirX), cy(sirY), 0.064 * sc, 0.043 * sc, '#b8433c', '#f3e1cc', 0.5, sel(6) ? '#e06666' : null, sc);
      meatEllipse(ctx, cx(s * hireX), cy(hireY), hireR * 1.22 * sc, hireR * sc, '#a3222a', '#f0d6c4', 0.12, sel(11) ? '#ff3b4a' : null, sc);
    }
    // 腰椎：椎体・棘突起・横突起（Tボーンの「T」）
    ctx.fillStyle = '#efe5cf';
    ctx.strokeStyle = '#cdbb98';
    ctx.lineWidth = 0.003 * sc;
    roundRect(ctx, cx(-0.006), cy(topY(zc) - 0.035), 0.012 * sc, (topY(zc) - 0.035 - sp.y) * sc, 0.004 * sc);
    roundRect(ctx, cx(-0.1), cy(sp.y + 0.013), 0.2 * sc, 0.011 * sc, 0.005 * sc);
    ctx.beginPath(); ctx.ellipse(cx(0), cy(sp.y), 0.03 * sc, 0.029 * sc, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // ともばら（腹壁）を選択中なら縁取り
    if (sel(7)) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, cy(sp.y - 0.04), W, W); ctx.clip();
      path(loop, 0.03); ctx.strokeStyle = '#3d85c6'; ctx.lineWidth = 0.022 * sc; ctx.globalAlpha = 0.85; ctx.stroke();
      ctx.restore();
    }
    capTex.needsUpdate = true;
    capInfo = { zc, sirY, sirX, hireY, hireX, hireR, spY: sp.y, cavTop: sp.y - 0.085, selected, minY: y0, maxX: x1 };
  }

  function capRegionAt(pt) {
    if (!capInfo) return 0;
    const { sirX, sirY, hireX, hireY, hireR, cavTop, spY } = capInfo;
    const ax = Math.abs(pt.x);
    if (((ax - hireX) / (hireR * 1.22)) ** 2 + ((pt.y - hireY) / hireR) ** 2 <= 1.15) return 11;
    if (((ax - sirX) / 0.064) ** 2 + ((pt.y - sirY) / 0.043) ** 2 <= 1.1) return 6;
    if (ax < 0.035 && pt.y > spY - 0.03) return 0;
    if (pt.y > spY - 0.03) return 6;
    if (pt.y < cavTop && ax < capInfo.maxX - 0.06 && pt.y > capInfo.minY + 0.06) return 0;
    return 7;
  }

  function capLabels() {
    if (!capInfo) return [];
    const { zc, sirX, sirY, hireX, hireY, spY, cavTop, minY, selected } = capInfo;
    const z = zc + 0.003;
    return [
      { text: 'サーロイン', pos: new THREE.Vector3(-sirX - 0.0, sirY + 0.07, z), on: selected === 6 },
      { text: 'ヒレ', pos: new THREE.Vector3(-hireX - 0.085, hireY - 0.005, z), on: selected === 11 },
      { text: 'ヒレ', pos: new THREE.Vector3(hireX + 0.085, hireY - 0.005, z), on: selected === 11 },
      { text: '背骨（腰椎）', pos: new THREE.Vector3(0, spY + 0.004, z + 0.04), on: false },
      { text: 'おなかの空洞（内臓）', pos: new THREE.Vector3(0, (cavTop + minY) / 2, z), on: false },
      { text: 'ともばら', pos: new THREE.Vector3(capInfo.maxX - 0.03, minY + 0.09, z), on: selected === 7 },
    ];
  }

  let hover = false, highlight = 0;
  return {
    group,
    cap,
    pickables: tenderloins,
    updateCap,
    capRegionAt,
    capLabels,
    setVisible({ skeleton: sk, tenderloin, sirloinGhost, highlight: h }) {
      skeleton.visible = sk;
      tenderloins.forEach((m) => { m.visible = tenderloin; });
      sirloins.forEach((m) => { m.visible = sirloinGhost; });
      highlight = h;
      sirMat.opacity = h === 6 ? 0.55 : 0.28;
    },
    setClip(plane) {
      const cp = plane ? [plane] : null;
      for (const m of [boneMat, ribMat, hireMat, sirMat]) { m.clippingPlanes = cp; m.needsUpdate = true; }
    },
    setHover(v) { hover = v; },
    tick(t) {
      const on = highlight === 11;
      hireMat.emissiveIntensity = on ? 0.35 + 0.2 * Math.sin(t * 3.2) : hover ? 0.3 : 0;
    },
  };
}

function marble(ctx, W, amount) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = '#f4e4d2';
  for (let i = 0; i < 900 * amount; i++) {
    ctx.globalAlpha = 0.25 + rnd() * 0.35;
    ctx.beginPath();
    ctx.ellipse(rnd() * W, rnd() * W, 1 + rnd() * 5, 0.6 + rnd() * 2, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function meatEllipse(ctx, x, y, rx, ry, base, fat, marbling, outline, sc) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = base;
  ctx.fill();
  ctx.clip();
  let s = Math.floor(x * 13 + y * 7) || 3;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = fat;
  for (let i = 0; i < 260 * marbling; i++) {
    ctx.globalAlpha = 0.3 + rnd() * 0.5;
    ctx.beginPath();
    ctx.ellipse(x + (rnd() - 0.5) * rx * 2, y + (rnd() - 0.5) * ry * 2, 0.8 + rnd() * rx * 0.08, 0.6 + rnd() * ry * 0.05, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.lineWidth = outline ? 0.009 * sc : 0.004 * sc;
  ctx.strokeStyle = outline || 'rgba(245,230,210,0.9)';
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
}
