import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import beef from './species/beef.js';
import pork from './species/pork.js';
import chicken from './species/chicken.js';

const SPECIES = { beef, pork, chicken };
const ORDER = ['beef', 'pork', 'chicken'];
const MAX_IDS = 48;

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const labelLayer = $('#labels');

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.localClippingEnabled = true;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.75;

const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.09;
controls.minDistance = 0.9;
controls.maxDistance = 7;
controls.maxPolarAngle = Math.PI * 0.86;
controls.enablePan = true;
controls.screenSpacePanning = true;

const key = new THREE.DirectionalLight(0xfff4e6, 2.1);
key.position.set(2.2, 3.6, 1.6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 8 });
key.shadow.radius = 6; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
scene.add(key);
const rim = new THREE.DirectionalLight(0xdfe8ff, 0.9);
rim.position.set(-2.5, 1.8, -2.0);
scene.add(rim);
scene.add(new THREE.HemisphereLight(0xfffaf0, 0x8a7a66, 0.45));

const ground = new THREE.Mesh(new THREE.CircleGeometry(2.4, 64), new THREE.ShadowMaterial({ opacity: 0.22 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const disc = new THREE.Mesh(new THREE.CircleGeometry(1.55, 96), new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, depthWrite: false }));
disc.rotation.x = -Math.PI / 2;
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
const state = { species: null, selected: 0, hovered: 0, tint: true, xray: false, section: false, sectionZ: 0 };
let sp = null; // 今の動物の定義
let rt = null; // 今の動物の読み込み済みデータ
const runtimes = {};
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
const itemOf = (id) => sp?.byId[id];

for (const s of Object.values(SPECIES)) {
  s.byId = Object.fromEntries(s.items.map((i) => [i.id, i]));
  s.byKey = new Map(s.items.map((i) => [i.key, i]));
}

// ---------- model loading ----------
function decode(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

function loadSpecies(k) {
  if (runtimes[k]) return runtimes[k].promise;
  const def = SPECIES[k];
  const r = {};
  r.promise = new GLTFLoader().parseAsync(decode(window.MODELS[def.model]), '').then((gltf) => {
    const mesh = gltf.scene.getObjectByProperty('isMesh', true);
    r.root = gltf.scene;
    r.mesh = mesh;
    r.geometry = mesh.geometry;
    def.prepare?.(r.geometry);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    r.uniforms = makeUniforms(def);
    setupMaterial(mesh.material, r.uniforms, def);
    r.geometry.computeBoundingBox();
    r.groundY = r.geometry.boundingBox.min.y;
    r.internal = def.buildInternal(r.geometry);
    r.anchors = computeAnchors(r, def);
    r.root.visible = false;
    r.internal.group.visible = false;
    scene.add(r.root, r.internal.group, r.internal.section.mesh);
    return r;
  }).catch((error) => {
    delete runtimes[k];
    throw error;
  });
  runtimes[k] = r;
  return r.promise;
}

function makeUniforms(def) {
  const colors = [];
  for (let i = 0; i < MAX_IDS; i++) colors.push(new THREE.Color(0xffffff));
  for (const it of def.items) if (it.id < MAX_IDS) colors[it.id] = new THREE.Color(it.color);
  const skin = def.items.find((i) => i.whole);
  return {
    uRegionColors: { value: colors },
    uSelected: { value: 0 },
    uHovered: { value: 0 },
    uTint: { value: 1 },
    uXray: { value: 0 },
    uSkin: { value: 0 },
    uSkinColor: { value: new THREE.Color(skin ? skin.color : '#ffffff') },
    uTime: { value: 0 },
  };
}

function setupMaterial(mat, uniforms, def) {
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
uniform vec3 uRegionColors[${MAX_IDS}];
uniform vec3 uSkinColor;
uniform float uSelected, uHovered, uTint, uXray, uTime, uSkin;
${def.region.glsl}
bool skinMask(vec3 p) { return ${def.skinMask || 'true'}; }`)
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
float skinOn = (uSkin > 0.5 && skinMask(vObj)) ? 1.0 : 0.0;
diffuseColor.rgb = mix(diffuseColor.rgb, uSkinColor * (0.6 + 0.55 * lum), skinOn * 0.62);
float edge = fwidth(rid) > 0.001 ? 1.0 : 0.0;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.11, 0.08), edge * (uTint * 0.55 + isSel * 0.4) * (1.0 - skinOn * 0.7));
`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += rc * isSel * (0.10 + 0.08 * sin(uTime * 3.2));
totalEmissiveRadiance += uSkinColor * skinOn * (0.06 + 0.05 * sin(uTime * 3.2));
`)
      .replace('#include <opaque_fragment>', `
float fres = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
diffuseColor.a = mix(1.0, 0.05 + 0.55 * pow(fres, 2.2), uXray);
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'meat-atlas-' + def.key;
  mat.needsUpdate = true;
}

function computeAnchors(r, def) {
  const geo = r.geometry;
  const p = geo.attributes.position, nrm = geo.attributes.normal;
  const region = def.region.js;
  const ids = new Int16Array(p.count);
  const sums = {};
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const id = region(x, y, z);
    ids[i] = id;
    if (!id) continue;
    const s = (sums[id] ??= { pos: [0, 0, 0, 0], neg: [0, 0, 0, 0] });
    const a = x > 0 ? s.pos : s.neg;
    a[0] += x; a[1] += y; a[2] += z; a[3]++;
  }
  const anchors = {};
  for (const [id, s] of Object.entries(sums)) {
    anchors[id] = {};
    for (const side of ['pos', 'neg']) {
      const a = s[side];
      if (!a[3]) continue;
      const c = new THREE.Vector3(a[0] / a[3], a[1] / a[3], a[2] / a[3]);
      let best = null, bd = Infinity;
      for (const strict of [0.55, 0.0]) {
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i);
          if ((x > 0) !== (side === 'pos') || ids[i] !== +id) continue;
          if (nrm.getX(i) * (side === 'pos' ? 1 : -1) < strict) continue;
          const d = (x - c.x) ** 2 + (p.getY(i) - c.y) ** 2 + (p.getZ(i) - c.z) ** 2;
          if (d < bd) { bd = d; best = new THREE.Vector3(x, p.getY(i), p.getZ(i)); }
        }
        if (best) break;
      }
      anchors[id][side] = best;
    }
    anchors[id].pos ??= anchors[id].neg;
    anchors[id].neg ??= anchors[id].pos;
  }
  // 前脚に隠れるかたばらなどは、単純な重心でなく露出した側の代表点を使う。
  for (const [id, [x, y, z]] of Object.entries(def.surfaceAnchors || {})) {
    anchors[id] = { pos: new THREE.Vector3(x, y, z), neg: new THREE.Vector3(-x, y, z) };
  }
  const I = r.internal;
  for (const [id, part] of I.parts) {
    const fixed = I.anchors?.[id];
    if (fixed) anchors[id] = { pos: new THREE.Vector3(Math.abs(fixed[0]), fixed[1], fixed[2]), neg: new THREE.Vector3(-Math.abs(fixed[0]), fixed[1], fixed[2]), fixed: true };
    else {
      const point = I.targets?.[id] ? new THREE.Vector3(...I.targets[id]) : part.center;
      const a = closestVertex(part, point);
      anchors[id] = { pos: a, neg: a, center: point };
    }
  }
  for (const it of def.items) if (it.anchorOf && anchors[it.anchorOf]) anchors[it.id] = anchors[it.anchorOf];
  return anchors;
}

