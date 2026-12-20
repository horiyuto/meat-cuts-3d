import * as THREE from 'three';
import { V, sweep, profile, tex, tissue } from '../core/util.js';
import { compileRegion } from '../core/region.js';
import { buildMammalSkeleton } from '../core/skeleton.js';
import {
  place, heartGeo, lobeFanGeo, beanKidneyGeo, tongueGeo, garlandPath, spiralConePath, diaphragmGeos, lungGeo, tubeMesh,
} from '../core/organs.js';
import { createInternal } from '../core/internal.js';
import { createSection } from '../core/section.js';

// 豚（モデル座標：+Z=頭, +Y=上, +X=豚の左側）
const ITEMS = [
  {
    id: 1, key: 'shoulderloin', name: 'かたロース', kana: 'かたろーす', color: '#e69138',
    where: '肩の背中側。首の付け根から、ロースの手前まで。',
    feature: '赤身の中に脂が網の目のように入り、コクのある濃い味。きめはやや粗めです。',
    dishes: ['しょうが焼き', 'とんかつ', '焼き豚', 'カレー'],
    tip: '赤身と脂の境にある筋を切ってから焼くと、縮みにくくなります。',
    alias: '英名：ショルダーバット（ボストンバット）', tender: 3, fat: 4,
  },
  {
    id: 2, key: 'shoulder', name: 'かた', kana: 'かた（うで）', color: '#6aa84f',
    where: '前脚の付け根から上腕のあたり。かたロースの下側です。',
    feature: 'よく動かす部分なので肉の色がやや濃く、きめは粗めでかため。脂は少しあります。',
    dishes: ['シチュー', 'ポークビーンズ', '豚汁', 'カレー'],
    tip: '薄切りか角切りにして、じっくり煮込むとよい味が出ます。',
    alias: '関西名：うで／英名：ピクニックショルダー', tender: 2, fat: 2,
  },
  {
    id: 3, key: 'loin', name: 'ロース', kana: 'ろーす', color: '#f1c232', section: true,
    where: '背中の中央から腰まで、背骨の両わき。',
    feature: 'きめが細かく、適度な脂がのった上質な部位。外側の脂身にうま味があります。',
    dishes: ['とんかつ', 'ポークソテー', 'しょうが焼き', 'しゃぶしゃぶ'],
    tip: '脂を取りすぎないのがコツ。ロースハムの原料にもなります。',
    alias: '英名：ロイン', tender: 4, fat: 3,
  },
  {
    id: 7, key: 'tenderloin', name: 'ヒレ', kana: 'ひれ（ヘレ）', color: '#c1121f', internal: true, section: true,
    where: 'ロースの内側。腰の背骨（腰椎）の下に、左右1本ずつ沿う細長い筋肉。外からは見えません。',
    feature: '豚肉でいちばんきめが細かくやわらか。脂肪が少なく、ビタミンB1が豊富です。',
    dishes: ['ヒレカツ', 'ソテー', 'ロースト'],
    tip: 'あっさりしているので油を使う料理と好相性。加熱しすぎるとパサつきます。',
    alias: '関西名：ヘレ／英名：テンダーロイン', tender: 5, fat: 1,
  },
  {
    id: 4, key: 'belly', name: 'ばら', kana: 'ばら（三枚肉）', color: '#3d85c6', section: true,
    where: 'あばら骨のまわりからお腹にかけての、体の側面〜下側。',
    feature: '赤身と脂が交互に3層ほど重なる「三枚肉」。濃厚な味で、骨付きはスペアリブ。',
    dishes: ['角煮', '豚汁', '焼肉', 'ベーコン'],
    tip: '脂のうま味を生かすなら煮込み、カリッと焼くなら薄切りで。',
    alias: '英名：ベリー／骨付き：スペアリブ', tender: 3, fat: 5,
  },
  {
    id: 5, key: 'ham', name: 'もも', kana: 'もも（うちもも・しんたま）', color: '#45818e',
    where: '後ろ脚の付け根の、内側から前側にかけての大きなかたまり。',
    feature: '脂肪が少なく、きめの細かい赤身。ビタミンB1はヒレに次いで多い部位です。',
    dishes: ['ローストポーク', '焼き豚', 'とんかつ', 'ポークステーキ'],
    tip: 'ボンレスハムはこの部分から作られます。',
    alias: '英名：ハム（インサイド）', tender: 3, fat: 1,
  },
  {
    id: 6, key: 'outsideham', name: 'そともも', kana: 'そともも', color: '#a64d79',
    where: 'お尻に近い、ももの外側と後ろ側。牛でいうランプとそとももにあたります。',
    feature: 'よく動く部分で、色の濃いところはきめがやや粗い。ほとんどの豚肉料理に使えます。',
    dishes: ['焼き豚', '煮込み', '炒め物', 'こま切れ料理'],
    tip: '色の濃い部分は薄切りにするか、煮込みに向きます。',
    alias: '英名：アウトサイドハム', tender: 2, fat: 2,
  },
  {
    id: 8, key: 'trotter', name: 'トンソク', kana: 'とんそく（足）', color: '#b45f06',
    where: '前脚・後ろ脚の足首から先。',
    feature: 'コラーゲンなどのたんぱく質が多く、長く煮るとゼラチン質になってぷるぷるに。骨とつめ以外は食べられます。',
    dishes: ['煮込み', '足てびち（沖縄）', '焼きとんそく'],
    tip: 'ゆでて売られていることが多いので、熱湯でアク抜きしてから使います。',
    alias: '英名：トロッター', tender: 2, fat: 3,
  },
  {
    id: 9, key: 'jowl', name: 'カシラ', kana: 'かしら（頭の肉）', color: '#8e7cc3',
    where: '頭のほほからこめかみにかけての肉。',
    feature: 'よく動かす筋肉なので弾力があり、うま味が濃い。脂は控えめです。',
    dishes: ['焼きとん（串焼き）', '炒め物', '煮込み'],
    tip: '細かく切って炒めたり、串に刺して焼くのが定番です。',
    alias: '別名：ツラミ（ほほ）', tender: 2, fat: 2,
  },
  // ---- 内臓（ホルモン） ----
  {
    id: 20, key: 'tongue', name: 'タン', kana: 'たん（舌）', color: '#d87a7a', internal: true, offal: true,
    where: '口の中の舌。',
    feature: '根元のほうは脂が多くやわらか。食肉よりもビタミンや鉄を多く含みます。',
    dishes: ['塩焼き', 'から揚げ', '煮込み'],
    tip: '表面の皮は食用に向かないので、取り除いてから使います。',
    alias: '英名：タン', tender: 3, fat: 3,
  },
  {
    id: 21, key: 'heart', name: 'ハツ', kana: 'はつ（心臓）', color: '#b3263a', internal: true, offal: true,
    where: '胸の中央、前脚の間あたり。左右の肺にはさまれています。',
    feature: '筋線維が細かく密で、独特の歯ざわり。ややかためで、味はあっさり。',
    dishes: ['焼きとん', '網焼き', '炒め物', 'みそ煮'],
    tip: '血抜きをしっかりしてから調理します。',
    alias: '英名：ハート', tender: 2, fat: 1,
  },
  {
    id: 22, key: 'skirt', name: 'ハラミ', kana: 'はらみ（横隔膜）', color: '#c0392b', internal: true, offal: true,
    where: '胸とお腹を仕切るドーム状の横隔膜の、まわりの筋肉の部分。',
    feature: '内臓ですが赤身肉に近い味わい。やわらかく、ほどよい脂。',
    dishes: ['焼きとん', '炒め物', '焼肉'],
    tip: '牛よりも小さく、1頭からとれる量はわずかです。',
    alias: '英名：スカート', tender: 4, fat: 3,
  },
  {
    id: 23, key: 'liver', name: 'レバー', kana: 'ればー（肝臓）', color: '#7a2a22', internal: true, offal: true,
    where: 'お腹の前方、横隔膜のすぐ後ろ。豚の肝臓は深い切れ込みでいくつもの葉に分かれています。',
    feature: '鉄やビタミンAが豊富。きめ細かく、独特のコクがあります。',
    dishes: ['レバニラ炒め', 'から揚げ', 'レバーペースト'],
    tip: '豚肉と内臓は生食用の販売・提供が禁止されています。中心まで十分に加熱を。',
    alias: '英名：リバー', tender: 3, fat: 1,
  },
  {
    id: 24, key: 'stomach', name: 'ガツ', kana: 'がつ（胃）', color: '#d9a07a', internal: true, offal: true,
    where: 'お腹の前方の左側。レバーのすぐ後ろで、J字に曲がった袋の形です。',
    feature: '臭みが少なく、内臓が苦手な人でも食べやすい。コリッとした歯ざわり。',
    dishes: ['もつ焼き', 'ガツ刺し（ボイル）', '酢の物', '煮込み'],
    tip: '生のものは塩でよくもんでから、香味野菜と一緒にゆでます。',
    alias: '英名：ストマック', tender: 2, fat: 1,
  },
  {
    id: 25, key: 'smallintestine', name: 'ヒモ', kana: 'ひも（小腸）', color: '#e7a2a0', internal: true, offal: true,
    where: 'お腹の右側後方に、細く長く折りたたまれている小腸。',
    feature: '脂が多くつき、やわらか。大腸といっしょに「モツ」として売られます。',
    dishes: ['もつ煮込み', '串焼き'],
    tip: '下ゆでしてから、ぬるま湯につけてアクをていねいに除きます。',
    alias: '英名：スモールインテスティン', tender: 3, fat: 4,
  },
  {
    id: 26, key: 'largeintestine', name: 'ダイチョウ', kana: 'だいちょう（大腸）', color: '#b2675e', internal: true, offal: true,
    where: '大腸。豚の結腸はお腹の左側で、円すい形のらせん（らせん結腸）を描いています。',
    feature: '脂がつき、やわらかく、うま味があります。焼きとん屋では「シロ」とも。',
    dishes: ['もつ煮込み', 'みそ煮', '焼きとん'],
    tip: 'にんじん・ねぎ・こんにゃくと一緒のみそ煮込みが定番です。',
    alias: '別名：シロ', tender: 3, fat: 4,
  },
  {
    id: 27, key: 'rectum', name: 'テッポウ', kana: 'てっぽう（直腸）', color: '#9c4a3c', internal: true, offal: true,
    where: '大腸のいちばん最後、お尻の手前の直腸。背骨の下をまっすぐ通ります。',
    feature: '肉厚で弾力のある歯ごたえ。脂もほどよくあります。',
    dishes: ['焼きとん', '煮込み'],
    tip: '開いた形が鉄砲の筒に似ていることが名前の由来とされます。',
    alias: '別名：テッポウ（直腸）', tender: 2, fat: 3,
  },
  {
    id: 28, key: 'kidney', name: 'マメ', kana: 'まめ（腎臓）', color: '#8e3b2f', internal: true, offal: true,
    where: '腰の背骨の下、背中側の左右に同じ高さで並びます。そら豆の形をしています。',
    feature: '脂肪が少なく、低エネルギー。独特の歯ざわり。',
    dishes: ['炒め物', '煮込み', 'あえ物'],
    tip: '表面の膜を除いて半分に切り、白い筋をていねいに取ると臭みが気になりません。',
    alias: '英名：キドニー', tender: 3, fat: 1,
  },
];

