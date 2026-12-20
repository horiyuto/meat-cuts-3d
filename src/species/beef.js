import * as THREE from 'three';
import { V, sweep, profile, tex, tissue, smoothSeams, smooth } from '../core/util.js';
import { compileRegion } from '../core/region.js';
import { buildMammalSkeleton } from '../core/skeleton.js';
import {
  place, heartGeo, slabGeo, lobulatedKidneyGeo, tongueGeo, rumenGeo, lensGeo, garlandPath, spiralDiskPath, diaphragmGeos, lungGeo, tubeMesh,
} from '../core/organs.js';
import { createInternal } from '../core/internal.js';
import { createSection } from '../core/section.js';

// 牛（モデル座標：+Z=頭, +Y=上, +X=牛の左側）
const ITEMS = [
  {
    id: 1, key: 'neck', name: 'ネック', kana: 'ねっく', color: '#8e7cc3',
    where: '頭のすぐ後ろ、首の部分。',
    feature: 'よく動かす首の筋肉で、赤身が多くかため。脂は少なめですが、うま味（エキス分）はしっかり。',
    dishes: ['煮込み', 'カレー', 'ひき肉料理', 'こま切れ炒め'],
    tip: '細かく切るか、じっくり煮るとおいしさが出ます。',
    alias: '輸入名：ネック／チャックの一部', tender: 1, fat: 2,
  },
  {
    id: 2, key: 'chuckroll', name: 'かたロース', kana: 'かたろーす', color: '#e69138',
    where: '首の付け根から背中の前半。背中側のロースのいちばん前。',
    feature: '筋はやや多めですが、脂がほどよく入り風味が豊か。',
    dishes: ['すき焼き', 'しゃぶしゃぶ', '焼肉'],
    tip: 'ステーキにするなら筋切りをていねいに。',
    alias: '関西名：くらした／輸入名：チャックロール', tender: 3, fat: 4,
  },
  {
    id: 3, key: 'clod', name: 'かた', kana: 'かた（うで）', color: '#6aa84f',
    where: '前脚の付け根から肩甲骨のまわり。いわゆる「うで」。',
    feature: 'よく動かすので、ややかための赤身。脂は少なく、ゼラチン質とエキス分が多い。',
    dishes: ['シチュー', 'カレー', 'スープ', '煮込み'],
    tip: 'だしがよく出るので、スープのベースにも向きます。',
    alias: '関西名：うで／輸入名：ショルダークロッド', tender: 2, fat: 2,
  },
  {
    id: 4, key: 'brisket', name: 'かたばら', kana: 'かたばら', color: '#c27ba0',
    where: '前脚の間から胸の下側。あばら骨の前半を覆う「ばら」。',
    feature: '赤身と脂が層になったばら肉。きめは粗くややかためで、煮込むとコクが出ます。',
    dishes: ['煮込み', '肉じゃが', 'カルビ焼き'],
    tip: '薄切りなら焼肉、かたまりならコトコト煮込みに。',
    alias: '関西名：うでばら／輸入名：ブリスケット', tender: 2, fat: 4,
  },
  {
    id: 5, key: 'ribroast', name: 'リブロース', kana: 'りぶろーす', color: '#f1c232',
    where: '背中の中央、あばら骨の上。かたロースとサーロインの間。',
    feature: '霜降りになりやすく、きめが細かい。肉そのものの味を楽しむ部位。',
    dishes: ['ステーキ', 'すき焼き', 'ローストビーフ', 'しゃぶしゃぶ'],
    tip: '断面の真ん中の丸い赤身が「リブアイ（ロース芯）」。',
    alias: '関西名：ロース／輸入名：キューブロール（リブアイ）', tender: 4, fat: 5,
  },
  {
    id: 6, key: 'sirloin', name: 'サーロイン', kana: 'さーろいん', color: '#e06666', section: true,
    where: '背中の後半、腰の上。リブロースとランプの間で、背骨の両わきにあります。',
    feature: 'きめが細かくやわらかい、最上級とされる部位。脂の甘みと赤身のバランスがよい。',
    dishes: ['ステーキ', 'ローストビーフ', 'しゃぶしゃぶ', 'すき焼き'],
    tip: '1cm以上の厚切りで焼くと肉汁を閉じ込めやすい。真下（内側）にヒレがあります。',
    alias: '関西名：へれした／輸入名：ストリップロイン', tender: 4, fat: 4,
  },
  {
    id: 11, key: 'tenderloin', name: 'ヒレ', kana: 'ひれ（ヘレ）', color: '#c1121f', internal: true, section: true,
    where: 'サーロインの内側。腰の背骨（腰椎）の下側に、左右1本ずつ沿っている細長い棒状の筋肉。外からは見えません。',
    feature: 'ほとんど動かさない筋肉なので、きめが細かく非常にやわらか。脂肪が少なく、1頭からとれる量も少ない貴重な部位。',
    dishes: ['ステーキ', 'ビーフカツ', 'ローストビーフ'],
    tip: '骨付きのままサーロインと一緒に切ると「Tボーン」になります。腰の断面で、骨を挟んだ位置関係を見てみましょう。',
    alias: '関西名：ヘレ／輸入名：テンダーロイン', tender: 5, fat: 1,
  },
  {
    id: 7, key: 'plate', name: 'ともばら', kana: 'ともばら', color: '#3d85c6', section: true,
    where: 'お腹の側面から下側。あばら骨の後半からわき腹にかけての「ばら」。',
    feature: '赤身と脂が層になり、霜降りにもなりやすい。きめは粗いが味は濃厚。',
    dishes: ['カルビ焼き', 'シチュー', '煮込み', '牛丼'],
    tip: 'いわゆる「カルビ」の多くはこのあたりのばら肉です。',
    alias: '輸入名：ショートプレート／ナーベルエンド', tender: 3, fat: 5,
  },
  {
    id: 8, key: 'rump', name: 'ランプ', kana: 'らんぷ（いちぼを含む）', color: '#a64d79',
    where: '腰からお尻の上。サーロインのすぐ後ろ。',
    feature: 'やわらかい赤身で、味に深みがある。どんな料理にも使いやすい。',
    dishes: ['ステーキ', 'ローストビーフ', '焼肉'],
    tip: 'ランプとその後ろの「いちぼ」を合わせて「らんいち」とも呼びます。',
    alias: '関西名：らむ・いちぼ／輸入名：ランプ（サーロインバット）', tender: 4, fat: 2,
  },
  {
    id: 9, key: 'round', name: 'もも', kana: 'もも（うちもも・しんたま・そともも）', color: '#45818e',
    where: '後ろ脚の付け根の大きなかたまり。内側から「うちもも」「しんたま」「そともも」に分かれます。',
    feature: '脂肪の少ない赤身。うちももは牛肉でいちばん脂が少なく、しんたまはきめ細かくやわらか、そとももはややかため。',
    dishes: ['ローストビーフ', '焼肉', 'ビーフカツ', '炒め物', '煮込み'],
    tip: 'かたまりのままローストビーフにするとしっとり仕上がります。',
    alias: '関西名：うちひら・まる・そとひら／輸入名：トップサイド ほか', tender: 3, fat: 1,
  },
  {
    id: 10, key: 'shank', name: 'すね', kana: 'すね（まえずね・ともずね）', color: '#b45f06',
    where: '前脚と後ろ脚の、ひざより上〜付け根の少し下にあたる部分。',
    feature: '筋が多くかたいが、長時間煮るとコラーゲンが溶けてやわらかくなる。だしもよく出る。',
    dishes: ['ポトフ', 'シチュー', 'カレー', 'スープ'],
    tip: '圧力鍋を使うと短時間でほろほろに。',
    alias: '関西名：ちまき／輸入名：シャンク・シン', tender: 1, fat: 1,
  },
  {
    id: 12, key: 'oxtail', name: 'テール', kana: 'てーる（尾）', color: '#7f6000',
    where: 'お尻から垂れ下がる尾。骨（尾椎）のまわりに肉とゼラチン質がつきます。',
    feature: '骨付きでコラーゲンが多く、じっくり煮るとほろりとやわらかく、濃いだしが出ます。',
    dishes: ['テールスープ', 'テールシチュー', 'おでん'],
    tip: '節ごとに切って売られています。下ゆでして脂とアクを除くとすっきり。',
    alias: '英名：オックステール', tender: 2, fat: 3,
  },
  // ---- 内臓（ホルモン） ----
  {
    id: 20, key: 'tongue', name: 'タン', kana: 'たん（舌）', color: '#d87a7a', internal: true, offal: true,
    where: '口の中の舌。根元は太く、先へ向かって細くなります。',
    feature: '根元（タンモト）は脂がのってやわらかく、先（タンサキ）は締まってかため。独特の歯ごたえがあります。',
    dishes: ['塩タン焼き', 'タンシチュー', '煮込み'],
    tip: '皮をむいてから使います。厚切りは根元、薄切りや煮込みは先のほうが向きます。',
    alias: '英名：タン', tender: 3, fat: 3,
  },
  {
    id: 21, key: 'heart', name: 'ハツ', kana: 'はつ（心臓）', color: '#b3263a', internal: true, offal: true,
    where: '胸の中、前脚のつけ根の間あたり。左右の肺にはさまれ、先（心尖）がやや左下を向きます。',
    feature: '筋線維が細かく密で、コリッとした歯ざわり。脂肪は少なく、味はあっさり。',
    dishes: ['焼肉', '串焼き', '炒め物'],
    tip: '血のかたまりや筋を取り、薄切りにすると食べやすい。',
    alias: '別名：ハート・こころ', tender: 2, fat: 1,
  },
  {
    id: 22, key: 'skirt', name: 'ハラミ', kana: 'はらみ（横隔膜）', color: '#c0392b', internal: true, offal: true,
    where: '胸とお腹を仕切るドーム状の横隔膜のうち、あばら骨側のまわりの筋肉。中央の白い部分は腱です。',
    feature: '内臓に分類されますが、見た目も味も赤身肉に近い。やわらかく、ほどよく脂がのります。',
    dishes: ['焼肉', 'ステーキ', '炒め物'],
    tip: '表面の薄い膜（スジ）を除くと、よりやわらかくなります。',
    alias: '英名：アウトサイドスカート', tender: 4, fat: 3,
  },
  {
    id: 23, key: 'hanging', name: 'サガリ', kana: 'さがり（横隔膜の脚）', color: '#e05a47', internal: true, offal: true,
    where: '横隔膜のうち、背骨（腰椎）の下に向かって垂れ下がるように伸びる太い部分（横隔膜の脚）。',
    feature: 'ハラミより厚みがあり、脂は控えめ。やわらかく、肉らしい味わい。',
    dishes: ['焼肉', 'ステーキ', '串焼き'],
    tip: 'ハラミとまとめて売られることもあります。',
    alias: '英名：ハンギングテンダー', tender: 4, fat: 2,
  },
  {
    id: 24, key: 'liver', name: 'レバー', kana: 'れば（肝臓）', color: '#7a2a22', internal: true, offal: true,
    where: 'お腹の右前方。横隔膜のすぐ後ろに張りつくようにある、大きな臓器。',
    feature: 'ビタミンAや鉄が豊富。なめらかな食感で、独特の風味があります。',
    dishes: ['レバニラ炒め', '揚げ物', '煮込み'],
    tip: '牛レバーは生食用の販売・提供が禁止されています。中心まで十分に加熱を。',
    alias: '英名：リバー', tender: 3, fat: 1,
  },
  {
    id: 25, key: 'rumen', name: 'ミノ', kana: 'みの（第一胃・瘤胃）', color: '#d9b26f', internal: true, offal: true,
    where: '4つある胃の1番目で、いちばん大きな胃。お腹の左側をほとんど占めています。',
    feature: '厚みがあり、白くてコリコリとした弾力のある歯ごたえ。特に肉厚な部分は「上ミノ」。',
    dishes: ['焼肉', '炒め物', '煮込み'],
    tip: '細かく切り込みを入れると、かみ切りやすくなります。',
    alias: '名前の由来：開いた形が蓑（みの）に似ている', tender: 2, fat: 1,
  },
  {
    id: 26, key: 'reticulum', name: 'ハチノス', kana: 'はちのす（第二胃・網胃）', color: '#e8c39e', internal: true, offal: true,
    where: '2番目の胃。第一胃のいちばん前で、横隔膜をはさんで心臓のすぐ後ろ（下寄り）にあります。',
    feature: '内側が蜂の巣のような六角形のひだ。やわらかく、味がよくしみ込みます。',
    dishes: ['トリッパの煮込み', '中華風の煮物', 'あえ物'],
    tip: '下ゆでしたものが多く売られています。トマト煮込みの定番。※模型の表面の模様は内側のひだを示したもの',
    alias: '英名：ハニカムトライプ', tender: 3, fat: 1,
  },
  {
    id: 27, key: 'omasum', name: 'センマイ', kana: 'せんまい（第三胃・葉胃）', color: '#8a8378', internal: true, offal: true,
    where: '3番目の胃。お腹の右側、あばら骨の内側。丸い袋状で、第二胃と第四胃の間にあります。',
    feature: '内側に薄いひだが何枚も重なり、千枚あるように見えることから。シャキシャキした食感。',
    dishes: ['センマイ刺し（ボイル）', 'あえ物', '炒め物'],
    tip: '黒い皮つきと、皮をむいた白いもの（白センマイ）があります。',
    alias: '英名：ブックトライプ', tender: 2, fat: 1,
  },
  {
    id: 28, key: 'abomasum', name: 'ギアラ', kana: 'ぎあら（第四胃・皺胃）', color: '#c9786b', internal: true, offal: true,
    where: '4番目の胃（人の胃と同じく消化液を出す胃）。第三胃から、お腹の底の右寄りを後ろへ伸びます。',
    feature: '赤センマイ・アカセンとも。脂がのって、適度な弾力とコク。',
    dishes: ['焼肉', '煮込み', 'もつ鍋'],
    tip: '脂をどのくらい残すかで味わいが変わります。',
    alias: '別名：赤センマイ（アカセン）', tender: 3, fat: 4,
  },
  {
    id: 29, key: 'smallintestine', name: 'ヒモ', kana: 'ひも（小腸）', color: '#e7a2a0', internal: true, offal: true,
    where: 'お腹の右側後方に、細く長く折りたたまれている小腸。',
    feature: '外側に脂がつき、プリッとして甘みがあります。筒状のまま切ったものは「マルチョウ」とも呼ばれます。',
    dishes: ['ホルモン焼き', 'もつ鍋', '煮込み'],
    tip: '脂を残すか落とすかで、こってり／さっぱりが変わります。',
    alias: '別名：マルチョウ・コプチャン', tender: 3, fat: 5,
  },
  {
    id: 30, key: 'largeintestine', name: 'シマチョウ', kana: 'しまちょう（大腸）', color: '#b2675e', internal: true, offal: true,
    where: '大腸。お腹の右側で円盤のようならせんを描く結腸から、背中側を通ってお尻へつながります。',
    feature: '「テッチャン」とも。内側にしま模様があり、脂が多く、かむほどにうま味。',
    dishes: ['焼肉', 'もつ鍋', '煮込み'],
    tip: 'しっかり下ゆですると、臭みが抜けて食べやすくなります。',
    alias: '別名：テッチャン', tender: 2, fat: 4,
  },
  {
    id: 31, key: 'kidney', name: 'マメ', kana: 'まめ（腎臓）', color: '#8e3b2f', internal: true, offal: true,
    where: '腰の背骨の下。右腎は前寄りで、左腎は大きな第一胃に押され、右寄りの後方にあります。小さな腎葉が房のように集まった形です。',
    feature: 'あっさりした味で、独特の歯ざわり。脂肪は少なめ。',
    dishes: ['炒め物', '煮込み', 'グリル'],
    tip: '中心の白い筋を取り、水にさらすと臭みがやわらぎます。',
    alias: '英名：キドニー', tender: 3, fat: 1,
  },
];