// 輪になった腸、二葉の肝臓などで引き出し線の先が空中を指さないようにする。
function closestVertex(part, point) {
  const v = new THREE.Vector3(), best = new THREE.Vector3();
  let distance = Infinity;
  for (const mesh of part.meshes) {
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix);
      const d = v.distanceToSquared(point);
      if (d < distance) { best.copy(v); distance = d; }
    }
  }
  return best;
}

// ---------- species switching ----------
const loadingEl = $('#loading');
let request = 0;
async function setSpecies(k, { keepHash = false } = {}) {
  if (!ORDER.includes(k)) k = 'beef';
  const token = ++request;
  if (state.species === k && rt) { loadingEl.hidden = true; return rt; }
  loadingEl.hidden = false;
  loadingEl.textContent = `${SPECIES[k].noun}の3Dモデルを準備しています…`;
  await new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0)));
  let r;
  try {
    r = await loadSpecies(k);
  } catch (err) {
    if (token === request) showError(err);
    return;
  }
  if (token !== request) return;
  if (rt) { rt.root.visible = false; rt.internal.group.visible = false; rt.internal.section.mesh.visible = false; }
  sp = SPECIES[k];
  rt = r;
  state.species = k;
  state.selected = 0;
  state.hovered = 0;
  state.xray = false;
  state.section = false;
  state.sectionZ = sp.section.init;
  rt.root.visible = true;
  ground.position.y = rt.groundY;
  disc.position.y = rt.groundY - 0.002;
  document.body.dataset.species = k;
  document.title = `お肉の3D部位図鑑 ${sp.label}`;
  $('#species-label').textContent = sp.label;
  document.querySelectorAll('.sp-tab').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.species === k)));
  $('#btn-section').textContent = sp.section.label;
  const range = $('#section-z');
  range.min = String(-sp.section.front);
  range.max = String(-sp.section.back);
  range.value = String(-state.sectionZ);
  renderList();
  renderAbout();
  applyModes();
  renderDetail();
  $('#panel').scrollTop = 0;
  flight = null;
  setView(sp.home.pos, sp.home.target);
  resize();
  loadingEl.hidden = true;
  if (!keepHash) history.replaceState(null, '', '#' + k);
  return rt;
}

