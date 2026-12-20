import * as THREE from 'three';
import { V, sweep, profile, tex, tissue, deformSphere } from '../core/util.js';
import { compileRegion } from '../core/region.js';
import { place, heartGeo, slabGeo, lensGeo, garlandPath, lungGeo, tubeMesh } from '../core/organs.js';
import { createInternal } from '../core/internal.js';
import { createSection } from '../core/section.js';

// 鶏（モデル座標：+Z=頭, +Y=上, +X=鶏の左側）
const ITEMS = [
  {
    id: 1, key: 'breast', name: 'むね', kana: 'むね（胸肉）', color: '#e69138', section: true,
    where: '胸の大きな筋肉。胸の骨（竜骨）の左右を、外側から厚く覆っています。',
    feature: '脂肪が少なく、やわらかで淡泊。たんぱく質が多く、手ごろな価格の部位です。',
    dishes: ['鶏ハム', 'から揚げ', 'チキンカツ', '蒸し鶏'],
    tip: '薄くそぎ切りにして片栗粉をまぶすと、しっとり仕上がります。中心まで十分に加熱しましょう。',
    alias: '英名：ブレスト', tender: 3, fat: 1,
  },
  {
    id: 2, key: 'tender', name: 'ささみ', kana: 'ささみ', color: '#c1121f', internal: true, section: true,
    where: 'むね肉の内側。胸の骨（竜骨）のすぐわきに、左右1本ずつ沿っています。外からは見えません。',
    feature: '笹の葉のような形。脂肪がもっとも少なく高たんぱくで、とてもやわらか。',
    dishes: ['サラダ', 'あえ物', 'ささみフライ', '酒蒸し'],
    tip: '中央の白い筋を取ると、加熱しても縮みにくくなります。',
    alias: '英名：テンダー／小胸筋（深胸筋）', tender: 4, fat: 1,
  },
  {
    id: 10, key: 'keelcartilage', name: 'なんこつ', kana: 'なんこつ（やげん）', color: '#7fb3d5', internal: true,
    where: '胸の中央を縦に走る竜骨（キール）の後ろ寄りの端。骨になりきっていない軟骨の部分です。',
    feature: 'コリコリとした歯ごたえ。まわりに少し肉がつきます。',
    dishes: ['から揚げ', '焼き鳥', '炒め物'],
    tip: 'ひざの関節の軟骨（ひざなんこつ）とは別のものです。',
    alias: '別名：やげん軟骨（断面が薬研（やげん）に似る）', tender: 1, fat: 1,
  },
  {
    id: 3, key: 'thigh', name: 'もも', kana: 'もも（脚）', color: '#45818e',
    where: '脚の付け根からひざ、すねにかけての部分。体の後ろ寄りの下側です。',
    feature: 'よく動かす筋肉なので赤みがあり、ほどよい脂でコクとうま味があります。',
    dishes: ['から揚げ', '照り焼き', 'チキンソテー', '親子丼'],
    tip: '皮目をじっくり焼くと、パリッと香ばしくなります。',
    alias: '骨付きは「レッグ」、すね側は「ドラムスティック」', tender: 3, fat: 4,
  },
  {
    id: 4, key: 'drumette', name: '手羽元', kana: 'てばもと', color: '#6aa84f',
    where: '翼の付け根の部分（上腕）。たたんだ翼の、体に近い上側にあります。',
    feature: '手羽の中では肉が多く、脂は少なめで淡泊。骨からだしが出ます。',
    dishes: ['煮物', 'カレー', 'スープ', 'から揚げ'],
    tip: '骨に沿って切り込みを入れると、味がしみて火も通りやすい。',
    alias: '英名：ドラメット（ウイングスティック）', tender: 3, fat: 2,
  },
  {
    id: 5, key: 'midwing', name: '手羽中', kana: 'てばなか', color: '#f1c232',
    where: '翼の中間の部分（前腕）。折りたたむと、肘から手首へ向かって前に折り返します。',
    feature: '2本の骨の間に肉があり、皮とゼラチン質の多い、うま味の濃い部分。',
    dishes: ['から揚げ', 'グリル', '甘辛煮'],
    tip: '骨に沿って開くと食べやすく、火の通りもよくなります。',
    alias: '別名：手羽ハーフ', tender: 3, fat: 4,
  },
  {
    id: 6, key: 'wingtip', name: '手羽先', kana: 'てばさき（先端）', color: '#c27ba0',
    where: '翼のいちばん先。お店の「手羽先」は、この先端と手羽中をつなげたものです。',
    feature: '肉は少ないが、皮とゼラチン質が多く香ばしい。よいだしが出ます。',
    dishes: ['手羽先のから揚げ', 'スープ', '煮物'],
    tip: '先端だけでも、スープのだしとして使えます。',
    alias: '英名：ウイングチップ', tender: 2, fat: 4,
  },
  {
    id: 7, key: 'neck', name: 'せせり', kana: 'せせり（首）', color: '#8e7cc3',
    where: '首まわりの肉。',
    feature: 'よく動かす筋肉で弾力があり、脂ものってジューシー。1羽からとれる量はわずか。',
    dishes: ['焼き鳥', '塩焼き', '炒め物'],
    tip: '塩とこしょうでシンプルに焼くと、うま味がよくわかります。',
    alias: '別名：ネック・小肉', tender: 3, fat: 4,
  },
  {
    id: 8, key: 'tail', name: 'ぼんじり', kana: 'ぼんじり（尾の付け根）', color: '#a64d79',
    where: '尾の付け根、尾羽が生えるところのまわりの肉。尾羽そのものではありません。',
    feature: '脂がとても多く、ジューシーで独特の歯ざわり。',
    dishes: ['焼き鳥', 'から揚げ', '炒め物'],
    tip: 'においのもとになる脂の腺（尾脂腺）は取り除いて売られています。',
    alias: '別名：テール・三角', tender: 3, fat: 5,
  },
  {
    id: 9, key: 'skin', name: 'かわ', kana: 'かわ（皮）', color: '#e3c26a', whole: true, anchorOf: 1,
    where: '体全体を覆う皮。部位によって厚さや脂の量が違い、首やもも、むねの皮がよく使われます。',
    feature: '脂肪が多く、焼くとパリッと、煮るとぷるっとします。',
    dishes: ['鶏皮焼き', 'から揚げ', 'ポン酢あえ', '炒め物'],
    tip: '余分な脂を除き、しっかりゆでてから細切りにするとあえ物にも使えます。',
    alias: '英名：スキン', tender: 3, fat: 5,
  },
  // ---- 内臓 ----
  {
    id: 20, key: 'heart', name: 'ハツ', kana: 'はつ（心臓）', color: '#b3263a', internal: true, offal: true,
    where: '胸の前寄りの中央。竜骨の上（体の内側）で、左右の肝臓の葉にはさまれています。',
    feature: '弾力のある歯ごたえで、味は淡泊。肝臓と一緒に「きも」として売られることも。',
    dishes: ['焼き鳥', '煮物', '炒め物'],
    tip: 'まわりの脂を除き、縦半分に切って血のかたまりを取り、中心まで加熱します。',
    alias: '別名：きも（心臓）・こころ', tender: 2, fat: 2,
  },
  {
    id: 21, key: 'liver', name: 'レバー', kana: 'ればー（肝臓）', color: '#7a2a22', internal: true, offal: true,
    where: '心臓のすぐ後ろ。左右2つの大きな葉が、心臓をはさむように広がります。',
    feature: 'ビタミンAや鉄が豊富。きめが細かく、なめらかな食感です。',
    dishes: ['焼き鳥', '甘辛煮', 'レバーペースト'],
    tip: '厚いところに切り込みを入れ、中心まで十分に加熱してください。',
    alias: '別名：きも（肝臓）', tender: 3, fat: 1,
  },
  {
    id: 22, key: 'gizzard', name: '砂肝', kana: 'すなぎも（筋胃）', color: '#8e3b2f', internal: true, offal: true,
    where: '肝臓の後ろ、お腹の左寄り。食べた物をすりつぶす、厚い筋肉でできた胃です。',
    feature: 'クセがなく、コリッとした歯ざわり。脂肪はとても少なく低エネルギー。',
    dishes: ['から揚げ', '炒め物', '焼き鳥', 'しょうが煮'],
    tip: '表面の白くかたい膜（銀皮）をそぎ取ると、やわらかく食べやすくなります。',
    alias: '別名：すなずり・砂ぎも', tender: 2, fat: 1,
  },
];