const GROUPS = [
  { name: '肩・首', ids: [1, 2, 3, 4] },
  { name: '背・腹', ids: [5, 6, 11, 7] },
  { name: '腰・脚', ids: [8, 9, 10, 12] },
  { name: '舌・胸', ids: [20, 21, 22, 23] },
  { name: '四つの胃', ids: [25, 26, 27, 28] },
  { name: '肝・腸・腎', ids: [24, 29, 30, 31] },
];

const REGION = compileRegion(`
  if (z > 0.6 + (0.58 - y) * 0.2) return 0;
  if (z < -0.87 && ax < 0.06 && y < 0.34) return 12;
  if (z > -0.02 && z < 0.36 && y < -0.13) { if (ax < 0.085) return 4; return y > -0.4 ? 10 : 0; }
  if (z < -0.5 && y < -0.1) { if (ax < 0.07 && z > -0.8) return 0; return y > -0.3 ? 10 : 0; }
  if (z > 0.42 + (0.5 - y) * 0.12) return y < 0.03 ? 4 : 1;
  if (z < -0.5) return y > 0.21 + max(0, -0.62 - z) * 0.35 ? 8 : 9;
  if (y > 0.24 + 0.03 * smoothstep(-0.2, 0.3, z)) { if (z > 0.12) return 2; if (z > -0.18) return 5; return 6; }
  if (z > 0.03) { var q = (z - 0.2) / 0.09; return y > -0.02 - 0.1 * exp(-q * q) ? 3 : 4; }
  if (y < -0.04 && z > -0.12) return 4;
  if (ax < 0.05 && y < -0.195 && z > -0.36 && z < -0.2) return 0;
  return 7;
`);

