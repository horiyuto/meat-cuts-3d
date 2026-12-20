import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, deformSphere, sweep, smooth, rng, smoothSeams } from './util.js';

// 図鑑用の内臓の形。実物の写真・解剖資料の形の特徴（心臓の円錐形、肝臓の葉、牛の腎臓の分葉、
// 反すう胃の袋の形、らせん結腸など）をとらえた簡略モデル。寸法はそれぞれの動物の外形に合わせて指定する。

export function place(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'XYZ')),
    typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale),
  );
  geo.applyMatrix4(m);
  return geo;
}

// 心臓：上（+y）が心基部、下が心尖。左心室側がややふくらむ
export function heartGeo(len, rad) {
  const ventricles = deformSphere((p) => {
    const t = (1 - p.y) / 2;
    const s = (1 - 0.58 * t * t) * (p.x > 0 ? 1.08 : 0.96) * (1 - 0.07 * Math.exp(-sq((Math.atan2(p.z, p.x) - 1.3) / 0.25)));
    const y = p.y >= 0 ? p.y * len * 0.24 : p.y * len * 0.7;
    return V((p.x * s + 0.24 * t * t) * rad, y, (p.z * s * 0.9 - 0.28 * t * t) * rad);
  });
  const atria = [-1, 1].map((s) => deformSphere((p) =>
    V((s * 0.39 + p.x * 0.48) * rad, len * (0.19 + 0.15 * p.y + s * 0.04 * p.x), (p.z * 0.52 - 0.12) * rad), 32, 20));
  return mergeGeometries([ventricles, ...atria]);
}
const sq = (a) => a * a;

// 肝臓のような平たい臓器：x が厚み方向。lobes で輪郭に葉の張り出し、notches で切れ込み
export function slabGeo({ w, h, t, lobes = [], notches = [], wedge = 0.4 }) {
  return deformSphere((p) => {
    const th = Math.atan2(p.y, p.z);
    let r = 1;
    for (const l of lobes) r += l.amp * Math.exp(-sq(angDiff(th, l.at) / (l.width || 0.35)));
    for (const n of notches) r -= n.depth * Math.exp(-sq(angDiff(th, n.at) / (n.width || 0.12)));
    const thick = t * (1 - wedge * (1 - p.y) / 2) * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - sq(p.y) * 0.3 - sq(p.z) * 0.3)));
    return V(p.x * thick, p.y * h * r, p.z * w * r);
  }, 72, 48);
}
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// 深く分かれた葉（豚・鶏の肝臓）：葉の形の楕円体を扇状に並べる
export function lobeFanGeo(lobes) {
  const parts = lobes.map((l) => {
    const g = deformSphere((p) => {
      const tip = (p.y + 1) / 2;
      const s = 1 - 0.35 * tip * tip;
      return V(p.x * l.thick * s * (0.7 + 0.3 * (1 - Math.abs(p.z))), p.y * l.len / 2, p.z * l.width * s);
    }, 40, 28);
    g.translate(0, l.len / 2 * 0.8, 0);
    place(g, { pos: l.offset || [0, 0, 0], rot: [l.angle, l.yaw || 0, l.roll || 0] });
    return g;
  });
  return mergeGeometries(parts);
}

// 牛の腎臓：小さな葉（腎葉）が房のように集まる
export function lobulatedKidneyGeo(size, count = 20, seed = 3) {
  const r = rng(seed);
  const parts = [];
  const n = count;
  for (let i = 0; i < n; i++) {
    const k = i + 0.5;
    const phi = Math.acos(1 - (2 * k) / n), th = Math.PI * (1 + Math.sqrt(5)) * k;
    const d = 0.62 + r() * 0.12;
    const c = V(Math.sin(phi) * Math.cos(th) * d, Math.cos(phi) * d, Math.sin(phi) * Math.sin(th) * d);
    const lr = 0.42 + r() * 0.12;
    const g = deformSphere((p) => V(p.x * lr, p.y * lr * 0.95, p.z * lr), 18, 14);
    g.translate(c.x, c.y, c.z);
    parts.push(g);
  }
  const core = deformSphere((p) => V(p.x * 0.7, p.y * 0.7, p.z * 0.7), 24, 18);
  parts.push(core);
  const g = mergeGeometries(parts);
  g.scale(size[0], size[1], size[2]);
  g.computeVertexNormals();
  return g;
}