const GROUPS = [
  { name: '頭・肩', ids: [9, 1, 2] },
  { name: '背・腹', ids: [3, 7, 4] },
  { name: 'もも・足', ids: [5, 6, 8] },
  { name: '舌・胸', ids: [20, 21, 22] },
  { name: '肝・胃・腎', ids: [23, 24, 28] },
  { name: '腸', ids: [25, 26, 27] },
];

const REGION = compileRegion(`
  if (z > 0.47 - (y - 0.3) * 0.1) {
    if (z < 0.76 && y > -0.03 && y < 0.33 && ax > 0.09 && ax < 0.32) return 9;
    return 0;
  }
  if (z < -0.8 && y > 0.36 && ax < 0.08) return 0;
  if (y < -0.47) return 8;
  if (z > -0.08 && z < 0.4 && y < -0.2) return 2;
  if (z < -0.5 && y < -0.2) { if (ax < 0.17) return 5; return z < -0.74 ? 6 : 5; }
  if (z > 0.06) return y > 0.36 - (z - 0.06) * 0.15 ? 1 : 2;
  if (z < -0.52 + (y - 0.3) * 0.08) {
    if (y > 0.3) return 6;
    if (z < -0.76) return 6;
    return 5;
  }
  if (y > 0.34) return 3;
  return 4;
`);