// 雄牛の包皮に相当し得る位置。元の四角い底面だけを絞り、正中の隆起は残す。
function reshapeBelly(geometry) {
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const depth = Math.max(0, (-0.184 - y) / 0.049) * smooth(0.08, 0.045, Math.abs(x)) * smooth(0.076, 0.042, Math.abs(z + 0.28));
    if (!depth) continue;
    const dx = x * (1 - 0.58 * depth);
    const dz = (z + 0.28) * (1 - 0.32 * depth);
    p.setXYZ(i, dx, y + depth * (0.025 + 14 * dx * dx + 8 * dz * dz), dz - 0.28);
  }
  p.needsUpdate = true;
  // 変えた所の近くだけ法線を計算し直す（他の部分の陰影は元のまま）
  const tmp = geometry.clone();
  tmp.computeVertexNormals();
  smoothSeams(tmp);
  const n = geometry.attributes.normal, n2 = tmp.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (Math.abs(x) > 0.11 || z < -0.386 || z > -0.174 || y > -0.15) continue;
    n.setXYZ(i, n2.getX(i), n2.getY(i), n2.getZ(i));
  }
  n.needsUpdate = true;
  geometry.computeBoundingSphere();
  tmp.dispose();
}

const SPINE = [
  [0.6, 0.37], [0.5, 0.31], [0.4, 0.285], [0.25, 0.275], [0.1, 0.272], [-0.12, 0.27], [-0.35, 0.265],
  [-0.55, 0.285], [-0.7, 0.305], [-0.8, 0.3], [-0.88, 0.27],
];