const GROUPS = [
  { name: '胸・脚', ids: [1, 2, 10, 3] },
  { name: '手羽', ids: [4, 5, 6] },
  { name: '首・尾・皮', ids: [7, 8, 9] },
  { name: '内臓', ids: [20, 21, 22] },
];

const REGION = compileRegion(`
  if (y < -0.56) return 0;
  if (y > 0.56 - 0.8 * (z - 0.46)) return 0;
  if (z > 0.3 - 0.55 * (y - 0.32) && y > 0.23 + 0.16 * (0.5 - z)) return 7;
  if (z < -0.39 && y > 0.12) return sq((z + 0.47) / 0.13) + sq((y - 0.32) / 0.14) < 1 ? 8 : 0;
  var wy = (y - 0.035 - 0.15 * z) / 0.22;
  var wz = (z - 0.005) / 0.39;
  if (ax > 0.31 + 0.13 * z && wy * wy + wz * wz < 1) {
    if (y > 0.105 - 0.15 * z && z > -0.11) return 4;
    if (y > 0.13 * z - 0.045 && z > -0.15) return 5;
    return 6;
  }
  if (ax < 0.16 && y < -0.3 && z > -0.2) return 1;
  if (z < 0.1 && y < -0.06) return 3;
  if (z >= 0.1 && y < 0.15 + smoothstep(0.3, 0.6, z) * 0.15) return 1;
  return 0;
`);
const SKIN_MASK = '(p.y > -0.56 && p.y < 0.56 - 0.8 * (p.z - 0.46) && p.z > -0.56)';