const SPINE = [
  [0.5, 0.38], [0.42, 0.42], [0.32, 0.47], [0.2, 0.49], [0.0, 0.495], [-0.2, 0.49], [-0.4, 0.48],
  [-0.6, 0.47], [-0.72, 0.44], [-0.82, 0.4], [-0.9, 0.38],
];

function buildInternal(geometry) {
  const I = createInternal();
  const sk = buildMammalSkeleton(geometry, {
    spine: SPINE,
    segments: [
      { kind: 'cervical', z0: 0.5, z1: 0.33, n: 7 },
      { kind: 'thoracic', z0: 0.33, z1: -0.24, n: 14 },
      { kind: 'lumbar', z0: -0.24, z1: -0.58, n: 6 },
      { kind: 'sacrum', z0: -0.58, z1: -0.74, n: 1 },
      { kind: 'caudal', z0: -0.74, z1: -0.9, n: 4 },
    ],
    vertebraRadius: 0.028, neckGap: 0.12, backGap: 0.05, ribFloor: -0.2,
    ribDrop: (i) => (i < 7 ? 0 : (i - 6) * 0.035),
  });
  I.context(sk.group, { dim: 0.45 });

  // ヒレ
  const hireTex = tex.muscle('#c7645a', '#8a3a33', '#f1dccb', 17, [3, 1]);
  const hireR = profile([[0, 0.008], [0.15, 0.017], [0.4, 0.027], [0.7, 0.031], [0.9, 0.025], [1, 0.012]]);
  for (const s of [1, -1]) {
    const pts = [[0.034, 0.428, -0.2], [0.04, 0.42, -0.3], [0.048, 0.412, -0.4], [0.056, 0.402, -0.5], [0.068, 0.382, -0.59], [0.085, 0.34, -0.66]]
      .map(([x, y, z]) => V(x * s, y, z));
    I.part(7, new THREE.Mesh(sweep(pts, hireR, { aspect: 1.2, wobble: 0.04, radial: 28, segments: 90 }), tissue(hireTex, { clearcoat: 0.25, roughness: 0.45 })));
  }
  // ロース芯の透かし
  const loinMat = new THREE.MeshStandardMaterial({ color: '#f1c232', transparent: true, opacity: 0.28, roughness: 0.6, depthWrite: false });
  const loin = new THREE.Group();
  for (const s of [1, -1]) {
    const pts = [[0.07, 0.56, 0.12], [0.08, 0.56, -0.1], [0.085, 0.555, -0.3], [0.085, 0.55, -0.5], [0.08, 0.545, -0.58]].map(([x, y, z]) => V(x * s, y, z));
    loin.add(new THREE.Mesh(sweep(pts, (t) => 0.05 * (0.35 + 0.65 * Math.sin(Math.PI * t) ** 0.4), { aspect: 1.5 }), loinMat));
  }
  loin.children.forEach((m) => { m.renderOrder = 3; });
  I.group.add(loin);
  I.onState((st) => { loin.visible = st.xray && !st.dimOthers; loinMat.opacity = st.selected === 3 ? 0.55 : 0.26; });

  const lungMat = () => new THREE.MeshStandardMaterial({ color: '#efb0ae', roughness: 0.7, transparent: true, opacity: 0.32, depthWrite: false });
  for (const s of [1, -1]) I.context(new THREE.Mesh(place(lungGeo(0.17, 0.14, 0.1, s), { pos: [s * 0.13, 0.3, 0.14], rot: [-0.2, 0, 0] }), lungMat()), { dim: 0.5 });

  // タン
  I.part(20, new THREE.Mesh(place(tongueGeo(0.26, 0.05, 0.03), { pos: [0, 0.06, 0.755], rot: [-0.07, 0, 0] }),
    tissue(tex.papillae('#d29690', '#f0ccc5', 2400, 2, 10, [2, 3]), { roughness: 0.5 })));
  // ハツ
  I.part(21, new THREE.Mesh(place(heartGeo(0.2, 0.085), { pos: [0.02, 0.09, 0.2], rot: [0.15, 0, 0.12] }),
    tissue(tex.banded('#962838', '#5e1420', '#f5e6cf', 0.8, 6), { roughness: 0.38 })));
  // 横隔膜
  const dia = diaphragmGeos({ halfW: 0.31, yTop: 0.43, yBot: -0.2, zTop: -0.2, zBot: 0.06, bulge: 0.15, split: 0.55, thick: 0.013 });
  I.part(22, new THREE.Mesh(dia.muscle, tissue(tex.muscle('#b84a46', '#7a2424', '#f1dccb', 22, [6, 1]), { roughness: 0.5, side: THREE.DoubleSide })));
  I.context(new THREE.Mesh(dia.tendon, new THREE.MeshStandardMaterial({ color: '#ebe6de', roughness: 0.45, transparent: true, opacity: 0.75, side: THREE.DoubleSide })), { dim: 0.4 });
  // レバー：深く分かれた葉が扇状に並ぶ
  const liver = lobeFanGeo([
    { len: 0.2, thick: 0.075, width: 0.03, angle: 0, roll: Math.PI - 1.1, offset: [-0.02, 0, 0] },
    { len: 0.25, thick: 0.08, width: 0.032, angle: 0.05, roll: Math.PI - 0.42 },
    { len: 0.25, thick: 0.08, width: 0.032, angle: -0.05, roll: Math.PI + 0.32 },
    { len: 0.21, thick: 0.075, width: 0.03, angle: 0, roll: Math.PI + 1.0, offset: [0.02, 0, 0] },
    { len: 0.1, thick: 0.04, width: 0.025, angle: 0.3, roll: Math.PI * 0.5, offset: [0, 0.01, -0.03] },
  ]);
  liver.computeVertexNormals();
  I.part(23, new THREE.Mesh(place(liver, { pos: [-0.02, 0.21, -0.1], rot: [-0.45, 0, 0] }),
    tissue(tex.mottled('#5e1a18', '#3e0f0e', '#7a2c28', 23, 4.5), { roughness: 0.3, clearcoat: 0.7 })));
  // ガツ（胃）：左側、J字
  const stom = [[0.15, 0.3, -0.13], [0.2, 0.17, -0.18], [0.17, 0.02, -0.21], [0.07, -0.07, -0.21], [-0.06, -0.05, -0.18], [-0.13, 0.04, -0.14]].map((a) => V(...a));
  I.part(24, new THREE.Mesh(sweep(stom, profile([[0, 0.045], [0.15, 0.09], [0.45, 0.085], [0.78, 0.05], [1, 0.028]]), { radial: 28, segments: 90 }),
    tissue(tex.muscle('#d8a596', '#b77d6e', '#f2dccb', 24, [2, 1]), { roughness: 0.42 })));
  // ダイチョウ：円すい形のらせん結腸（左側）
  const liTex = tex.stripes('#d2958a', '#f2dcc6', 16, 0.45, 6, [30, 1], true);
  I.part(26, tubeMesh(spiralConePath({ base: [0.08, 0.2, -0.43], apex: [0.2, -0.12, -0.45], rBase: 0.12, turns: 3 }), 0.016, tissue(liTex, { roughness: 0.42 })));
  // ヒモ（小腸）：右側後方
  const siTex = tex.stripes('#ebbcae', '#f7e6cf', 18, 0.5, 4, [40, 1], true);
  I.part(25, tubeMesh(garlandPath({ center: [-0.15, -0.04, -0.42], radius: [0.12, 0.1], loops: 14, amp: 0.03, depth: 0.03, axis: 'x', seed: 9 }), 0.013, tissue(siTex, { roughness: 0.4 })));
  // テッポウ（直腸）
  const rect = [[0.04, 0.3, -0.52], [0.02, 0.35, -0.64], [0.005, 0.37, -0.76], [0, 0.37, -0.86]].map((a) => V(...a));
  I.part(27, tubeMesh(rect, profile([[0, 0.02], [0.5, 0.026], [1, 0.022]]), tissue(tex.stripes('#b86a5c', '#e9c9b4', 12, 0.4, 3, [8, 1], true), { roughness: 0.4 })));
  // マメ（腎臓）：左右同じ高さ
  const kTex = tex.mottled('#6b2420', '#4e1714', '#86382f', 28, 1.6);
  I.part(28, new THREE.Mesh(place(beanKidneyGeo(0.12, 0.034, 0.03), { pos: [0.125, 0.37, -0.36], rot: [Math.PI / 2, 0, 0] }), tissue(kTex, { roughness: 0.28, clearcoat: 0.8 })));
  I.part(28, new THREE.Mesh(place(beanKidneyGeo(0.12, 0.034, 0.03), { pos: [-0.125, 0.37, -0.34], rot: [Math.PI / 2, Math.PI, 0] }), tissue(kTex.clone(), { roughness: 0.28, clearcoat: 0.8 })));

  I.finalize();
  I.anchors = { 7: [0.058, 0.41, -0.42], 22: [0.24, 0.12, 0.0], 28: [0.125, 0.37, -0.35] };
  I.targets = { 23: [-0.09, 0.066, -0.035], 24: [0.21, 0.17, -0.18], 25: [-0.166, -0.04, -0.3], 26: [0.2, 0.1, -0.44] };

  I.section = createSection(geometry, (zc, info) => {
    const sp = sk.spinePoint(zc).p;
    const top = sk.topY(zc);
    const lY = sp.y + 0.075, lX = 0.088, hY = sp.y - 0.062, hX = 0.05 + Math.max(0, -0.42 - zc) * 0.08;
    const cavTop = sp.y - 0.09;
    return {
      skin: '#f6ebe0', muscle: '#d58a7e', fatLayer: 0.03, marble: 0.12, fatColor: '#f7ede0',
      cavity: { top: cavTop, inset: 0.07, color: '#4f3a36' },
      band: { id: 4, top: sp.y - 0.15, color: '#3d85c6' },
      shapes: [
        { id: 3, cx: lX, cy: lY, rx: 0.078, ry: 0.05, base: '#de9184', fat: '#f8ecdd', marbling: 0.1, mirror: true, highlight: '#f1c232' },
        { id: 7, cx: hX, cy: hY, rx: 0.037, ry: 0.03, base: '#c45b52', fat: '#f3ddcd', marbling: 0.05, mirror: true },
      ],
      bones: [
        { kind: 'rect', x: -0.006, y: sp.y, w: 0.012, h: Math.max(0.03, top - 0.07 - sp.y) },
        { kind: 'rect', x: -0.09, y: sp.y + 0.003, w: 0.18, h: 0.01, r: 0.005 },
        { kind: 'ellipse', x: 0, y: sp.y, rx: 0.028, ry: 0.027 },
      ],
      labels: [
        { text: 'ロース', x: -lX, y: lY + 0.075, id: 3 },
        { text: 'ヒレ', x: hX + 0.08, y: hY - 0.025, id: 7 },
        { text: '背骨（腰椎）', x: 0, y: sp.y + 0.004 },
        { text: '腹腔（内臓は省略）', x: 0, y: (cavTop + info.minY) / 2 },
        { text: 'ばら', x: info.maxX - 0.04, y: info.minY + 0.12, id: 4 },
      ],
      fallback(pt) {
        const ax = Math.abs(pt.x);
        if (ax < 0.03 && pt.y > sp.y - 0.03) return 0;
        if (pt.y > sp.y - 0.03) return 3;
        if (pt.y < cavTop && ax < info.maxX - 0.07 && pt.y > info.minY + 0.07) return 0;
        return 4;
      },
    };
  });
  return I;
}