function buildInternal(geometry) {
  const I = createInternal();
  const sk = buildMammalSkeleton(geometry, {
    spine: SPINE,
    segments: [
      { kind: 'cervical', z0: 0.6, z1: 0.43, n: 7 },
      { kind: 'thoracic', z0: 0.43, z1: -0.13, n: 13 },
      { kind: 'lumbar', z0: -0.13, z1: -0.56, n: 6 },
      { kind: 'sacrum', z0: -0.56, z1: -0.77, n: 1 },
      { kind: 'caudal', z0: -0.77, z1: -0.9, n: 4 },
    ],
    vertebraRadius: 0.03, neckGap: 0.1, backGap: 0.035, ribFloor: -0.15,
    ribDrop: (i) => (i < 8 ? 0 : (i - 7) * 0.045),
  });
  I.context(sk.group, { dim: 0.45 });

  // ヒレ（大腰筋）左右
  const hireTex = tex.muscle('#a3222a', '#5e0d14', '#e8c7b4', 7, [3, 1]);
  const hireR = profile([[0, 0.009], [0.12, 0.018], [0.35, 0.03], [0.6, 0.038], [0.8, 0.04], [0.93, 0.03], [1, 0.016]]);
  for (const s of [1, -1]) {
    const pts = [[0.032, 0.222, -0.08], [0.04, 0.214, -0.2], [0.048, 0.205, -0.32], [0.056, 0.196, -0.44], [0.066, 0.182, -0.55], [0.08, 0.145, -0.63], [0.093, 0.1, -0.68]]
      .map(([x, y, z]) => V(x * s, y, z));
    I.part(11, new THREE.Mesh(sweep(pts, hireR, { aspect: 1.22, wobble: 0.04, radial: 28, segments: 90 }), tissue(hireTex, { clearcoat: 0.25, roughness: 0.45 })));
  }
  // サーロイン（ロース芯）の透かし
  const sirMat = new THREE.MeshStandardMaterial({ color: '#e06666', transparent: true, opacity: 0.3, roughness: 0.6, depthWrite: false });
  const sir = new THREE.Group();
  for (const s of [1, -1]) {
    const pts = [[0.07, 0.335, -0.17], [0.075, 0.33, -0.3], [0.078, 0.33, -0.42], [0.075, 0.338, -0.52]].map(([x, y, z]) => V(x * s, y, z));
    sir.add(new THREE.Mesh(sweep(pts, (t) => 0.043 * (0.35 + 0.65 * Math.sin(Math.PI * t) ** 0.5), { aspect: 1.45 }), sirMat));
  }
  sir.children.forEach((m) => { m.renderOrder = 3; });
  I.group.add(sir);
  I.onState((st) => {
    sir.visible = st.xray && !st.dimOthers;
    sirMat.opacity = st.selected === 6 ? 0.55 : 0.28;
  });

  // 肺（位置の目安）
  const lungMat = () => new THREE.MeshStandardMaterial({ color: '#e8a3a0', roughness: 0.7, transparent: true, opacity: 0.32, depthWrite: false });
  for (const s of [1, -1]) {
    I.context(new THREE.Mesh(place(lungGeo(0.2, 0.13, 0.085, s), { pos: [s * 0.12, 0.12, 0.2], rot: [-0.15, 0, 0] }), lungMat()), { dim: 0.5 });
  }

  // タン
  I.part(20, new THREE.Mesh(place(tongueGeo(0.27, 0.046, 0.034, { torus: true }), { pos: [0, 0.24, 0.77], rot: [-0.16, 0, 0] }),
    tissue(tex.papillae('#c98a84', '#efc8c0', 2600, 2, 9, [2, 3]), { roughness: 0.5 })));

  // ハツ
  I.part(21, new THREE.Mesh(place(heartGeo(0.17, 0.068), { pos: [0.02, -0.01, 0.27], rot: [0.15, 0, 0.12] }),
    tissue(tex.banded('#8e2230', '#5a0f18', '#f1dfc2', 0.8), { roughness: 0.38 })));

  // 横隔膜：ハラミ（筋肉部）と腱中心
  const dia = diaphragmGeos({ halfW: 0.23, yTop: 0.215, yBot: -0.17, zTop: -0.14, zBot: 0.06, bulge: 0.14, split: 0.55, thick: 0.014 });
  I.part(22, new THREE.Mesh(dia.muscle, tissue(tex.muscle('#a42a2e', '#62121a', '#ecd2bf', 21, [6, 1]), { roughness: 0.5, side: THREE.DoubleSide })));
  I.context(new THREE.Mesh(dia.tendon, new THREE.MeshStandardMaterial({ color: '#e9e4dc', roughness: 0.45, transparent: true, opacity: 0.75, side: THREE.DoubleSide })), { dim: 0.4 });
  // サガリ（横隔膜の脚）：右が太い
  const crusTex = tex.muscle('#b2362e', '#6a1a16', '#efd3c0', 23, [3, 1]);
  for (const [s, k] of [[-1, 1], [1, 0.75]]) {
    const pts = [[0.03, 0.12, -0.04], [0.02, 0.155, -0.11], [0.014, 0.172, -0.19], [0.01, 0.178, -0.27], [0.008, 0.18, -0.33]].map(([x, y, z]) => V(x * s, y, z));
    I.part(23, new THREE.Mesh(sweep(pts, profile([[0, 0.012 * k], [0.25, 0.021 * k], [0.7, 0.016 * k], [1, 0.006]]), { aspect: 1.3, radial: 18, segments: 60 }),
      tissue(crusTex, { roughness: 0.45 })));
  }

  // レバー（右前方、横隔膜のすぐ後ろ）
  I.part(24, new THREE.Mesh(place(slabGeo({
    w: 0.14, h: 0.11, t: 0.045,
    lobes: [{ at: 2.4, amp: 0.12, width: 0.4 }, { at: -0.4, amp: 0.08 }],
    notches: [{ at: 1.2, depth: 0.12 }, { at: -1.7, depth: 0.1, width: 0.2 }],
  }), { pos: [-0.155, 0.07, -0.09], rot: [0.4, 0.12, 0] }), tissue(tex.mottled('#6e1f1c', '#4a1210', '#8a3a30', 3, 3), { roughness: 0.3, clearcoat: 0.7 })));

  // ミノ（第一胃）：左側の大部分
  I.part(25, new THREE.Mesh(place(rumenGeo(0.27, 0.16, 0.125), { pos: [0.108, 0.022, -0.26] }),
    tissue(tex.papillae('#dcc9ab', '#b59c78', 3200, 2.4, 9, [3, 2]), { roughness: 0.55 })));
  // ハチノス（第二胃）：いちばん前、横隔膜に接する
  I.part(26, new THREE.Mesh(place(lensGeo(0.075, 0.06, { rim: 0.05 }), { pos: [0.03, -0.085, 0.015], rot: [0, Math.PI / 2, 0.3] }),
    tissue(tex.honeycomb('#ead9bf', '#9e7553', [2, 1]), { roughness: 0.55 })));
  // センマイ（第三胃）：右側
  I.part(27, new THREE.Mesh(place(lensGeo(0.07, 0.066, { rim: 0.05 }), { pos: [-0.08, -0.018, -0.1], rot: [0, 0.3, 0.2] }),
    tissue(tex.stripes('#4a453f', '#8d867b', 30, 0.35, 5, [1, 1]), { roughness: 0.6 })));
  // ギアラ（第四胃）：腹底の右寄りを後ろへ
  const abo = [[-0.035, -0.08, -0.07], [-0.05, -0.11, -0.15], [-0.085, -0.11, -0.25], [-0.125, -0.075, -0.31], [-0.14, -0.02, -0.33]].map((a) => V(...a));
  I.part(28, new THREE.Mesh(sweep(abo, profile([[0, 0.04], [0.25, 0.047], [0.7, 0.032], [1, 0.02]]), { radial: 24, segments: 80 }),
    tissue(tex.stripes('#cc8f80', '#a5625a', 22, 0.3, 8, [1, 4], true), { roughness: 0.45 })));
  // ヒモ（小腸）：右側後方
  const siTex = tex.stripes('#e7b4a6', '#f5e2c9', 18, 0.5, 4, [40, 1], true);
  I.part(29, tubeMesh(garlandPath({ center: [-0.134, 0.012, -0.43], radius: [0.104, 0.064], loops: 11, amp: 0.026, depth: 0.025, axis: 'x', seed: 5 }),
    0.011, tissue(siTex, { roughness: 0.4 })));
  // シマチョウ（大腸）：らせん結腸＋直腸
  const liTex = tex.stripes('#c9877b', '#efd8bf', 16, 0.45, 6, [30, 1], true);
  const colon = spiralDiskPath({ center: [-0.1, 0.065, -0.375], rMax: 0.078, rMin: 0.012, turns: 1.8 });
  colon.push(V(-0.09, 0.125, -0.49), V(-0.05, 0.16, -0.55), V(-0.015, 0.2, -0.7), V(0, 0.23, -0.82), V(0, 0.24, -0.86));
  I.part(30, tubeMesh(colon, profile([[0, 0.008], [0.65, 0.008], [1, 0.018]]), tissue(liTex, { roughness: 0.42 })));
  // マメ（腎臓）：右は前、左は後ろ寄りで第一胃に押されて中央寄り
  const kTex = tex.mottled('#7a2a22', '#5a1a16', '#94443a', 31, 2);
  I.part(31, new THREE.Mesh(place(lobulatedKidneyGeo([0.035, 0.042, 0.072], 22, 3), { pos: [-0.1, 0.15, -0.23] }), tissue(kTex, { roughness: 0.35 })));
  I.part(31, new THREE.Mesh(place(lobulatedKidneyGeo([0.034, 0.04, 0.07], 22, 8), { pos: [-0.015, 0.1, -0.42] }), tissue(kTex.clone(), { roughness: 0.35 })));

  I.finalize();
  I.anchors = { 11: [0.058, 0.2, -0.38], 22: [0.17, 0.02, 0.02] };
  I.targets = { 25: [0.2, 0.03, -0.3], 28: [-0.08, -0.11, -0.24], 29: [-0.148, 0.012, -0.326], 30: [-0.1, 0.065, -0.297], 31: [-0.1, 0.15, -0.23] };

  // 腰の断面
  I.section = createSection(geometry, (zc, info) => {
    const sp = sk.spinePoint(zc).p;
    const top = sk.topY(zc);
    const sirY = sp.y + 0.068, sirX = 0.075, hireY = sp.y - 0.064, hireX = 0.05 + Math.max(0, -0.3 - zc) * 0.05, hireR = 0.034;
    const cavTop = sp.y - 0.085;
    return {
      cavity: { top: cavTop, inset: 0.06 },
      band: { id: 7, top: sp.y - 0.04, color: '#3d85c6' },
      shapes: [
        { id: 6, cx: sirX, cy: sirY, rx: 0.064, ry: 0.043, base: '#b8433c', fat: '#f3e1cc', marbling: 0.5, mirror: true, highlight: '#e06666' },
        { id: 11, cx: hireX, cy: hireY, rx: hireR * 1.22, ry: hireR, base: '#a3222a', fat: '#f0d6c4', marbling: 0.12, mirror: true },
      ],
      bones: [
        { kind: 'rect', x: -0.006, y: sp.y, w: 0.012, h: top - 0.035 - sp.y },
        { kind: 'rect', x: -0.1, y: sp.y + 0.002, w: 0.2, h: 0.011, r: 0.005 },
        { kind: 'ellipse', x: 0, y: sp.y, rx: 0.03, ry: 0.029 },
      ],
      labels: [
        { text: 'サーロイン', x: -sirX, y: sirY + 0.07, id: 6 },
        { text: 'ヒレ', x: hireX + 0.085, y: hireY - 0.025, id: 11 },
        { text: '背骨（腰椎）', x: 0, y: sp.y + 0.004 },
        { text: '腹腔（内臓は省略）', x: 0, y: (cavTop + info.minY) / 2 },
        { text: 'ともばら', x: info.maxX - 0.03, y: info.minY + 0.09, id: 7 },
      ],
      fallback(pt) {
        const ax = Math.abs(pt.x);
        if (ax < 0.035 && pt.y > sp.y - 0.03) return 0;
        if (pt.y > sp.y - 0.03) return 6;
        if (pt.y < cavTop && ax < info.maxX - 0.06 && pt.y > info.minY + 0.06) return 0;
        return 7;
      },
    };
  });
  return I;
}