// そら豆形の腎臓（豚）：内側（-x）中央にくぼみ（腎門）
export function beanKidneyGeo(len, w, t) {
  return deformSphere((p) => {
    const dent = p.x < 0 ? 0.55 * Math.exp(-sq(p.y / 0.35)) * smooth(0, -0.9, p.x) : 0;
    const bend = 0.18 * (1 - sq(p.y));
    return V((p.x * (1 - dent) + bend) * w, p.y * len / 2, p.z * t);
  });
}

// 舌：+z が舌先。根元は厚く、牛は舌背に隆起（舌隆起）がある
export function tongueGeo(len, w, h, { torus = false } = {}) {
  return deformSphere((p) => {
    const u = (p.z + 1) / 2; // 0=根元, 1=舌先
    const width = w * (1 - 0.45 * Math.pow(u, 2.2)) * (u > 0.85 ? 1 - (u - 0.85) * 1.2 : 1);
    let height = h * (1 - 0.6 * Math.pow(u, 1.5));
    if (torus) height *= 1 + 0.35 * Math.exp(-sq((u - 0.42) / 0.12)) * Math.max(0, p.y);
    const y = p.y > 0 ? p.y * height : p.y * height * 0.55;
    return V(p.x * width, y, p.z * len / 2);
  });
}

// 牛の第一胃（ミノ）：背嚢と腹嚢を分ける縦の溝、後ろの盲嚢のくびれ
export function rumenGeo(L, H, W) {
  return deformSphere((p) => {
    const back = smooth(0.35, 1, -p.z);
    const groove = 0.1 * Math.exp(-sq((p.y + 0.05) / 0.12)) * Math.abs(p.x);
    const notch = 0.3 * back * Math.exp(-sq((p.y + 0.05) / 0.22));
    const front = smooth(0.5, 1, p.z);
    const s = 1 - groove - notch;
    return V(p.x * W * s * (1 - 0.25 * front), p.y * H * s * (1 + 0.08 * back * Math.sign(p.y)), p.z * L * (1 - 0.06 * front));
  }, 80, 56);
}

// 平たい円盤状（砂肝・第三胃など）
export function lensGeo(r, t, { rim = 0.15 } = {}) {
  return deformSphere((p) => {
    const ring = 1 + rim * Math.exp(-sq(p.x / 0.35));
    return V(p.x * t, p.y * r * ring, p.z * r * ring * 0.92);
  });
}

// 小腸のような、輪になってうねる長い管のパス
export function garlandPath({ center, radius, loops = 14, amp = 0.04, depth = 0.03, turns = 1, axis = 'x', seed = 5 }) {
  const r = rng(seed);
  const pts = [];
  const N = loops * 8 * turns;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = t * Math.PI * 2 * turns;
    const wave = a * loops + 0.5 * Math.sin(3 * a);
    const ripple = Math.sin(wave) * amp * (1 + 0.4 * Math.cos(a * 5) + 0.1 * r());
    const rr = radius[0] * (0.78 + 0.22 * Math.cos(3 * a)) + ripple, rr2 = radius[1] + ripple;
    const off = (0.62 * Math.cos(wave) + 0.38 * Math.sin(4 * a)) * depth;
    let v;
    if (axis === 'x') v = V(center[0] + off, center[1] + Math.sin(a) * rr2, center[2] + Math.cos(a) * rr);
    else v = V(center[0] + Math.cos(a) * rr, center[1] + off, center[2] + Math.sin(a) * rr2);
    pts.push(v);
  }
  return pts;
}

