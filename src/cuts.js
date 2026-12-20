// 部位データ。文章は出典（日本食肉流通センター「牛肉の部位」、日本食肉消費総合センター「部位別料理 -牛-」）
// を参照しつつ、短い独自の言い回しにまとめたもの。tender / fat は図鑑用のおおまかな目安（5段階）。
export const CUTS = [
  {
    id: 1, key: 'neck', name: 'ネック', kana: 'ねっく', color: '#8e7cc3', group: '前',
    where: '頭のすぐ後ろ、首の部分。',
    feature: 'よく動かす首の筋肉で、赤身が多くかため。脂は少なめですが、うま味（エキス分）はしっかり。',
    dishes: ['煮込み', 'カレー', 'ひき肉料理', 'こま切れ炒め'],
    tip: '細かく切るか、じっくり煮るとおいしさが出ます。',
    alias: '輸入名：ネック／チャックの一部',
    tender: 1, fat: 2,
  },
  {
    id: 2, key: 'chuckroll', name: 'かたロース', kana: 'かたろーす', color: '#e69138', group: '前',
    where: '首の付け根から背中の前半。背中側のロースのいちばん前。',
    feature: '筋はやや多めですが、脂がほどよく入り風味が豊か。',
    dishes: ['すき焼き', 'しゃぶしゃぶ', '焼肉'],
    tip: 'ステーキにするなら筋切りをていねいに。',
    alias: '関西名：くらした／輸入名：チャックロール',
    tender: 3, fat: 4,
  },
  {
    id: 3, key: 'clod', name: 'かた', kana: 'かた（うで）', color: '#6aa84f', group: '前',
    where: '前脚の付け根から肩甲骨のまわり。いわゆる「うで」。',
    feature: 'よく動かすので、ややかための赤身。脂は少なく、ゼラチン質とエキス分が多い。',
    dishes: ['シチュー', 'カレー', 'スープ', '煮込み'],
    tip: 'だしがよく出るので、スープのベースにも向きます。',
    alias: '関西名：うで／輸入名：ショルダークロッド',
    tender: 2, fat: 2,
  },
  {
    id: 4, key: 'brisket', name: 'かたばら', kana: 'かたばら', color: '#c27ba0', group: '前',
    where: '前脚の間から胸の下側。あばら骨の前半を覆う「ばら」。',
    feature: '赤身と脂が層になったばら肉。きめは粗くややかためで、煮込むとコクが出ます。',
    dishes: ['煮込み', '肉じゃが', 'カルビ焼き'],
    tip: '薄切りなら焼肉、かたまりならコトコト煮込みに。',
    alias: '関西名：うでばら／輸入名：ブリスケット',
    tender: 2, fat: 4,
  },
  {
    id: 5, key: 'ribroast', name: 'リブロース', kana: 'りぶろーす', color: '#f1c232', group: '中',
    where: '背中の中央、あばら骨の上。かたロースとサーロインの間。',
    feature: '霜降りになりやすく、きめが細かい。肉そのものの味を楽しむ部位。',
    dishes: ['ステーキ', 'すき焼き', 'ローストビーフ', 'しゃぶしゃぶ'],
    tip: '断面の真ん中の丸い赤身が「リブアイ（ロース芯）」。',
    alias: '関西名：ロース／輸入名：キューブロール（リブアイ）',
    tender: 4, fat: 5,
  },
  {
    id: 6, key: 'sirloin', name: 'サーロイン', kana: 'さーろいん', color: '#e06666', group: '中',
    where: '背中の後半、腰の上。リブロースとランプの間で、背骨の両わきにあります。',
    feature: 'きめが細かくやわらかい、最上級とされる部位。脂の甘みと赤身のバランスがよい。',
    dishes: ['ステーキ', 'ローストビーフ', 'しゃぶしゃぶ', 'すき焼き'],
    tip: '1cm以上の厚切りで焼くと肉汁を閉じ込めやすい。真下（内側）にヒレがあります。',
    alias: '関西名：へれした／輸入名：ストリップロイン',
    tender: 4, fat: 4,
  },
  {
    id: 11, key: 'tenderloin', name: 'ヒレ', kana: 'ひれ（ヘレ）', color: '#c1121f', group: '中', internal: true,
    where: 'サーロインの内側。腰の背骨（腰椎）の下側に、左右1本ずつ沿っている細長い棒状の筋肉。外からは見えません。',
    feature: 'ほとんど動かさない筋肉なので、きめが細かく非常にやわらか。脂肪が少なく、1頭からとれる量も少ない貴重な部位。',
    dishes: ['ステーキ', 'ビーフカツ', 'ローストビーフ'],
    tip: '焼きすぎるとかたくなるので火入れは控えめに。骨付きのままサーロインと一緒に切ると「Tボーン」になります。',
    alias: '関西名：ヘレ／輸入名：テンダーロイン',
    tender: 5, fat: 1,
  },
  {
    id: 7, key: 'plate', name: 'ともばら', kana: 'ともばら', color: '#3d85c6', group: '中',
    where: 'お腹の側面から下側。あばら骨の後半からわき腹にかけての「ばら」。',
    feature: '赤身と脂が層になり、霜降りにもなりやすい。きめは粗いが味は濃厚。',
    dishes: ['カルビ焼き', 'シチュー', '煮込み', '牛丼'],
    tip: 'いわゆる「カルビ」の多くはこのあたりのばら肉です。',
    alias: '輸入名：ショートプレート／ナーベルエンド',
    tender: 3, fat: 5,
  },
  {
    id: 8, key: 'rump', name: 'ランプ', kana: 'らんぷ（いちぼを含む）', color: '#a64d79', group: '後',
    where: '腰からお尻の上。サーロインのすぐ後ろ。',
    feature: 'やわらかい赤身で、味に深みがある。どんな料理にも使いやすい。',
    dishes: ['ステーキ', 'ローストビーフ', 'たたき', '焼肉'],
    tip: 'ランプとその後ろの「いちぼ」を合わせて「らんいち」とも呼びます。',
    alias: '関西名：らむ・いちぼ／輸入名：ランプ（サーロインバット）',
    tender: 4, fat: 2,
  },
  {
    id: 9, key: 'round', name: 'もも', kana: 'もも（うちもも・しんたま・そともも）', color: '#45818e', group: '後',
    where: '後ろ脚の付け根の大きなかたまり。内側から「うちもも」「しんたま」「そともも」に分かれます。',
    feature: '脂肪の少ない赤身。うちももは牛肉でいちばん脂が少なく、しんたまはきめ細かくやわらか、そとももはややかため。',
    dishes: ['ローストビーフ', '焼肉', 'ビーフカツ', '炒め物', '煮込み'],
    tip: 'かたまりのままローストビーフにするとしっとり仕上がります。',
    alias: '関西名：うちひら・まる・そとひら／輸入名：トップサイド ほか',
    tender: 3, fat: 1,
  },
  {
    id: 10, key: 'shank', name: 'すね', kana: 'すね（まえずね・ともずね）', color: '#b45f06', group: '脚',
    where: '前脚と後ろ脚の、ひざより上〜付け根の少し下にあたる部分。',
    feature: '筋が多くかたいが、長時間煮るとコラーゲンが溶けてやわらかくなる。だしもよく出る。',
    dishes: ['ポトフ', 'シチュー', 'カレー', 'スープ'],
    tip: '圧力鍋を使うと短時間でほろほろに。',
    alias: '関西名：ちまき／輸入名：シャンク・シン',
    tender: 1, fat: 1,
  },
];

