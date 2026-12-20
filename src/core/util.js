import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export function rng(seed = 7) {
  let s = seed >>> 0 || 7;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// 外形メッシュを z 一定の平面で切った輪郭（最大のループ）を [x, y] の配列で返す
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
    if (ki > kj) [ki, kj] = [kj, ki];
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

// 正中の外形。頂点がない区間を隣接サンプル間で補間し、骨が体外に飛び出すのを防ぐ。
export function dorsalProfile(geometry, halfWidth = 0.035) {
  const pos = geometry.attributes.position;
  const bins = Array(100);
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getX(i)) > halfWidth) continue;
    const y = pos.getY(i);
    const b = Math.floor((pos.getZ(i) + 1) * 50);
    bins[b] = Math.max(bins[b] ?? y, y);
  }
  return profile(bins.flatMap((y, i) => [[(i + 0.5) / 50 - 1, y]]));
}

// 位置が同じ頂点（UV の継ぎ目）の法線をそろえて、継ぎ目の段差を消す
export function smoothSeams(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const map = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    const s = map.get(k) || [0, 0, 0];
    s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i);
    map.set(k, s);
  }
  for (let i = 0; i < p.count; i++) {
    const s = map.get(key(i));
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l);
  }
  n.needsUpdate = true;
  return geo;
}

// 単位球を関数で変形した形（内臓の基本形）
export function deformSphere(fn, ws = 64, hs = 48) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const q = fn(v.clone());
    p.setXYZ(i, q.x, q.y, q.z);
  }
  g.computeVertexNormals();
  return smoothSeams(g);
}

// 曲線に沿って、半径の変わる楕円断面のチューブを作る
export function sweep(points, radius, { aspect = 1, radial = 24, segments = 120, wobble = 0, closed = false, up = V(0, 1, 0) } = {}) {
  const curve = points.isCurve ? points : new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  const verts = [], uvs = [], index = [];
  let prevSide = null;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const T = curve.getTangentAt(t);
    let side;
    if (prevSide) {
      // 前の向きを今の接線に直交させて引き継ぐ（ねじれ防止）
      side = prevSide.clone().addScaledVector(T, -T.dot(prevSide));
      if (side.lengthSq() < 1e-8) side = prevSide.clone();
    } else {
      side = new THREE.Vector3().crossVectors(up, T);
      if (side.lengthSq() < 1e-6) side = V(1, 0, 0);
    }
    side.normalize();
    prevSide = side;
    const vup = new THREE.Vector3().crossVectors(T, side).normalize();
    const r = radius(t);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const w = 1 + wobble * Math.sin(a * 3 + t * 17) * Math.sin(t * 9);
      const v = p.clone().addScaledVector(side, Math.cos(a) * r * aspect * w).addScaledVector(vup, Math.sin(a) * r * w);
      verts.push(v.x, v.y, v.z);
      uvs.push(t, j / radial);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  if (!closed) {
    const end = segments * (radial + 1);
    for (let j = 1; j < radial - 1; j++) index.push(0, j + 1, j, end, end + j, end + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return smoothSeams(g);
}

// 区間ごとの値を滑らかにつなぐ（[[t, v], ...]）
export function profile(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const u = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
        return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * u * u * (3 - 2 * u);
      }
    }
    return keys[keys.length - 1][1];
  };
}

// ---------- 手続き的テクスチャ（ネット不要で内臓の質感を出す） ----------
function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  return t;
}