// 平面上の二重らせん（牛の結腸円盤）
export function spiralDiskPath({ center, rMax, rMin = 0.01, turns = 3, axis = 'x' }) {
  const pts = [];
  const N = 220;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const rr = rMax - (rMax - rMin) * t;
    const a = t * turns * Math.PI * 2;
    pts.push(disk(center, rr, a, axis));
  }
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const rr = rMin + (rMax - rMin) * t;
    const a = (1 - t) * turns * Math.PI * 2;
    pts.push(disk(center, rr, a + Math.PI, axis));
  }
  return pts;
}
function disk(c, r, a, axis) {
  return axis === 'x' ? V(c[0], c[1] + Math.sin(a) * r, c[2] + Math.cos(a) * r) : V(c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r);
}

// 円すい状のらせん（豚のらせん結腸）：apex に向かって巻き込み、戻ってくる
export function spiralConePath({ base, apex, rBase, turns = 3.5 }) {
  const b = V(...base), a = V(...apex);
  const axis = a.clone().sub(b);
  const h = axis.length();
  axis.normalize();
  const u = new THREE.Vector3(1, 0, 0).cross(axis);
  if (u.lengthSq() < 1e-4) u.set(0, 0, 1).cross(axis);
  u.normalize();
  const w = axis.clone().cross(u).normalize();
  const pts = [];
  const N = 260;
  const at = (s, ang, rOff) => {
    const r = rBase * (1 - s * 0.85) + rOff;
    return b.clone().addScaledVector(axis, s * h).addScaledVector(u, Math.cos(ang) * r).addScaledVector(w, Math.sin(ang) * r);
  };
  for (let i = 0; i <= N; i++) { const s = i / N; pts.push(at(s, s * turns * Math.PI * 2, 0)); }
  for (let i = 0; i <= N; i++) { const s = 1 - i / N; pts.push(at(s * 0.97, s * turns * Math.PI * 2 + Math.PI, -0.022 * (1 - s * 0.5))); }
  return pts;
}

// 横隔膜：体の断面に沿ったドーム。dorsal/ventral の付着位置と前への張り出しを指定
// 返り値 { muscle: 周りの筋肉部（ハラミ）, tendon: 中央の腱 }
export function diaphragmGeos({ halfW, yTop, yBot, zTop, zBot, bulge, split = 0.55, thick = 0.012 }) {
  const make = (u0, u1) => {
    const NU = 24, NP = 72;
    const verts = [], uvs = [], idx = [];
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i <= NU; i++) {
        const u = u0 + (u1 - u0) * (i / NU);
        for (let j = 0; j <= NP; j++) {
          const phi = (j / NP) * Math.PI * 2;
          const yc = (yTop + yBot) / 2, b = (yTop - yBot) / 2;
          const x = halfW * u * Math.cos(phi);
          const y = yc + b * u * Math.sin(phi);
          const k = (y - yBot) / (yTop - yBot);
          const z = zBot + (zTop - zBot) * k + bulge * (1 - u * u) + (s ? -thick : 0);
          verts.push(x, y, z);
          uvs.push(j / NP * 4, u);
        }
      }
    }
    const row = NP + 1, layer = (NU + 1) * row;
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < NU; i++) {
        for (let j = 0; j < NP; j++) {
          const a = s * layer + i * row + j, b2 = a + row;
          if (s) idx.push(a, a + 1, b2, b2, a + 1, b2 + 1);
          else idx.push(a, b2, a + 1, b2, b2 + 1, a + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return smoothSeams(g);
  };
  return { muscle: make(split, 1), tendon: make(0, split + 0.01) };
}

// 肺（位置関係の目安として半透明で表示）
export function lungGeo(L, H, W, side) {
  return deformSphere((p) => {
    const front = smooth(0.2, 1, p.z);
    const s = 1 - 0.45 * front * smooth(-0.2, -1, p.y);
    return V((p.x * W * s) + side * (p.x * side < 0 ? 0.35 * W * p.x * side : 0), p.y * H * (1 - 0.25 * front), p.z * L);
  }, 40, 30);
}

export function tubeMesh(points, r, material, opts = {}) {
  const rf = typeof r === 'function' ? r : () => r;
  return new THREE.Mesh(sweep(points, rf, { radial: 14, segments: Math.max(60, Math.round(points.length * 1.6)), ...opts }), material);
}