export default {
  key: 'beef', name: '牛', label: '牛編', emoji: '🐄', model: 'beef',
  noun: '牛',
  items: ITEMS, groups: GROUPS, region: REGION,
  surfaceAnchors: { 4: [0.103, -0.104, 0.369] },
  prepare: reshapeBelly,
  buildInternal,
  home: { pos: [3.1, 0.95, 1.35], target: [0, -0.02, 0] },
  views: {
    1: [1, 0.35, 0.75], 2: [1, 1.0, 0.35], 3: [1, 0.15, 0.45], 4: [0.75, -0.05, 1], 5: [1, 1.0, 0.0],
    6: [1, 1.0, -0.3], 7: [1, -0.25, -0.1], 8: [0.8, 0.9, -0.75], 9: [0.85, 0.15, -0.85], 10: [1, -0.05, 0.15],
    11: [1, 0.12, 0.3], 12: [0.7, 0.2, -1], 20: [1, 0.25, 0.7], 22: [1, 0.2, 0.6], 23: [1, -0.5, 0.1],
    26: [1, -0.48, 0.36], 27: [1, -0.32, 0.22], 28: [1, -0.75, 0.1],
  },
  section: { label: '腰の断面', front: -0.18, back: -0.5, init: -0.34, focus: 11, center: 0.13, distance: 1.75 },
  empty: {
    lead: '牛を回して、気になる場所を<strong>タップ</strong>してみましょう。',
    body: '色の境目が、お店で見かける部位のおおまかな区分です。一覧から選ぶこともできます。',
    hint: 'ヒレやホルモン（内臓）は体の<strong>内側</strong>にあります。選ぶと透かして見られます。',
  },
  credit: 'Charolais Bull（Mint, <a href="https://mint.gg/free-3d-models/charolais-bull" target="_blank" rel="noopener">mint.gg</a>）CC0 1.0。シャロレー種の雄牛です。腹の下は包皮のふくらみがあり得る位置なので、元のモデルの箱状の角だけを丸めています。',
  sources: [
    { title: '公益財団法人日本食肉流通センター「牛肉の部位」', url: 'https://www.piif.jmtc.or.jp/ushibui/' },
    { title: '公益財団法人日本食肉消費総合センター「部位別料理 -牛-」', url: 'https://www.jmi.or.jp/recipe/apart/cooking_apart1.html' },
    { title: '日本食肉消費総合センター「トリッパ（四つの胃）」', url: 'https://www.jmi.or.jp/info/word/ta/ta_139.html' },
    { title: 'Murdoch University「雄牛の包皮と個体差」', url: 'https://researchportal.murdoch.edu.au/esploro/outputs/journalArticle/Applied-anatomy-pathophysiology-and-a-revised/991005545351107891' },
  ],
};
