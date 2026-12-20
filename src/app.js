import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CUTS, CUT_BY_ID, regionAt, REGION_GLSL, SOURCES } from './cuts.js';
import { buildAnatomy, sliceContour } from './anatomy.js';

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const labelLayer = $('#labels');
const TENDERLOIN = 11;

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.75;

const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
const HOME = { pos: new THREE.Vector3(3.1, 0.95, 1.35), target: new THREE.Vector3(0, -0.02, 0) };
camera.position.copy(HOME.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(HOME.target);
controls.enableDamping = true;
controls.dampingFactor = 0.09;
controls.minDistance = 1.0;
controls.maxDistance = 7;
controls.maxPolarAngle = Math.PI * 0.86;
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.zoomToCursor = false;

const key = new THREE.DirectionalLight(0xfff4e6, 2.1);
key.position.set(2.2, 3.6, 1.6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -1.6; key.shadow.camera.right = 1.6;
key.shadow.camera.top = 1.6; key.shadow.camera.bottom = -1.6;
key.shadow.camera.near = 0.5; key.shadow.camera.far = 8;
key.shadow.radius = 6; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
scene.add(key);
const rim = new THREE.DirectionalLight(0xdfe8ff, 0.9);
rim.position.set(-2.5, 1.8, -2.0);
scene.add(rim);
scene.add(new THREE.HemisphereLight(0xfffaf0, 0x8a7a66, 0.45));

const GROUND_Y = -0.574;
const ground = new THREE.Mesh(new THREE.CircleGeometry(2.4, 64), new THREE.ShadowMaterial({ opacity: 0.22 }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = GROUND_Y;
ground.receiveShadow = true;
scene.add(ground);
const disc = new THREE.Mesh(
  new THREE.CircleGeometry(1.55, 96),
  new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, depthWrite: false }),
);
disc.rotation.x = -Math.PI / 2;
disc.position.y = GROUND_Y - 0.002;
scene.add(disc);

function radialTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, 'rgba(120,96,70,0.20)');
  gr.addColorStop(0.6, 'rgba(120,96,70,0.08)');
  gr.addColorStop(1, 'rgba(120,96,70,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- state ----------
const state = {
  selected: 0,
  hovered: 0,
  tint: true,
  xray: false,
  section: false,
  sectionZ: -0.34,
};

const regionColors = [];
for (let i = 0; i < 12; i++) regionColors.push(new THREE.Color(0xffffff));
for (const c of CUTS) regionColors[c.id] = new THREE.Color(c.color);

const uniforms = {
  uRegionColors: { value: regionColors },
  uSelected: { value: 0 },
  uHovered: { value: 0 },
  uTint: { value: 1 },
  uXray: { value: 0 },
  uTime: { value: 0 },
};
const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), state.sectionZ);

let cow = null;
let cowGeometry = null;
let anatomy = null;
const anchors = {}; // id -> { pos: Vector3 (+x側), neg: Vector3 (-x側) }

// ---------- load model ----------
const glbBytes = Uint8Array.from(atob(window.COW_GLB), (c) => c.charCodeAt(0));
new GLTFLoader().parse(glbBytes.buffer, '', (gltf) => {
  gltf.scene.traverse((o) => {
    if (o.isMesh && !cow) cow = o;
  });
  cowGeometry = cow.geometry;
  cow.castShadow = true;
  cow.receiveShadow = true;
  setupCowMaterial(cow.material);
  scene.add(gltf.scene);
  computeAnchors();
  anatomy = buildAnatomy(cowGeometry);
  scene.add(anatomy.group);
  anatomy.setClip(null);
  updateSectionCap();
  applyModes();
  $('#loading').remove();
  stage.classList.add('ready');
  if (location.hash.length > 1) selectFromHash();
}, (err) => {
  $('#loading').textContent = '3Dモデルを読み込めませんでした：' + err.message;
});