export const CUT_BY_ID = Object.fromEntries(CUTS.map((c) => [c.id, c]));

// 立体上の大まかな区分（モデル座標: +Z=頭, +Y=上, X=左右）。シェーダー側と同じ規則。
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function regionAt(x, y, z) {
  const ax = Math.abs(x);
  if (z > 0.6 + (0.58 - y) * 0.2) return 0; // 頭
  if (z < -0.84 && ax < 0.06 && y < 0.34) return 0; // 尾
  const front = z > -0.02 && z < 0.36;
  const hind = z < -0.5;
  if (front && y < -0.13) {
    if (ax < 0.085) return 4;
    return y > -0.4 ? 10 : 0;
  }
  if (hind && y < -0.1) {
    if (ax < 0.07 && z > -0.8) return 0;
    return y > -0.3 ? 10 : 0;
  }
  const neckB = 0.42 + (0.5 - y) * 0.12;
  if (z > neckB) return y < 0.03 ? 4 : 1;
  if (hind) {
    const rumpLow = 0.21 + Math.max(0, -0.62 - z) * 0.35;
    return y > rumpLow ? 8 : 9;
  }
  const loinY = 0.24 + 0.03 * smooth(-0.2, 0.3, z);
  if (y > loinY) {
    if (z > 0.12) return 2;
    if (z > -0.18) return 5;
    return 6;
  }
  if (z > 0.03) return y > -0.02 - 0.1 * Math.exp(-(((z - 0.2) / 0.09) ** 2)) ? 3 : 4;
  if (y < -0.04 && z > -0.12) return 4;
  if (ax < 0.05 && y < -0.21 && z > -0.36 && z < -0.2) return 0;
  return 7;
}

export const REGION_GLSL = /* glsl */ `
float regionAt(vec3 p) {
  float ax = abs(p.x);
  float y = p.y; float z = p.z;
  if (z > 0.6 + (0.58 - y) * 0.2) return 0.0;
  if (z < -0.84 && ax < 0.06 && y < 0.34) return 0.0;
  bool front = z > -0.02 && z < 0.36;
  bool hind = z < -0.5;
  if (front && y < -0.13) {
    if (ax < 0.085) return 4.0;
    return y > -0.4 ? 10.0 : 0.0;
  }
  if (hind && y < -0.1) {
    if (ax < 0.07 && z > -0.8) return 0.0;
    return y > -0.3 ? 10.0 : 0.0;
  }
  float neckB = 0.42 + (0.5 - y) * 0.12;
  if (z > neckB) return y < 0.03 ? 4.0 : 1.0;
  if (hind) {
    float rumpLow = 0.21 + max(0.0, -0.62 - z) * 0.35;
    return y > rumpLow ? 8.0 : 9.0;
  }
  float loinY = 0.24 + 0.03 * smoothstep(-0.2, 0.3, z);
  if (y > loinY) {
    if (z > 0.12) return 2.0;
    if (z > -0.18) return 5.0;
    return 6.0;
  }
  if (z > 0.03) { float q = (z - 0.2) / 0.09; return y > -0.02 - 0.1 * exp(-q * q) ? 3.0 : 4.0; }
  if (y < -0.04 && z > -0.12) return 4.0;
  if (ax < 0.05 && y < -0.21 && z > -0.36 && z < -0.2) return 0.0;
  return 7.0;
}
`;

export const SOURCES = [
  { title: '公益財団法人日本食肉流通センター「牛肉の部位」', url: 'https://www.piif.jmtc.or.jp/ushibui/' },
  { title: '公益財団法人日本食肉消費総合センター「部位別料理 -牛-」', url: 'https://www.jmi.or.jp/recipe/apart/cooking_apart1.html' },
];