// ---------- modes ----------
function isXray() {
  const it = itemOf(state.selected);
  return !state.section && (state.xray || !!it?.internal);
}
function applyModes() {
  if (!rt) return;
  const it = itemOf(state.selected);
  const xray = isXray();
  const u = rt.uniforms;
  u.uXray.value = xray ? 1 : 0;
  u.uTint.value = state.tint ? 1 : 0;
  u.uSelected.value = it && !it.internal && !it.whole ? state.selected : 0;
  u.uSkin.value = it?.whole ? 1 : 0;
  u.uHovered.value = itemOf(state.hovered)?.internal ? 0 : state.hovered;
  const m = rt.mesh.material;
  m.transparent = xray;
  m.depthWrite = !xray;
  m.clippingPlanes = state.section ? [clipPlane] : null;
  m.needsUpdate = true;
  rt.mesh.castShadow = !xray;
  rt.mesh.renderOrder = 2;
  const I = rt.internal;
  I.group.visible = xray;
  I.setState({ selected: state.selected, hovered: state.hovered, color: it?.color, xray, dimOthers: !!it?.internal });
  if (I.section) I.section.mesh.visible = state.section;
  $('#btn-xray').setAttribute('aria-pressed', String(xray));
  $('#btn-section').setAttribute('aria-pressed', String(state.section));
  $('#btn-tint').setAttribute('aria-pressed', String(state.tint));
  $('#section-ctl').hidden = !state.section;
  stage.classList.toggle('is-xray', xray);
}
function updateSectionCap() {
  if (!state.section) return;
  clipPlane.constant = state.sectionZ;
  rt.internal.section.update(state.sectionZ, state.selected);
}

// ---------- UI: species tabs / list / detail ----------
const tabs = $('#species-tabs');
for (const k of ORDER) {
  const s = SPECIES[k];
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sp-tab';
  b.dataset.species = k;
  b.innerHTML = `<span class="em" aria-hidden="true">${s.emoji}</span>${s.name}`;
  b.addEventListener('click', () => setSpecies(k).catch(showError));
  tabs.append(b);
}

const list = $('#cut-list');
function renderList() {
  list.innerHTML = '';
  let offal = false;
  const count = sp.items.filter(c => c.offal).length;
  $('#meat-count').textContent = `${sp.items.length - count}部位`;
  for (const g of sp.groups) {
    if (!offal && itemOf(g.ids[0]).offal) {
      offal = true;
      const heading = document.createElement('h3');
      heading.className = 'sec-title offal-title';
      heading.innerHTML = `ホルモン・内臓 <span>${count}部位</span>`;
      list.append(heading);
    }
    const row = document.createElement('div');
    row.className = 'grp' + (offal ? ' offal' : '');
    row.innerHTML = `<p class="grp-name">${g.name}</p>`;
    const ul = document.createElement('ul');
    ul.setAttribute('aria-label', g.name);
    ul.style.setProperty('--cols', g.ids.length);
    for (const id of g.ids) {
      const c = itemOf(id);
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.id = c.id;
      b.style.setProperty('--c', c.color);
      const sub = c.kana.match(/（([^）・]+)/)?.[1];
      const note = c.offal ? sub : c.internal ? '内側' : '';
      b.innerHTML = `<span class="dot"></span><span class="nm">${c.name}</span>${note ? `<small>${note}</small>` : ''}`;
      b.addEventListener('click', () => select(c.id, { fly: true }));
      b.addEventListener('pointerenter', () => setHover(c.id));
      b.addEventListener('pointerleave', () => setHover(0));
      li.append(b);
      ul.append(li);
    }
    row.append(ul);
    list.append(row);
  }
}

