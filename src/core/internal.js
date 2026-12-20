import * as THREE from 'three';

// 体の中に置く立体（ヒレ・ささみ・内臓など）をまとめて管理する。
// part(id, mesh): 選べる部位。context(obj): 位置関係を示すだけの立体（骨・肺など）。
export function createInternal() {
  const group = new THREE.Group();
  group.name = 'internal';
  const parts = new Map();
  const contexts = [];
  const hooks = [];

  function part(id, mesh) {
    mesh.userData.partId = id;
    mesh.renderOrder = 1;
    const mat = mesh.material;
    mat.transparent = true;
    mat.userData.baseOpacity = mat.opacity;
    if (!parts.has(id)) parts.set(id, { meshes: [], center: null });
    parts.get(id).meshes.push(mesh);
    group.add(mesh);
    return mesh;
  }
  function context(obj, { dim = 0.35 } = {}) {
    obj.traverse((o) => {
      if (!o.isMesh) return;
      o.renderOrder = 1;
      o.material.transparent = true;
      o.material.userData.baseOpacity ??= o.material.opacity;
      o.material.userData.dim = dim;
    });
    contexts.push(obj);
    group.add(obj);
    return obj;
  }
  function finalize() {
    for (const p of parts.values()) {
      const box = new THREE.Box3();
      for (const m of p.meshes) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix)); }
      p.center = box.getCenter(new THREE.Vector3());
      p.box = box;
    }
  }
  const pickables = () => [...parts.values()].flatMap((p) => p.meshes);

  let cur = { selected: 0, hovered: 0, color: null, dimOthers: false };
  function setState(s) {
    cur = { ...cur, ...s };
    for (const [id, p] of parts) {
      const dim = cur.dimOthers && id !== cur.selected;
      for (const m of p.meshes) {
        const mt = m.material;
        mt.opacity = dim ? 0.2 : mt.userData.baseOpacity;
        mt.depthWrite = !dim && mt.userData.baseOpacity >= 1;
      }
    }
    for (const c of contexts) {
      c.traverse((o) => {
        if (!o.isMesh) return;
        const mt = o.material;
        mt.opacity = mt.userData.baseOpacity * (cur.dimOthers ? mt.userData.dim : 1);
        mt.depthWrite = mt.opacity >= 1;
      });
    }
    hooks.forEach((h) => h(cur));
  }
  function tick(t) {
    for (const [id, p] of parts) {
      const on = id === cur.selected;
      const hov = id === cur.hovered;
      for (const m of p.meshes) {
        const mt = m.material;
        if (!mt.emissive) continue;
        if (on && cur.color) mt.emissive.set(cur.color);
        else if (hov && cur.hoverColor) mt.emissive.set(cur.hoverColor);
        mt.emissiveIntensity = on ? 0.3 + 0.18 * Math.sin(t * 3.2) : hov ? 0.28 : 0;
      }
    }
  }
  return {
    group, parts, part, context, finalize, pickables, setState, tick,
    onState(fn) { hooks.push(fn); },
    section: null,
  };
}