function setupCowMaterial(mat) {
  mat.side = THREE.FrontSide;
  mat.envMapIntensity = 0.9;
  mat.clipShadows = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vObj;
uniform vec3 uRegionColors[12];
uniform float uSelected, uHovered, uTint, uXray, uTime;
${REGION_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float rid = regionAt(vObj);
float isSel = (uSelected > 0.5 && abs(rid - uSelected) < 0.5) ? 1.0 : 0.0;
float isHov = (uHovered > 0.5 && abs(rid - uHovered) < 0.5) ? 1.0 : 0.0;
vec3 rc = uRegionColors[int(rid + 0.5)];
float base = rid > 0.5 ? uTint * 0.42 : 0.0;
if (uSelected > 0.5 && isSel < 0.5) base *= 0.45;
float amt = max(base, max(isSel * 0.72, isHov * 0.5));
vec3 lum = vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)));
diffuseColor.rgb = mix(diffuseColor.rgb, rc * (0.55 + 0.6 * lum), amt);
float edge = fwidth(rid) > 0.001 ? 1.0 : 0.0;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.11, 0.08), edge * (uTint * 0.55 + isSel * 0.4));
`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += rc * isSel * (0.10 + 0.08 * sin(uTime * 3.2));
`)
      .replace('#include <opaque_fragment>', `
float fres = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
diffuseColor.a = mix(1.0, 0.05 + 0.55 * pow(fres, 2.2), uXray);
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'cow-cuts-v1';
  mat.needsUpdate = true;
}

function computeAnchors() {
  const p = cowGeometry.attributes.position;
  const sums = {};
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const id = regionAt(x, y, z);
    if (!id || Math.abs(x) < 0.04) continue;
    const s = (sums[id] ??= { pos: [0, 0, 0, 0], neg: [0, 0, 0, 0] });
    const a = x > 0 ? s.pos : s.neg;
    a[0] += x; a[1] += y; a[2] += z; a[3]++;
  }
  for (const [id, s] of Object.entries(sums)) {
    anchors[id] = {};
    for (const side of ['pos', 'neg']) {
      const a = s[side];
      const c = new THREE.Vector3(a[0] / a[3], a[1] / a[3], a[2] / a[3]);
      let best = null, bd = Infinity;
      const nrm = cowGeometry.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if ((x > 0) !== (side === 'pos') || regionAt(x, y, z) !== +id) continue;
        if (nrm.getX(i) * (side === 'pos' ? 1 : -1) < 0.55) continue;
        const d = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2;
        if (d < bd) { bd = d; best = new THREE.Vector3(x, y, z); }
      }
      anchors[id][side] = best;
    }
  }
  anchors[TENDERLOIN] = { pos: new THREE.Vector3(0.058, 0.2, -0.38), neg: new THREE.Vector3(-0.058, 0.2, -0.38) };
}

// ---------- modes ----------
function applyModes() {
  if (!cow) return;
  const xray = state.xray || state.selected === TENDERLOIN;
  uniforms.uXray.value = xray ? 1 : 0;
  uniforms.uTint.value = state.tint ? 1 : 0;
  const m = cow.material;
  m.transparent = xray;
  m.depthWrite = !xray;
  m.clippingPlanes = state.section ? [clipPlane] : null;
  m.needsUpdate = true;
  cow.castShadow = !xray;
  cow.renderOrder = 2;
  anatomy.setVisible({
    skeleton: xray || state.section,
    tenderloin: xray || state.section,
    sirloinGhost: xray,
    highlight: state.selected,
  });
  anatomy.setClip(state.section ? clipPlane : null);
  anatomy.cap.visible = state.section;
  $('#btn-xray').setAttribute('aria-pressed', String(xray));
  $('#btn-xray').classList.toggle('forced', state.selected === TENDERLOIN && !state.xray);
  $('#btn-section').setAttribute('aria-pressed', String(state.section));
  $('#btn-tint').setAttribute('aria-pressed', String(state.tint));
  $('#section-ctl').hidden = !state.section;
  stage.classList.toggle('is-xray', xray);
}

function updateSectionCap() {
  if (!anatomy) return;
  clipPlane.constant = state.sectionZ;
  const loop = sliceContour(cowGeometry, state.sectionZ);
  anatomy.updateCap(loop, state.sectionZ, state.selected);
}

// ---------- UI: list / detail ----------
const list = $('#cut-list');
for (const c of CUTS) {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.dataset.id = c.id;
  b.style.setProperty('--c', c.color);
  b.innerHTML = `<span class="dot"></span><span class="nm">${c.name}</span>${c.internal ? '<span class="inner">内側</span>' : ''}`;
  b.addEventListener('click', () => select(c.id, { fly: true }));
  b.addEventListener('pointerenter', () => setHover(c.id));
  b.addEventListener('pointerleave', () => setHover(0));
  li.append(b);
  list.append(li);
}

function meter(n) {
  return '<span class="meter">' + [1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('') + '</span>';
}

function renderDetail() {
  const d = $('#detail');
  const c = CUT_BY_ID[state.selected];
  document.querySelectorAll('.chip').forEach((b) => {
    const on = +b.dataset.id === state.selected;
    b.setAttribute('aria-pressed', String(on));
    if (on) list.scrollTo({ left: b.offsetLeft - list.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
  });
  if (!c) {
    d.innerHTML = `<div class="empty">
      <p class="lead">牛を回して、気になる場所を<strong>タップ</strong>してみましょう。</p>
      <p>色の境目が、お店で見かける部位のおおまかな区分です。下の一覧から選ぶこともできます。</p>
      <p class="hint-hire">ヒレは体の<strong>内側</strong>にあり、外からは見えません。「ヒレ」を選ぶと透かして見られます。</p></div>`;
    return;
  }
  d.innerHTML = `
    <div class="d-head" style="--c:${c.color}">
      <span class="swatch"></span>
      <div><h2>${c.name}</h2><p class="kana">${c.kana}</p></div>
      ${c.internal ? '<span class="badge">体の内側</span>' : ''}
    </div>
    <dl>
      <dt>どこにある？</dt><dd>${c.where}</dd>
      <dt>肉質の特徴</dt><dd>${c.feature}
        <div class="meters"><span>やわらかさ ${meter(c.tender)}</span><span>脂の多さ ${meter(c.fat)}</span></div></dd>
      <dt>向く料理</dt><dd><ul class="dishes">${c.dishes.map((x) => `<li>${x}</li>`).join('')}</ul></dd>
      <dt>ひとこと</dt><dd>${c.tip}</dd>
    </dl>
    <p class="alias">${c.alias}</p>
    ${c.internal ? '<button type="button" class="ghost-btn" id="btn-hire-section">断面で位置関係を見る</button>' : ''}
  `;
  const hb = $('#btn-hire-section');
  if (hb) hb.addEventListener('click', () => { state.section = true; applyModes(); updateSectionCap(); flyTo(viewFor(TENDERLOIN, true)); });
}

function select(id, { fly = false } = {}) {
  state.selected = state.selected === id && !fly ? 0 : id;
  uniforms.uSelected.value = state.selected;
  applyModes();
  updateSectionCap();
  renderDetail();
  history.replaceState(null, '', state.selected ? '#' + CUT_BY_ID[state.selected].key : location.pathname + location.search);
  if (fly && state.selected) flyTo(viewFor(state.selected, state.section));
  if (window.matchMedia('(max-width: 820px)').matches && state.selected) {
    $('#detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function selectFromHash() {
  const c = CUTS.find((x) => '#' + x.key === location.hash);
  if (c) select(c.id, { fly: true });
}

function setHover(id) {
  state.hovered = id;
  uniforms.uHovered.value = id;
  anatomy?.setHover(id === TENDERLOIN);
}

// ---------- camera ----------
const VIEW_DIRS = {
  1: [1, 0.35, 0.75], 2: [1, 1.0, 0.35], 3: [1, 0.15, 0.45], 4: [0.75, -0.05, 1], 5: [1, 1.0, 0.0],
  6: [1, 1.0, -0.3], 7: [1, -0.25, -0.1], 8: [0.8, 0.9, -0.75], 9: [0.85, 0.15, -0.85], 10: [1, -0.05, 0.15],
  11: [1, 0.12, 0.3],
};
function viewFor(id, section) {
  const side = Math.sign(camera.position.x - controls.target.x) || 1;
  if (section) {
    return { pos: new THREE.Vector3(1.15 * side, 0.75, state.sectionZ + 1.7), target: new THREE.Vector3(0, 0.08, state.sectionZ) };
  }
  const d = VIEW_DIRS[id] || [1, 0.3, 0.4];
  const dir = new THREE.Vector3(d[0] * side, d[1], d[2]).normalize();
  const a = anchors[id]?.[side > 0 ? 'pos' : 'neg'] || new THREE.Vector3();
  const target = new THREE.Vector3(a.x * 0.2, a.y * 0.45, a.z * 0.55);
  const dist = id === TENDERLOIN ? 3.0 : 3.1;
  return { pos: target.clone().addScaledVector(dir, dist), target };
}
let flight = null;
function flyTo({ pos, target }, ms = 850) {
  flight = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, start: performance.now(), ms };
}
function stepFlight(now) {
  if (!flight) return;
  const k = Math.min(1, (now - flight.start) / flight.ms);
  const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
  // 注視点まわりの球面補間で、体を突き抜けないように回り込む
  const v0 = flight.p0.clone().sub(flight.t0), v1 = flight.p1.clone().sub(flight.t1);
  const r = THREE.MathUtils.lerp(v0.length(), v1.length(), e);
  const q = new THREE.Quaternion().setFromUnitVectors(v0.clone().normalize(), v1.clone().normalize());
  const qe = new THREE.Quaternion().slerp(q, e);
  const dir = v0.normalize().applyQuaternion(qe);
  controls.target.lerpVectors(flight.t0, flight.t1, e);
  camera.position.copy(controls.target).addScaledVector(dir, r);
  if (k >= 1) flight = null;
}
const PRESETS = {
  side: () => ({ pos: new THREE.Vector3(3.3 * (Math.sign(camera.position.x) || 1), 0.2, 0.05), target: HOME.target.clone() }),
  top: () => ({ pos: new THREE.Vector3(0.35 * (Math.sign(camera.position.x) || 1), 3.4, 0.05), target: HOME.target.clone() }),
  front: () => ({ pos: new THREE.Vector3(0.9, 0.45, 3.1), target: HOME.target.clone() }),
  back: () => ({ pos: new THREE.Vector3(0.9, 0.55, -3.1), target: HOME.target.clone() }),
  reset: () => ({ pos: HOME.pos.clone(), target: HOME.target.clone() }),
};
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => flyTo(PRESETS[b.dataset.view]())));
function zoom(f) {
  const v = camera.position.clone().sub(controls.target);
  const len = THREE.MathUtils.clamp(v.length() * f, controls.minDistance, controls.maxDistance);
  flyTo({ pos: controls.target.clone().addScaledVector(v.normalize(), len), target: controls.target.clone() }, 280);
}
$('#zoom-in').addEventListener('click', () => zoom(0.8));
$('#zoom-out').addEventListener('click', () => zoom(1.25));

$('#btn-tint').addEventListener('click', () => { state.tint = !state.tint; applyModes(); });
$('#btn-xray').addEventListener('click', () => {
  const effective = state.xray || state.selected === TENDERLOIN;
  if (effective && state.selected === TENDERLOIN) { state.xray = false; select(0); return; }
  state.xray = !state.xray;
  applyModes();
});
$('#btn-section').addEventListener('click', () => {
  state.section = !state.section;
  applyModes();
  updateSectionCap();
  if (state.section) flyTo(viewFor(state.selected || TENDERLOIN, true));
});
$('#section-z').addEventListener('input', (e) => {
  state.sectionZ = -parseFloat(e.target.value);
  updateSectionCap();
});

// ---------- picking (タップとドラッグを区別) ----------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let down = null;
const activePointers = new Set();
renderer.domElement.addEventListener('pointerdown', (e) => {
  activePointers.add(e.pointerId);
  flight = null;
  down = activePointers.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType } : null;
});
window.addEventListener('pointerup', (e) => {
  activePointers.delete(e.pointerId);
  if (!down || e.target !== renderer.domElement) { down = null; return; }
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const slop = down.type === 'touch' ? 12 : 6;
  const quick = performance.now() - down.t < 1200;
  down = null;
  if (moved > slop || !quick) return;
  const id = pick(e.clientX, e.clientY);
  if (id) select(id);
  else if (state.selected) select(0);
});
window.addEventListener('pointercancel', (e) => { activePointers.delete(e.pointerId); down = null; });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || e.buttons) { hideTip(); return; }
  const id = pick(e.clientX, e.clientY);
  if (id !== state.hovered) setHover(id);
  if (id) showTip(e.clientX, e.clientY, CUT_BY_ID[id].name + (id === state.selected ? '' : '（クリックで選択）'));
  else hideTip();
  renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
});
renderer.domElement.addEventListener('pointerleave', () => { setHover(0); hideTip(); });

function pick(cx, cy) {
  if (!cow) return 0;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const xray = state.xray || state.selected === TENDERLOIN;
  if (xray || state.section) {
    const hit = raycaster.intersectObjects(anatomy.pickables, false)[0];
    if (hit) return TENDERLOIN;
  }
  if (state.section) {
    const capHit = raycaster.intersectObject(anatomy.cap, false)[0];
    const hits = raycaster.intersectObject(cow, false);
    const bodyHit = hits.find((h) => h.point.z <= state.sectionZ + 1e-4);
    if (capHit && (!bodyHit || capHit.distance < bodyHit.distance)) return anatomy.capRegionAt(capHit.point);
    if (bodyHit) return regionAt(...cow.worldToLocal(bodyHit.point.clone()).toArray());
    return 0;
  }
  const hit = raycaster.intersectObject(cow, false)[0];
  if (!hit) return 0;
  const p = cow.worldToLocal(hit.point.clone());
  return regionAt(p.x, p.y, p.z);
}

const tip = $('#tip');
function showTip(x, y, text) {
  const r = stage.getBoundingClientRect();
  tip.textContent = text;
  tip.style.transform = `translate(${x - r.left + 14}px, ${y - r.top + 14}px)`;
  tip.hidden = false;
}
function hideTip() { tip.hidden = true; }

// ---------- 3D label ----------
const label = document.createElement('div');
label.className = 'cut-label';
label.innerHTML = '<span class="txt"></span>';
labelLayer.append(label);
const leader = $('#leader');
const capLabels = [];
function updateLabel() {
  const c = CUT_BY_ID[state.selected];
  const r = stage.getBoundingClientRect();
  if (!c || !anchors[c.id]) { label.hidden = true; leader.setAttribute('d', ''); }
  else {
    const side = camera.position.x - controls.target.x >= 0 ? 'pos' : 'neg';
    const a = anchors[c.id][side].clone();
    if (state.section && c.id === TENDERLOIN) a.z = state.sectionZ - 0.04;
    const p = a.clone().project(camera);
    const sx = (p.x * 0.5 + 0.5) * r.width, sy = (-p.y * 0.5 + 0.5) * r.height;
    const lx = sx + (sx > r.width * 0.62 ? -1 : 1) * Math.min(90, r.width * 0.14);
    const ly = Math.max(28, sy - Math.min(80, r.height * 0.14));
    label.hidden = false;
    label.style.setProperty('--c', c.color);
    label.querySelector('.txt').textContent = c.name;
    label.style.transform = `translate(${lx}px, ${ly}px) translate(-50%, -100%)`;
    leader.setAttribute('d', `M${sx},${sy} L${lx},${ly}`);
    leader.style.stroke = c.color;
    $('#leader-dot').setAttribute('cx', sx); $('#leader-dot').setAttribute('cy', sy);
    $('#leader-dot').style.fill = c.color;
  }
  $('#leader-dot').style.display = label.hidden ? 'none' : '';
  // 断面ラベル
  const items = state.section && anatomy ? anatomy.capLabels() : [];
  while (capLabels.length < items.length) {
    const el = document.createElement('div');
    el.className = 'cap-label';
    labelLayer.append(el);
    capLabels.push(el);
  }
  capLabels.forEach((el, i) => {
    const it = items[i];
    if (!it) { el.hidden = true; return; }
    const p = it.pos.clone().project(camera);
    el.hidden = p.z > 1;
    el.textContent = it.text;
    el.classList.toggle('on', !!it.on);
    el.style.transform = `translate(${(p.x * 0.5 + 0.5) * r.width}px, ${(-p.y * 0.5 + 0.5) * r.height}px) translate(-50%, -50%)`;
  });
}

// ---------- sources ----------
$('#sources').innerHTML = SOURCES.map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.title}</a></li>`).join('');

// ---------- loop ----------
function resize() {
  const r = stage.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  camera.fov = r.width / r.height < 0.9 ? 44 : 32;
  camera.updateProjectionMatrix();
  $('#leader-svg').setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
}
new ResizeObserver(resize).observe(stage);
resize();
renderDetail();

renderer.setAnimationLoop((now) => {
  uniforms.uTime.value = now / 1000;
  stepFlight(now);
  controls.update();
  anatomy?.tick(now / 1000);
  renderer.render(scene, camera);
  updateLabel();
});

// 検証用フック（画面上の動作には影響しない）
window.__atlas = {
  state, camera, controls, select, pick, flyTo, PRESETS, viewFor, anchors,
  project(v) {
    const r = renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector3(...v).project(camera);
    return [r.left + (p.x * 0.5 + 0.5) * r.width, r.top + (-p.y * 0.5 + 0.5) * r.height];
  },
  setView(pos, target) { flight = null; camera.position.set(...pos); controls.target.set(...target); controls.update(); },
  get ready() { return !!cow; },
};