function meter(n) {
  return `<span class="meter" role="img" aria-label="5段階の${n}">` + [1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('') + '</span>';
}
function renderDetail() {
  const d = $('#detail');
  const c = itemOf(state.selected);
  $('#to-detail').hidden = !c;
  if (c) $('#to-detail').textContent = `${c.name}の解説 ↓`;
  document.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.id === state.selected)));
  if (!c) {
    d.innerHTML = `<div class="empty"><p class="lead">${sp.empty.lead}</p><p>${sp.empty.body}</p><p class="hint-hire">${sp.empty.hint}</p></div>`;
    return;
  }
  const badge = c.offal ? '<span class="badge offal">内臓（ホルモン）</span>' : c.internal ? '<span class="badge">体の内側</span>' : c.whole ? '<span class="badge skin">体全体</span>' : '';
  d.innerHTML = `
    <div class="d-head" style="--c:${c.color}">
      <span class="swatch"></span>
      <div><h2>${c.name}</h2><p class="kana">${c.kana}</p></div>
      ${badge}
    </div>
    <dl>
      <dt>どこにある？</dt><dd>${c.where}</dd>
      <dt>特徴</dt><dd>${c.feature}
        <div class="meters"><span>やわらかさ ${meter(c.tender)}</span><span>脂の多さ ${meter(c.fat)}</span></div></dd>
      <dt>向く料理</dt><dd><ul class="dishes">${c.dishes.map((x) => `<li>${x}</li>`).join('')}</ul></dd>
      <dt>ひとこと</dt><dd>${c.tip}</dd>
    </dl>
    <p class="alias">${c.alias}</p>
    ${c.section ? `<button type="button" class="ghost-btn" id="btn-show-section">${sp.section.label}で位置関係を見る</button>` : ''}
    <button type="button" class="ghost-btn" id="to-list">部位一覧へ ↑</button>
  `;
  const hb = $('#btn-show-section');
  if (hb) hb.addEventListener('click', () => { enterSection(); returnToList(); });
  $('#to-list').addEventListener('click', returnToList);
}

function returnToList() {
  $('#panel').scrollTop = 0;
  window.scrollTo(0, 0);
  $('.chip[aria-pressed="true"]')?.focus({ preventScroll: true });
}
$('#to-detail').addEventListener('click', () => {
  $('#detail').focus({ preventScroll: true });
  $('#detail').scrollIntoView({ block: 'start' });
});

function renderAbout() {
  const sources = [...sp.sources];
  if (sp !== chicken) sources.push(
    { title: '東京都中央卸売市場「畜産副産物」', url: 'https://www.shijou.metro.tokyo.lg.jp/about/syokuniku/kisotisiki/kisotisiki-01-05' },
    { title: 'ミネソタ大学「牛・豚の腹部臓器」英語・実物写真', url: 'https://vanat.ahc.umn.edu/ungDissect/Lab14/Lab14.html' },
  );
  sources.push({ title: '農林水産省「お肉はしっかり火を通してから食べましょう」', url: 'https://www.maff.go.jp/j/syouan/seisaku/foodpoisoning/raw_meat.html' });
  $('#sources').innerHTML = sources.map((s) => `<li><a href="${s.url}" target="_blank" rel="noopener">${s.title}</a></li>`).join('');
  $('#model-credit').innerHTML = sp.credit;
}

function select(id, { fly = false } = {}) {
  if (!rt) return;
  state.selected = state.selected === id && !fly ? 0 : id;
  const c = itemOf(state.selected);
  if (state.section && c && !c.section) {
    state.section = false;
    fly = true;
  }
  if (c && !c.internal) state.xray = false;
  applyModes();
  updateSectionCap();
  renderDetail();
  history.replaceState(null, '', '#' + state.species + (c ? '/' + c.key : ''));
  if (fly && state.selected) flyTo(viewFor(state.selected, state.section));
  if (c) $('#panel').scrollTop = 0;
}

async function selectFromHash() {
  const h = location.hash.slice(1);
  let [k, part] = h.split('/');
  if (!ORDER.includes(k)) { part = k; k = 'beef'; } // 以前の牛編のリンク（#tenderloin など）
  if (!await setSpecies(k, { keepHash: true })) return;
  const c = part && sp.byKey.get(part);
  if (c) select(c.id, { fly: true });
  else if (state.selected) select(0);
}