export const tex = {
  // 筋肉：繊維の流れと細かな脂
  muscle(base, streak, fat, seed = 7, repeat = [3, 1]) {
    return canvasTex(512, 256, (g, W, H) => {
      const r = rng(seed);
      g.fillStyle = base; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 520; i++) {
        const y = r() * H, x0 = r() * W;
        g.strokeStyle = streak; g.globalAlpha = 0.12 + r() * 0.2; g.lineWidth = 0.6 + r() * 1.6;
        g.beginPath(); g.moveTo(x0, y);
        g.bezierCurveTo(x0 + 60, y + (r() - 0.5) * 6, x0 + 120, y + (r() - 0.5) * 6, x0 + 200, y + (r() - 0.5) * 8);
        g.stroke();
      }
      if (fat) {
        g.fillStyle = fat;
        for (let i = 0; i < 160; i++) {
          g.globalAlpha = 0.35 + r() * 0.35;
          g.beginPath(); g.ellipse(r() * W, r() * H, 2 + r() * 10, 0.8 + r() * 2.2, 0, 0, Math.PI * 2); g.fill();
        }
      }
    }, repeat);
  },
  // 細かなまだら（肝臓の小葉など）
  mottled(base, dark, light, seed = 3, size = 3, repeat = [2, 2]) {
    return canvasTex(512, 512, (g, W, H) => {
      const r = rng(seed);
      g.fillStyle = base; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 3400; i++) {
        g.globalAlpha = 0.1 + r() * 0.18;
        g.fillStyle = r() < 0.6 ? dark : light;
        const s = size * (0.5 + r());
        g.beginPath(); g.arc(r() * W, r() * H, s, 0, Math.PI * 2); g.fill();
      }
    }, repeat);
  },
  // ハチノス：六角形のひだ
  honeycomb(base, ridge, repeat = [6, 3]) {
    return canvasTex(256, 256, (g, W, H) => {
      g.fillStyle = base; g.fillRect(0, 0, W, H);
      const s = 18, h = s * Math.sqrt(3);
      g.strokeStyle = ridge; g.lineWidth = 4.5; g.lineJoin = 'round';
      for (let row = -1; row < H / h + 2; row++) {
        for (let col = -1; col < W / (s * 1.5) + 2; col++) {
          const cx = col * s * 1.5, cy = row * h + (col % 2 ? h / 2 : 0);
          g.beginPath();
          for (let k = 0; k <= 6; k++) {
            const a = (Math.PI / 3) * k;
            const x = cx + Math.cos(a) * s * 0.92, y = cy + Math.sin(a) * s * 0.92;
            if (k) g.lineTo(x, y); else g.moveTo(x, y);
          }
          g.stroke();
          g.globalAlpha = 0.25; g.fillStyle = '#000'; g.beginPath(); g.arc(cx, cy, s * 0.35, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
        }
      }
    }, repeat);
  },
  // しま模様（センマイのひだ・シマチョウのしま）
  stripes(base, line, count = 26, width = 0.35, seed = 5, repeat = [1, 1], vertical = false) {
    return canvasTex(512, 512, (g, W, H) => {
      const r = rng(seed);
      g.fillStyle = base; g.fillRect(0, 0, W, H);
      for (let i = 0; i < count; i++) {
        const p = ((i + 0.5) / count) * (vertical ? W : H);
        g.globalAlpha = 0.55 + r() * 0.3;
        g.fillStyle = line;
        const w = ((vertical ? W : H) / count) * width * (0.7 + r() * 0.6);
        if (vertical) {
          g.fillRect(p - w / 2 + (r() - 0.5) * 3, 0, w, H);
        } else {
          g.beginPath();
          g.moveTo(0, p);
          for (let x = 0; x <= W; x += 16) g.lineTo(x, p + Math.sin(x * 0.03 + i) * 3);
          g.lineTo(W, p + w); g.lineTo(0, p + w); g.closePath(); g.fill();
        }
      }
    }, repeat);
  },
  // 粒々（ミノの乳頭・舌の表面）
  papillae(base, dot, n = 2600, size = 2.2, seed = 9, repeat = [3, 2]) {
    return canvasTex(512, 512, (g, W, H) => {
      const r = rng(seed);
      g.fillStyle = base; g.fillRect(0, 0, W, H);
      for (let i = 0; i < n; i++) {
        g.globalAlpha = 0.3 + r() * 0.4; g.fillStyle = dot;
        g.beginPath(); g.arc(r() * W, r() * H, size * (0.6 + r() * 0.8), 0, Math.PI * 2); g.fill();
      }
    }, repeat);
  },
  // 上端（v=1 側）に脂の帯と、縦の溝（心臓の冠状溝・室間溝）
  banded(base, streak, band, bandFrom = 0.78, seed = 4) {
    return canvasTex(512, 512, (g, W, H) => {
      const r = rng(seed);
      g.fillStyle = base; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 400; i++) {
        g.strokeStyle = streak; g.globalAlpha = 0.1 + r() * 0.18; g.lineWidth = 1 + r() * 2;
        const x = r() * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 60, H); g.stroke();
      }
      const y0 = (1 - bandFrom) * H;
      const gr = g.createLinearGradient(0, 0, 0, y0 * 1.25);
      gr.addColorStop(0, band); gr.addColorStop(0.8, band); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.95; g.fillStyle = gr; g.fillRect(0, 0, W, y0 * 1.25);
      g.fillStyle = band; g.globalAlpha = 0.75;
      for (const fx of [0.25, 0.75]) {
        g.beginPath(); g.moveTo(fx * W - 6, y0); g.bezierCurveTo(fx * W + 10, H * 0.5, fx * W - 12, H * 0.75, fx * W + 2, H); g.lineTo(fx * W + 8, H);
        g.bezierCurveTo(fx * W - 4, H * 0.75, fx * W + 16, H * 0.5, fx * W + 6, y0); g.fill();
      }
    });
  },
  // 中央に白っぽい腱（砂肝・横隔膜の腱中心）
  centerPatch(base, streak, patch, radius = 0.28, repeat = [1, 1]) {
    return canvasTex(512, 512, (g, W, H) => {
      const r = rng(12);
      g.fillStyle = base; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 380; i++) {
        g.strokeStyle = streak; g.globalAlpha = 0.12 + r() * 0.18; g.lineWidth = 1 + r() * 2;
        const y = r() * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + (r() - 0.5) * 30); g.stroke();
      }
      const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * radius);
      gr.addColorStop(0, patch); gr.addColorStop(0.75, patch); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.9; g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }, repeat);
  },
};

// 内臓用の、少し濡れたつやのある材質
export function tissue(map, { color = 0xffffff, roughness = 0.42, clearcoat = 0.55, side = THREE.FrontSide } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color, map, roughness, metalness: 0, clearcoat, clearcoatRoughness: 0.35, side,
    emissive: new THREE.Color('#ff3030'), emissiveIntensity: 0,
  });
}
