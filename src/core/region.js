// 部位の区分ルールを1か所に書き、画面（GLSL）とクリック判定（JS）の両方で同じ規則を使うための小さな変換器。
// ルールは JS と GLSL に共通する書き方だけを使う：
//   var a = ...;  if (...) return 3;  abs/min/max/exp/sqrt/smoothstep/sq、三項演算子、&& ||
// 変数 x, y, z（モデル座標）と ax(=|x|) が使える。最後まで当てはまらなければ 0（区分なし）。

const toGlsl = (src) => src
  .replace(/\bvar\b/g, 'float')
  .replace(/(^|[^\w.])(\d+)(?![\w.])/g, '$1$2.0');

export function compileRegion(src) {
  const glsl = `
float sq(float a) { return a * a; }
float regionAt(vec3 p) {
  float x = p.x; float y = p.y; float z = p.z; float ax = abs(x);
${toGlsl(src)}
  return 0.0;
}
`;
  // eslint-disable-next-line no-new-func
  const js = new Function('x', 'y', 'z', `
const abs = Math.abs, min = Math.min, max = Math.max, exp = Math.exp, sqrt = Math.sqrt;
const sq = (a) => a * a;
const smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const ax = abs(x);
${src}
return 0;`);
  return { glsl, js };
}