function setHover(id) {
  state.hovered = id;
  if (!rt) return;
  const it = itemOf(id);
  rt.uniforms.uHovered.value = it && !it.internal ? id : 0;
  rt.internal.setState({ hovered: id, hoverColor: it?.color });
}

// ---------- camera ----------
function setView(pos, target) {
  camera.position.set(...pos);
  controls.target.set(...target);
  controls.update();
}
function viewFor(id, section) {
  const c = itemOf(id);
  let side = Math.sign(camera.position.x - controls.target.x) || 1;
  const a0 = rt.anchors[id];
  if (c?.internal && a0?.center && Math.abs(a0.center.x) > 0.04) side = Math.sign(a0.center.x);
  if (section) {
    const { center, distance } = sp.section;
    const target = new THREE.Vector3(0, center, state.sectionZ);
    return { pos: target.clone().addScaledVector(new THREE.Vector3(0.24 * side, 0.055, 1), distance), target };
  }
  const d = sp.views[id] || (c?.internal ? [1, 0.2, 0.35] : [1, 0.3, 0.4]);
  const dir = new THREE.Vector3(d[0] * side, d[1], d[2]).normalize();
  const a = a0?.[side > 0 ? 'pos' : 'neg'] || new THREE.Vector3();
  const target = c?.internal ? new THREE.Vector3(a.x * 0.7, a.y * 0.85, a.z * 0.84) : new THREE.Vector3(a.x * 0.2, a.y * 0.45, a.z * 0.55);
  const dist = c?.internal ? (c.key === 'skirt' || c.key === 'rumen' ? 1.9 : 1.5) : 3.0;
  return { pos: target.clone().addScaledVector(dir, dist), target };
}
let flight = null;
function flyTo({ pos, target }, ms = 850) {
  if (reducedMotion.matches) { flight = null; setView(pos.toArray(), target.toArray()); return; }
  flight = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, start: performance.now(), ms };
}
function stepFlight(now) {
  if (!flight) return;
  const k = Math.min(1, (now - flight.start) / flight.ms);
  const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
  const v0 = flight.p0.clone().sub(flight.t0), v1 = flight.p1.clone().sub(flight.t1);
  const r = THREE.MathUtils.lerp(v0.length(), v1.length(), e);
  const q = new THREE.Quaternion().setFromUnitVectors(v0.clone().normalize(), v1.clone().normalize());
  const qe = new THREE.Quaternion().slerp(q, e);
  const dir = v0.normalize().applyQuaternion(qe);
  controls.target.lerpVectors(flight.t0, flight.t1, e);
  camera.position.copy(controls.target).addScaledVector(dir, r);
  if (k >= 1) flight = null;
}
const home = () => ({ pos: new THREE.Vector3(...sp.home.pos), target: new THREE.Vector3(...sp.home.target) });
const sideSign = () => Math.sign(camera.position.x) || 1;
const PRESETS = {
  side: () => ({ pos: new THREE.Vector3(3.4 * sideSign(), 0.2, 0.05), target: home().target }),
  top: () => ({ pos: new THREE.Vector3(0.35 * sideSign(), 3.5, 0.05), target: home().target }),
  front: () => ({ pos: new THREE.Vector3(0.9, 0.45, 3.2), target: home().target }),
  back: () => ({ pos: new THREE.Vector3(0.9, 0.55, -3.2), target: home().target }),
  reset: home,
};
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
  if (!rt) return;
  if (b.dataset.view === 'reset') {
    state.section = state.xray = false;
    select(0);
  }
  flyTo(PRESETS[b.dataset.view]());
}));
function zoom(f) {
  const v = camera.position.clone().sub(controls.target);
  const len = THREE.MathUtils.clamp(v.length() * f, controls.minDistance, controls.maxDistance);
  flyTo({ pos: controls.target.clone().addScaledVector(v.normalize(), len), target: controls.target.clone() }, 280);
}
$('#zoom-in').addEventListener('click', () => zoom(0.8));
$('#zoom-out').addEventListener('click', () => zoom(1.25));