const BONE = '#eee3cc';

function buildInternal(geometry) {
  const I = createInternal();
  // White Hen の正中断面から採った胸の下縁。足指や羽毛の張り出しを含めない。
  const bot = profile([[-0.2, -0.524], [-0.1, -0.537], [0, -0.54], [0.1, -0.522], [0.2, -0.49], [0.3, -0.457], [0.4, -0.419], [0.46, -0.394]]);
  const plateY = (z) => bot(z) + 0.17;
  const keelY = (z) => bot(z) + 0.05;
  const boneMat = new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.6 });
  const ribMat = new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.65, transparent: true, opacity: 0.6 });
  const sk = new THREE.Group();

  // 背骨：首（S字）→背→骨盤（癒合仙骨）→尾端骨
  const spine = new THREE.CatmullRomCurve3([
    [0.56, 0.63], [0.52, 0.54], [0.47, 0.46], [0.41, 0.38], [0.33, 0.31], [0.2, 0.27], [0.05, 0.255], [-0.1, 0.26], [-0.25, 0.28], [-0.38, 0.32], [-0.47, 0.37],
  ].map(([z, y]) => V(0, y, z)));
  const NV = 34;
  for (let i = 0; i < NV; i++) {
    const t = (i + 0.5) / NV;
    if (t > 0.6 && t < 0.88) continue; // 骨盤部は下でまとめて作る
    const p = spine.getPointAt(t), tg = spine.getTangentAt(t);
    const r = t < 0.4 ? 0.014 : 0.018;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, spine.getLength() / NV * 0.72, 14), boneMat);
    m.position.copy(p);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), tg);
    sk.add(m);
  }
  // 骨盤（左右に広い板状）
  sk.add(new THREE.Mesh(place(deformSphere((p) => V(p.x * (0.07 + 0.06 * (1 - Math.abs(p.z))), p.y * 0.03 + 0.015 * (1 - p.x * p.x), p.z * 0.2)), { pos: [0, 0.27, -0.17] }), boneMat));
  // 胸骨の板（左右に反り上がる）
  const PU = 40, PV = 16, pv = [], pi = [];
  for (let i = 0; i <= PU; i++) {
    const u = i / PU, z = 0.46 - u * 0.66;
    const hw = 0.09 + 0.08 * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2);
    for (let j = 0; j <= PV; j++) {
      const v = (j / PV) * 2 - 1;
      pv.push(v * hw, plateY(z) + 0.06 * v * v, z);
    }
  }
  for (let i = 0; i < PU; i++) for (let j = 0; j < PV; j++) { const a = i * (PV + 1) + j, b = a + PV + 1; pi.push(a, b, a + 1, b, b + 1, a + 1); }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pv, 3));
  pg.setIndex(pi);
  pg.computeVertexNormals();
  sk.add(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: BONE, roughness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })));
  // 竜骨（キール）：胸骨の中央から下へ張り出す板
  const keelShape = (z0, z1, frontRound) => {
    const s = new THREE.Shape();
    const N = 24;
    s.moveTo(z0, plateY(z0));
    for (let k = 0; k <= N; k++) {
      const z = z0 + (z1 - z0) * (k / N);
      const depth = frontRound ? Math.min(1, (z0 - z) / 0.08) : 1;
      s.lineTo(z, plateY(z) + (keelY(z) - plateY(z)) * Math.sqrt(Math.max(0, depth)));
    }
    for (let k = N; k > 0; k--) {
      const z = z0 + (z1 - z0) * (k / N);
      s.lineTo(z, plateY(z));
    }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 4 });
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
    g.translate(0.006, 0, 0);
    g.computeVertexNormals();
    return g;
  };
  sk.add(new THREE.Mesh(keelShape(0.42, -0.02, true), boneMat));
  // あばら骨（背骨から胸骨のふちへ）
  for (const z of [0.27, 0.21, 0.15, 0.09, 0.03, -0.03]) {
    for (const s of [1, -1]) {
      const pts = [V(s * 0.025, 0.25, z), V(s * 0.15, 0.17, z - 0.01), V(s * 0.21, 0.02, z - 0.03), V(s * 0.2, -0.12, z - 0.06), V(s * 0.16, plateY(z - 0.09) + 0.07, z - 0.09)];
      sk.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0055, 8, false), ribMat));
    }
  }
  // 叉骨（ウィッシュボーン）と烏口骨・肩甲骨
  const tube = (pts, r, mat = boneMat) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((a) => V(...a))), 40, r, 10, false), mat);
  sk.add(tube([[0.13, 0.16, 0.38], [0.08, 0.0, 0.43], [0.02, -0.1, 0.45], [0, -0.13, 0.45], [-0.02, -0.1, 0.45], [-0.08, 0.0, 0.43], [-0.13, 0.16, 0.38]], 0.007));
  for (const s of [1, -1]) {
    sk.add(tube([[s * 0.12, 0.13, 0.36], [s * 0.09, -0.05, 0.4], [s * 0.06, plateY(0.43) + 0.01, 0.43]], 0.011));
    sk.add(tube([[s * 0.11, 0.22, 0.36], [s * 0.1, 0.25, 0.2], [s * 0.08, 0.265, 0.02]], 0.007));
    // たたんだ翼：上腕骨 → 橈骨と尺骨 → 手根中手骨・指骨
    const elbow = [s * 0.35, 0.115, -0.075], wrist = [s * 0.39, 0.005, 0.21];
    sk.add(tube([[s * 0.13, 0.16, 0.38], [s * 0.31, 0.18, 0.16], elbow], 0.015));
    for (const y of [0.04, 0.082]) sk.add(tube([elbow, [s * 0.39, y, 0.07], wrist], 0.008));
    sk.add(tube([wrist, [s * 0.39, -0.078, -0.025], [s * 0.31, -0.1, -0.26]], 0.009));
    // 脚の骨（大腿骨・すねの骨）
    sk.add(tube([[s * 0.1, 0.2, -0.13], [s * 0.16, 0.0, -0.05], [s * 0.2, -0.22, 0.05]], 0.012));
    sk.add(tube([[s * 0.2, -0.22, 0.05], [s * 0.21, -0.42, 0.0], [s * 0.21, -0.6, -0.04]], 0.01));
  }
  sk.traverse((o) => { o.renderOrder = 1; });
  I.context(sk, { dim: 0.45 });

  // なんこつ（竜骨の後ろ寄りの軟骨）
  I.part(10, new THREE.Mesh(keelShape(-0.02, -0.2, false), new THREE.MeshPhysicalMaterial({
    color: '#dfe9ee', roughness: 0.3, transmission: 0, clearcoat: 0.6, opacity: 0.95, emissive: new THREE.Color('#7fb3d5'), emissiveIntensity: 0,
  })));

  // ささみ：竜骨のすぐわき、胸骨の下（体の外側から見るとむね肉の内側）
  const sasamiTex = tex.muscle('#f0b2a4', '#d6897a', null, 31, [3, 1]);
  for (const s of [1, -1]) {
    const pts = [[0.085, plateY(0.45) - 0.02, 0.45], [0.066, plateY(0.38) - 0.035, 0.38], [0.055, plateY(0.25) - 0.035, 0.25], [0.05, plateY(0.1) - 0.035, 0.1], [0.045, plateY(-0.05) - 0.035, -0.05], [0.04, plateY(-0.13) - 0.03, -0.13]]
      .map(([x, y, z]) => V(x * s, y, z));
    I.part(2, new THREE.Mesh(sweep(pts, profile([[0, 0.008], [0.2, 0.024], [0.5, 0.03], [0.8, 0.022], [1, 0.006]]), { aspect: 1.45, radial: 24, segments: 80 }),
      tissue(sasamiTex, { roughness: 0.42, clearcoat: 0.3 })));
  }
  // むね肉の透かし（ささみがその内側にあることを示す）
  const muneMat = new THREE.MeshStandardMaterial({ color: '#f1a593', transparent: true, opacity: 0.22, roughness: 0.6, depthWrite: false });
  const mune = new THREE.Group();
  for (const s of [1, -1]) {
    const pts = [[0.11, plateY(0.46) - 0.05, 0.46], [0.13, plateY(0.3) - 0.09, 0.3], [0.12, plateY(0.12) - 0.1, 0.12], [0.1, plateY(-0.05) - 0.09, -0.05], [0.07, plateY(-0.16) - 0.07, -0.16]]
      .map(([x, y, z]) => V(x * s, y, z));
    mune.add(new THREE.Mesh(sweep(pts, profile([[0, 0.02], [0.25, 0.065], [0.6, 0.07], [1, 0.02]]), { aspect: 1.25 }), muneMat));
  }
  mune.children.forEach((m) => { m.renderOrder = 3; });
  I.group.add(mune);
  I.onState((st) => {
    mune.visible = st.xray && (!st.dimOthers || st.selected === 2);
    muneMat.opacity = st.selected === 1 ? 0.5 : st.selected === 2 ? 0.16 : 0.22;
  });

  // 肺・腎臓・食道〜腺胃・腸（位置の目安）
  const soft = (color, opacity = 0.35) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, transparent: true, opacity, depthWrite: false });
  for (const s of [1, -1]) {
    I.context(new THREE.Mesh(place(lungGeo(0.1, 0.07, 0.045, s), { pos: [s * 0.09, 0.17, 0.2], rot: [-0.3, 0, 0] }), soft('#ef9fa0')), { dim: 0.5 });
    I.context(new THREE.Mesh(place(deformSphere((p) => V(p.x * 0.03, p.y * 0.02, p.z * 0.1)), { pos: [s * 0.045, 0.215, -0.2] }), soft('#8a3a30', 0.5)), { dim: 0.5 });
  }
  I.context(tubeMesh([[0, 0.45, 0.5], [0.01, 0.27, 0.41], [0.02, 0.1, 0.24], [0.04, -0.06, 0.08], [0.05, -0.17, 0.0]].map((a) => V(...a)), profile([[0, 0.014], [0.7, 0.016], [0.85, 0.024], [1, 0.02]]), soft('#e3b3a3', 0.45)), { dim: 0.5 });
  I.context(tubeMesh(garlandPath({ center: [-0.04, -0.2, -0.28], radius: [0.1, 0.1], loops: 12, amp: 0.025, depth: 0.04, axis: 'x', seed: 3 }), 0.012, soft('#eab7a8', 0.4)), { dim: 0.5 });

  // ハツ
  I.part(20, new THREE.Mesh(place(heartGeo(0.15, 0.064), { pos: [0, -0.1, 0.33], rot: [0.5, 0, 0] }),
    tissue(tex.banded('#8d2232', '#57101a', '#f4e0bd', 0.78, 9), { roughness: 0.38 })));
  // レバー：左右2葉（右がやや大きい）
  const livTex = tex.mottled('#7a2620', '#561813', '#93392f', 21, 2.5);
  for (const [s, k] of [[-1, 1.08], [1, 0.95]]) {
    I.part(21, new THREE.Mesh(place(slabGeo({ w: 0.12 * k, h: 0.085 * k, t: 0.042, lobes: [{ at: -0.6, amp: 0.1 }], notches: [{ at: 2.6, depth: 0.08 }] }),
      { pos: [s * 0.1, -0.17, 0.2], rot: [0.3, 0, s * 0.22] }), tissue(livTex, { roughness: 0.3, clearcoat: 0.7 })));
  }
  // 砂肝：円盤状の厚い筋肉の胃と、白い腱（銀皮）
  I.part(22, new THREE.Mesh(place(lensGeo(0.085, 0.055, { rim: 0.18 }), { pos: [0.05, -0.26, -0.05], rot: [0, 0, 0.2] }),
    tissue(tex.centerPatch('#8a2f2c', '#5a1714', '#d5dde2', 0.3), { roughness: 0.4 })));

  I.finalize();
  I.anchors = { 2: [0.06, plateY(0.2) - 0.035, 0.2], 10: [0.006, keelY(-0.1) + 0.04, -0.1] };

  // むねの断面
  I.section = createSection(geometry, (zc) => {
    const b = bot(zc);
    const pY = plateY(zc);
    return {
      skin: '#f6e9cf', muscle: '#efb7a8', fatLayer: 0.012, marble: 0.04, fatColor: '#fbefe0',
      cavity: { top: 0.22, bottom: pY + 0.012, inset: 0.06, halfW: 0.22, radius: 0.18, color: '#4f3a36' },
      shapes: [
        { id: 1, cx: 0.12, cy: b + 0.09, rx: 0.105, ry: 0.052, rot: -0.42, base: '#f0a898', fat: '#fbe9dc', marbling: 0.03, mirror: true, highlight: '#e69138' },
        { id: 2, cx: 0.042, cy: pY - 0.035, rx: 0.03, ry: 0.022, base: '#e48b7c', fat: '#fbe9dc', marbling: 0.02, mirror: true },
      ],
      bones: [
        { kind: 'rect', x: -0.006, y: b + 0.05, w: 0.012, h: 0.12, r: 0.004 },
        { kind: 'rect', x: -0.16, y: pY, w: 0.32, h: 0.012, r: 0.005 },
      ],
      labels: [
        { text: 'むね', x: -0.18, y: b + 0.1, id: 1 },
        { text: 'ささみ', x: 0.064, y: pY + 0.028, id: 2 },
        { text: '竜骨', x: 0, y: b + 0.025 },
        { text: '体腔（内臓は省略）', x: 0, y: (pY + 0.22) / 2 },
      ],
      fallback(pt) {
        const ax = Math.abs(pt.x);
        if (ax > 0.31) return REGION.js(pt.x, pt.y, zc);
        if (pt.y < pY && pt.y > b && ax > 0.006 && ax < 0.3) return 1;
        return 0;
      },
    };
  });
  return I;
}

