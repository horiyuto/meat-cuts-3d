import * as THREE from 'three';
import { sliceContour, dorsalProfile } from './util.js';

const BONE = new THREE.Color('#eee3cc');

// 哺乳類（牛・豚）の背骨とあばら骨を、外形から割り出した位置に簡略化して作る
// cfg: { spine: [[z, y], ...] 頭→尾, segments: [{kind, z0, z1, n}], ribDrop(i) }
export function buildMammalSkeleton(geometry, cfg) {
  const topY = dorsalProfile(geometry);
  const boneMat = new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.62 });
  const ribMat = new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.65, transparent: true, opacity: 0.6 });
  const spineCurve = new THREE.CatmullRomCurve3(cfg.spine.map(([z, y]) => new THREE.Vector3(0, y, z)));
  const samples = [];
  for (let i = 0; i <= 400; i++) samples.push(spineCurve.getPoint(i / 400));
  const spinePoint = (z) => {
    let best = 0, bd = Infinity;
    samples.forEach((p, i) => { const d = Math.abs(p.z - z); if (d < bd) { bd = d; best = i / 400; } });
    return { p: spineCurve.getPoint(best), t: spineCurve.getTangent(best) };
  };
  const group = new THREE.Group();
  const segs = [];
  for (const s of cfg.segments) {
    for (let i = 0; i < s.n; i++) segs.push({ z: s.z0 + ((s.z1 - s.z0) * (i + 0.5)) / s.n, len: Math.abs(s.z1 - s.z0) / s.n, kind: s.kind, i });
  }
  const R = cfg.vertebraRadius || 0.03;
  const thoracic = [];
  for (const s of segs) {
    const { p, t } = spinePoint(s.z);
    const rBody = s.kind === 'caudal' ? R * 0.47 : s.kind === 'cervical' ? R * 0.87 : R;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rBody, rBody * 1.05, s.len * (s.kind === 'sacrum' ? 0.95 : 0.78), 18), boneMat);
    body.position.copy(p);
    body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), t);
    group.add(body);
    if (s.kind === 'caudal') continue;
    const top = topY(s.z) - (s.kind === 'cervical' ? (cfg.neckGap || 0.1) : (cfg.backGap || 0.035));
    const h = Math.max(0.03, top - p.y);
    const sp = new THREE.Mesh(
      s.kind === 'sacrum' ? new THREE.BoxGeometry(R * 0.4, h, s.len * 0.8) : new THREE.CylinderGeometry(R * 0.15, R * 0.27, h, 8),
      boneMat,
    );
    if (s.kind !== 'sacrum') sp.scale.z = 1.8;
    sp.position.set(0, p.y + h / 2, s.z);
    sp.rotation.x = s.kind === 'thoracic' ? -0.18 : s.kind === 'lumbar' ? 0.12 : 0;
    group.add(sp);
    if (s.kind === 'lumbar') {
      const tp = new THREE.Mesh(new THREE.BoxGeometry(R * (6.3 + s.i * 0.27), R * 0.3, s.len * 0.32), boneMat);
      tp.position.set(0, p.y + R * 0.27, s.z);
      group.add(tp);
    }
    if (s.kind === 'thoracic') thoracic.push({ z: s.z, y: p.y, i: s.i });
  }
  for (const { z, y: vy, i } of thoracic) {
    const loop = sliceContour(geometry, z);
    if (loop.length < 10) continue;
    let minY = Infinity;
    for (const p of loop) if (Math.abs(p[0]) < 0.05) minY = Math.min(minY, p[1]);
    if (!Number.isFinite(minY)) continue;
    const endY = Math.max(cfg.ribFloor ?? -9, minY + 0.05 + (cfg.ribDrop ? cfg.ribDrop(i, thoracic.length) : 0));
    const cy = (vy + minY) / 2;
    for (const side of [1, -1]) {
      const half = loop.filter((p) => p[0] * side > 0.01 && p[1] < vy + 0.02 && p[1] > endY).sort((a, b) => b[1] - a[1]);
      if (half.length < 4) continue;
      const pts = [new THREE.Vector3(side * R, vy + 0.01, z)];
      const step = Math.max(1, Math.floor(half.length / 9));
      for (let k = 0; k < half.length; k += step) {
        const [x, y] = half[k];
        const dx = x, dy = y - cy, d = Math.hypot(dx, dy);
        const inset = Math.min(0.055, d * 0.3);
        pts.push(new THREE.Vector3(x - (dx / d) * inset, y - (dy / d) * inset, z + (y - vy) * 0.32));
      }
      if (pts.length < 4) continue;
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, R * 0.22, 8, false), ribMat));
    }
  }
  group.traverse((o) => { o.renderOrder = 1; });
  return { group, spinePoint, topY, materials: [boneMat, ribMat] };
}
