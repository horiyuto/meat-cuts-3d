import * as THREE from 'three';
import { sliceContour, rng } from './util.js';

// 断面のふた。輪郭（外形メッシュの断面）に、皮・脂・筋肉の層と、種ごとの部位の配置（layout）を描く。
// layout(zc, info) -> { cavity?: {top, inset}, shapes: [...], bones: [...], labels: [...], fallback(pt) }
//   shapes: { id, cx, cy, rx, ry, rot?, base, fat, marbling, mirror? }  （mirror: 左右対称に2つ）
//   bones:  { kind: 'rect'|'ellipse', ... }
export function createSection(geometry, layout) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const capTex = new THREE.CanvasTexture(canvas);
  capTex.colorSpace = THREE.SRGBColorSpace;
  capTex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: capTex, toneMapped: false, side: THREE.DoubleSide }));
  mesh.renderOrder = 1;
  mesh.visible = false;
  let current = null;

  function update(zc, selected) {
    const loop = sliceContour(geometry, zc);
    if (loop.length < 10) throw new Error('断面の輪郭を取得できませんでした');
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of loop) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const L = layout(zc, { loop, minY: y0, maxY: y1, maxX: x1 });
    const g = new THREE.ShapeGeometry(new THREE.Shape(loop.map(([x, y]) => new THREE.Vector2(x, y))), 1);
    const S = Math.max(x1 - x0, y1 - y0) * 1.04;
    const ox = (x0 + x1) / 2 - S / 2, oy = (y0 + y1) / 2 - S / 2;
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - ox) / S, (p.getY(i) - oy) / S);
    g.translate(0, 0, zc);
    mesh.geometry.dispose();
    mesh.geometry = g;

    const W = canvas.width, sc = W / S;
    const cx = (x) => ((x - ox) / S) * W;
    const cy = (y) => W - ((y - oy) / S) * W;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, W);
    const path = (k = 0, c = [0, (y0 + y1) / 2]) => {
      ctx.beginPath();
      loop.forEach(([x, y], i) => {
        const dx = x - c[0], dy = y - c[1], d = Math.hypot(dx, dy) || 1;
        const X = x - (dx / d) * k, Y = y - (dy / d) * k;
        if (i) ctx.lineTo(cx(X), cy(Y)); else ctx.moveTo(cx(X), cy(Y));
      });
      ctx.closePath();
    };
    path(); ctx.fillStyle = L.skin || '#f0e2c6'; ctx.fill();
    path(L.fatLayer ?? 0.018); ctx.fillStyle = L.muscle || '#b4473f'; ctx.fill();
    speckle(ctx, W, L.marble ?? 0.35, L.fatColor || '#f4e4d2');
    if (L.cavity) {
      const c = L.cavity;
      ctx.save();
      ctx.beginPath();
      const hw = c.halfW ?? 9;
      const top = cy(c.top), bottom = c.bottom != null ? cy(c.bottom) : W;
      ctx.roundRect(Math.max(0, cx(-hw)), top, Math.min(W, cx(hw)) - Math.max(0, cx(-hw)), bottom - top, (c.radius || 0) * sc);
      ctx.clip();
      path(c.inset ?? 0.06, [0, (c.bottom ?? y0) / 2 + c.top / 2]); ctx.fillStyle = c.color || '#4a3431'; ctx.fill();
      ctx.restore();
    }
    if (L.band && L.band.id === selected) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, cy(L.band.top), W, W); ctx.clip();
      path(0.03); ctx.strokeStyle = L.band.color; ctx.lineWidth = 0.022 * sc; ctx.globalAlpha = 0.85; ctx.stroke();
      ctx.restore();
    }
    for (const s of L.shapes || []) {
      for (const m of s.mirror ? [1, -1] : [1]) {
        meatEllipse(ctx, cx(m * s.cx), cy(s.cy), s.rx * sc, s.ry * sc, (s.rot || 0) * m, s.base, s.fat, s.marbling ?? 0.3, s.id === selected ? s.highlight || '#ff3b4a' : null, sc);
      }
    }
    ctx.fillStyle = '#efe5cf'; ctx.strokeStyle = '#cdbb98'; ctx.lineWidth = 0.003 * sc;
    for (const b of L.bones || []) {
      ctx.beginPath();
      if (b.kind === 'rect') ctx.roundRect(cx(b.x), cy(b.y + b.h), b.w * sc, b.h * sc, (b.r ?? 0.004) * sc);
      else ctx.ellipse(cx(b.x), cy(b.y), b.rx * sc, b.ry * sc, b.rot || 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    capTex.needsUpdate = true;
    current = { zc, L };
    mesh.visible = true;
  }

  function regionAt(pt) {
    if (!current) return 0;
    const { L } = current;
    for (const s of [...(L.shapes || [])].reverse()) {
      for (const m of s.mirror ? [1, -1] : [1]) {
        const dx = pt.x - m * s.cx, dy = pt.y - s.cy;
        const a = (s.rot || 0) * m;
        const u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a);
        if ((u / s.rx) ** 2 + (v / s.ry) ** 2 <= 1) return s.id;
      }
    }
    return L.fallback ? L.fallback(pt) : 0;
  }

  function labels(selected) {
    if (!current) return [];
    return (current.L.labels || []).map((l) => ({
      text: l.text, on: l.id != null && l.id === selected, pos: new THREE.Vector3(l.x, l.y, current.zc + 0.004),
    }));
  }

  return { mesh, update, regionAt, labels };
}

function speckle(ctx, W, amount, color) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const r = rng(11);
  ctx.fillStyle = color;
  for (let i = 0; i < 900 * amount; i++) {
    ctx.globalAlpha = 0.25 + r() * 0.35;
    ctx.beginPath();
    ctx.ellipse(r() * W, r() * W, 1 + r() * 5, 0.6 + r() * 2, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function meatEllipse(ctx, x, y, rx, ry, rot, base, fat, marbling, outline, sc) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = base;
  ctx.fill();
  ctx.clip();
  const r = rng(Math.floor(Math.abs(x * 13 + y * 7)) || 3);
  ctx.fillStyle = fat;
  for (let i = 0; i < 260 * marbling; i++) {
    ctx.globalAlpha = 0.3 + r() * 0.5;
    ctx.beginPath();
    ctx.ellipse(x + (r() - 0.5) * rx * 2, y + (r() - 0.5) * ry * 2, 0.8 + r() * rx * 0.08, 0.6 + r() * ry * 0.05, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.lineWidth = outline ? 0.009 * sc : 0.004 * sc;
  ctx.strokeStyle = outline || 'rgba(245,230,210,0.9)';
  ctx.stroke();
}