export default {
  key: 'pork', name: '豚', label: '豚編', emoji: '🐖', model: 'pork', noun: '豚',
  items: ITEMS, groups: GROUPS, region: REGION,
  buildInternal,
  home: { pos: [3.2, 1.0, 1.4], target: [0, 0.0, 0] },
  views: {
    1: [1, 0.9, 0.6], 2: [1, 0.1, 0.6], 3: [1, 1.0, -0.1], 4: [1, -0.25, -0.05], 5: [0.9, 0.1, -0.8], 6: [0.7, 0.5, -1],
    7: [1, 0.12, 0.3], 8: [1, -0.2, 0.3], 9: [1, 0.3, 0.9], 20: [1, 0.25, 0.7], 22: [1, 0.2, 0.6],
  },
  section: { label: '腰の断面', front: -0.23, back: -0.53, init: -0.4, focus: 7, center: 0.19, distance: 2.25 },
  empty: {
    lead: '豚を回して、気になる場所を<strong>タップ</strong>してみましょう。',
    body: '豚肉は小売の基準で7つの部位に分けられます。足や頭の肉、ホルモンも一覧から選べます。',
    hint: 'ヒレやホルモン（内臓）は体の<strong>内側</strong>にあります。選ぶと透かして見られます。',
  },
  credit: 'White Pig（Mint, <a href="https://mint.gg/free-3d-models/white-pig" target="_blank" rel="noopener">mint.gg</a>）CC0 1.0。',
  sources: [
    { title: '公益財団法人日本食肉流通センター「豚肉の部位」', url: 'https://www.piif.jmtc.or.jp/butabui/' },
    { title: '公益財団法人日本食肉消費総合センター「部位別料理 -豚-」', url: 'https://www.jmi.or.jp/recipe/apart/cooking_apart2.html' },
  ],
};