$('#btn-tint').addEventListener('click', () => { state.tint = !state.tint; applyModes(); });
$('#btn-xray').addEventListener('click', () => {
  if (!rt) return;
  const on = !isXray();
  if (state.section) flyTo(home());
  state.section = false;
  state.xray = on;
  if (!on && itemOf(state.selected)?.internal) { select(0); flyTo(home()); return; }
  applyModes();
});
function enterSection() {
  state.xray = false;
  state.section = true;
  if (state.selected && !itemOf(state.selected).section) select(0);
  else { applyModes(); updateSectionCap(); }
  flyTo(viewFor(state.selected || sp.section.focus, true));
}
$('#btn-section').addEventListener('click', () => {
  if (!rt) return;
  if (!state.section) return enterSection();
  state.section = false;
  applyModes();
  flyTo(state.selected ? viewFor(state.selected, false) : home());
});
$('#section-z').addEventListener('input', (e) => {
  const z = -parseFloat(e.target.value);
  camera.position.z += z - state.sectionZ;
  controls.target.z += z - state.sectionZ;
  state.sectionZ = z;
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
  if (id) showTip(e.clientX, e.clientY, itemOf(id).name + (id === state.selected ? '' : '（クリックで選択）'));
  else hideTip();
  renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
});
renderer.domElement.addEventListener('pointerleave', () => { setHover(0); hideTip(); });

function pick(cx, cy) {
  if (!rt) return 0;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const I = rt.internal;
  const region = sp.region.js;
  const body = rt.mesh;
  const inside = (h) => !state.section || h.point.z <= state.sectionZ + 1e-4;
  let capHit = null;
  if (state.section && I.section) capHit = raycaster.intersectObject(I.section.mesh, false)[0] || null;
  if (isXray()) {
    // 手前の半透明な別の臓器より、不透明で強調中の部位を優先する。
    const hits = raycaster.intersectObjects(I.pickables(), false);
    const hit = hits.find(h => h.object.userData.partId === state.selected) || hits[0];
    if (hit) return hit.object.userData.partId;
  }
  const bodyHit = raycaster.intersectObject(body, false).find(inside);
  if (capHit && (!bodyHit || capHit.distance < bodyHit.distance)) return I.section.regionAt(capHit.point);
  if (!bodyHit) return 0;
  const p = body.worldToLocal(bodyHit.point.clone());
  return region(p.x, p.y, p.z);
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
  const c = itemOf(state.selected);
  const r = stage.getBoundingClientRect();
  const an = !state.section && c && rt?.anchors[c.id];
  if (!an) { label.hidden = true; leader.setAttribute('d', ''); }
  else {
    const side = camera.position.x - controls.target.x >= 0 ? 'pos' : 'neg';
    const a = an[side].clone();
    const p = a.clone().project(camera);
    const sx = (p.x * 0.5 + 0.5) * r.width, sy = (-p.y * 0.5 + 0.5) * r.height;
    const lx = THREE.MathUtils.clamp(sx + (sx > r.width * 0.56 ? -1 : 1) * Math.min(105, r.width * 0.19), 68, r.width - 68);
    const ly = THREE.MathUtils.clamp(sy - Math.min(95, r.height * 0.17), 84, r.height - 70);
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
  const items = state.section && camera.position.z > state.sectionZ ? rt.internal.section.labels(state.selected) : [];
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

// ---------- loop ----------
function resize() {
  const r = stage.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  const heightRatio = sp === beef ? 0.63 : 0.8;
  const fit = Math.max(1, 1.14 / camera.aspect, heightRatio * r.height / Math.max(120, r.height - 92));
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(16)) * fit));
  camera.updateProjectionMatrix();
  $('#leader-svg').setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
}
new ResizeObserver(resize).observe(stage);
resize();

renderer.setAnimationLoop((now) => {
  const time = reducedMotion.matches ? 0 : now / 1000;
  if (rt) rt.uniforms.uTime.value = time;
  stepFlight(now);
  controls.update();
  if (rt && isXray()) rt.internal.tick(time);
  renderer.render(scene, camera);
  if (rt) updateLabel();
});

function showError(err) {
  console.error(err);
  loadingEl.hidden = false;
  loadingEl.textContent = '3Dモデルを読み込めませんでした：' + err.message;
}
window.addEventListener('hashchange', () => selectFromHash().catch(showError));
selectFromHash().catch(showError);

// 検証用フック（画面上の動作には影響しない）
window.__atlas = {
  state, camera, controls, select, pick, flyTo, PRESETS, viewFor, setSpecies,
  get anchors() { return rt?.anchors; },
  get items() { return sp?.items; },
  get internal() { return rt?.internal; },
  project(v) {
    const r = renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector3(...v).project(camera);
    return [r.left + (p.x * 0.5 + 0.5) * r.width, r.top + (-p.y * 0.5 + 0.5) * r.height];
  },
  setView(pos, target) { flight = null; setView(pos, target); },
  get ready() { return !!rt && loadingEl.hidden; },
};