export default {
  key: 'chicken', name: '鶏', label: '鶏編', emoji: '🐔', model: 'chicken', noun: '鶏',
  items: ITEMS, groups: GROUPS, region: REGION, skinMask: SKIN_MASK,
  buildInternal,
  home: { pos: [3.85, 0.85, 1.9], target: [0, 0.0, 0] },
  views: {
    1: [1, -0.2, 0.9], 2: [1, -0.4, 0.8], 3: [1, -0.1, -0.5], 4: [1, 0.3, 0.4], 5: [1, 0.1, 0.2], 6: [1, 0.2, -0.6],
    7: [1, 0.4, 0.7], 8: [0.6, 0.4, -1], 9: [1, 0.2, 0.5], 10: [1, -0.6, 0.2], 20: [1, 0.0, 0.7], 21: [1, -0.1, 0.6], 22: [1, -0.3, 0.1],
  },
  section: { label: 'むねの断面', front: 0.28, back: -0.02, init: 0.14, focus: 2, center: -0.12, distance: 2.7 },
  empty: {
    lead: '鶏を回して、気になる場所を<strong>タップ</strong>してみましょう。',
    body: '羽毛におおわれた外形の上に、お店の部位のおおまかな位置を重ねています。',
    hint: 'ささみ・なんこつ・内臓は体の<strong>内側</strong>にあります。選ぶと透かして見られます。',
  },
  credit: 'White Hen（Mint, <a href="https://mint.gg/free-3d-models/white-hen" target="_blank" rel="noopener">mint.gg</a>）CC0 1.0。羽毛のある生体の外形なので、精肉の形より丸く大きく見えます。',
  sources: [
    { title: '公益財団法人日本食肉消費総合センター「部位別料理 -鶏-」', url: 'https://www.jmi.or.jp/recipe/apart/cooking_apart3.html' },
    { title: 'ジョージア大学「家禽の解剖」英語・実物写真（PDF）', url: 'https://poultry.caes.uga.edu/content/dam/caes-subsite/poultry/documents/poultry-nutritionists-tool-kit/poultry-anatomy-lab-review.pdf' },
  ],
};
