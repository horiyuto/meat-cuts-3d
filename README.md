# お肉の3D部位図鑑｜牛・豚・鶏

**[牛（24部位）](https://horiyuto.github.io/meat-cuts-3d/)・[豚（18部位）](https://horiyuto.github.io/meat-cuts-3d/#pork)・[鶏（13部位）](https://horiyuto.github.io/meat-cuts-3d/#chicken)** の模型を回して、位置・特徴・向く料理を調べられます。色分けした外形と、骨や内臓の透視図を見比べてください。

![部位を選んだところ](docs/preview-cuts.png)

## 使い方

`index.html` をブラウザで開くだけです。3Dモデル・ライブラリ・画面がすべて1ファイルに入っているので、サーバーやネット接続は不要です（静的サイトとして任意のサブパスに置いても動きます）。

- ドラッグ：回転　／　ホイール・ピンチ：拡大縮小　／　右ドラッグ・2本指ドラッグ：移動
- 模型をタップ、または一覧から選ぶ：部位を表示（ドラッグ操作は選択と区別）
- 「横・上・前・後ろ・リセット」：視点の切り替え、「＋／－」：拡大縮小
- 「透かす」：体を透かして内側を見る。ヒレ・ささみ・内臓などを選ぶと自動で透けます
- 「腰の断面」「むねの断面」：背骨とヒレ、竜骨とささみなどの位置関係を表示。スライダーで切る位置を変えられます。断面にない部位を選ぶと通常の立体表示に戻ります
- スマホでは一覧の「○○の解説 ↓」で説明へ、「部位一覧へ ↑」で模型へ戻れます
- 選択後の URL はそのまま共有できます。例：[牛のハチノス](https://horiyuto.github.io/meat-cuts-3d/#beef/reticulum)、[豚のガツ](https://horiyuto.github.io/meat-cuts-3d/#pork/stomach)、[鶏の砂肝](https://horiyuto.github.io/meat-cuts-3d/#chicken/gizzard)。旧牛編の `#tenderloin` などのリンクも利用できます

| ヒレの奥行き（透かし表示） | 腰の断面 | スマホ表示 |
|---|---|---|
| ![ヒレ](docs/preview-hire-depth.png) | ![断面](docs/preview-section.png) | ![スマホ](docs/preview-mobile.png) |

## 収録部位

| 動物 | 精肉など | ホルモン・内臓 |
| --- | --- | --- |
| 牛 | ネック、かたロース、かた、かたばら、リブロース、サーロイン、ヒレ、ともばら、ランプ、もも、すね、テール | タン、ハツ、ハラミ、サガリ、ミノ（第一胃）、ハチノス（第二胃）、センマイ（第三胃）、ギアラ（第四胃）、レバー、ヒモ、シマチョウ、マメ |
| 豚 | カシラ、かたロース、かた、ロース、ヒレ、ばら、もも、そともも、トンソク | タン、ハツ、ハラミ、レバー、ガツ、マメ、ヒモ、ダイチョウ、テッポウ |
| 鶏 | むね、ささみ、なんこつ、もも、手羽元、手羽中、手羽先、せせり、ぼんじり、かわ | ハツ、レバー、砂肝 |

## 牛の腹部の補正

初版で台座のように見えたのは、配布元 [Charolais Bull](https://mint.gg/free-3d-models/charolais-bull) の腹側正中にある、底が平らで縁の角張った突起です。GLB は1メッシュで、同一座標の頂点をつないでも全18,974三角形が連続し、突起は別の台座ではありません。

雄牛のこの位置には包皮のふくらみがあり得ます。[雄牛の包皮の解剖に関する研究](https://researchportal.murdoch.edu.au/esploro/outputs/journalArticle/Applied-anatomy-pathophysiology-and-a-revised/991005545351107891)によると、包皮の長さや臍の突出には個体差・品種差があります。作者が何を造形したかは断定できないため、ふくらみ自体は残し、表示時に腹部下端の角だけを絞っています。原本の GLB は未変更です。

| 初版 | 補正後（同じ視点） |
| --- | --- |
| ![腹側の角張った突起](docs/belly-before.png) | ![丸みを残した腹部](docs/belly-after.png) |

## ご注意

- 色の区分は、小売で使われる部位名のおおまかな位置を立体に重ねた**目安**です。実際の切り分けは筋肉や骨に沿って行われ、境界は業者や国によって異なります。
- 骨・筋肉・臓器は位置関係を説明する模式図です。臓器の大きさ、腸の長さ・走行、接続部、骨の数・形などは簡略化しており、個体の解剖スキャンではありません。断面は外形から輪郭を取り、筋肉と骨を模式的に描き、内臓は省略しています。
- 左右は各動物自身の左右です。牛の第一胃は主に左、第三胃は右、第四胃は腹底寄り。胃の内壁の特徴は外側に模様で示しています。鶏は羽毛の上から、たたんだ翼の骨の位置を目安に手羽を区分しています。
- 肉や内臓は中心まで十分に加熱してください。生食用ではありません。

## 参考資料

部位の特徴・料理は次の資料を参考に、短い言葉にまとめ直しています（「やわらかさ」「脂の多さ」はこの図鑑独自の大まかな目安）。

- 日本食肉流通センター：[牛肉の部位](https://www.piif.jmtc.or.jp/ushibui/)・[豚肉の部位](https://www.piif.jmtc.or.jp/butabui/)
- 日本食肉消費総合センター：部位別料理 [牛](https://www.jmi.or.jp/recipe/apart/cooking_apart1.html)・[豚](https://www.jmi.or.jp/recipe/apart/cooking_apart2.html)・[鶏](https://www.jmi.or.jp/recipe/apart/cooking_apart3.html)、[トリッパ](https://www.jmi.or.jp/info/word/ta/ta_139.html)、[内臓の下ごしらえ](https://www.jmi.or.jp/recipe/cooking/shita_main4.html)
- 東京都中央卸売市場：[牛と豚の畜産副産物](https://www.shijou.metro.tokyo.lg.jp/about/syokuniku/kisotisiki/kisotisiki-01-05)
- ミネソタ大学：[牛・豚の腹部臓器と胃、らせん結腸の違い](https://vanat.ahc.umn.edu/ungDissect/Lab14/Lab14.html)（英語、解剖写真あり）
- ジョージア大学：[家禽の解剖](https://poultry.caes.uga.edu/content/dam/caes-subsite/poultry/documents/poultry-nutritionists-tool-kit/poultry-anatomy-lab-review.pdf)（英語PDF、解剖写真あり）
- 農林水産省：[お肉はしっかり火を通してから食べましょう](https://www.maff.go.jp/j/syouan/seisaku/foodpoisoning/raw_meat.html)

同梱している第三者の素材・ライブラリとその条件は [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を参照してください。

## 開発

```sh
npm ci
npm run build                     # src/ と assets/ から index.html を生成
node tools/verify.cjs <index.htmlのURL> <出力フォルダー> <ChromeまたはEdgeの実行ファイル>
```

`tools/verify.cjs` はヘッドレスのブラウザでページを開き、クリック・ドラッグ・タップ・透かし・断面の動作確認とスクリーンショット保存を行います。

- `src/species/` … 動物別の部位データ、外形の区分、内部配置、断面、視点
- `src/core/` … 共通の骨・臓器・断面生成、透視表示、色分けとクリック判定に共通の区分ルール
- `src/app.js` … 表示・操作・画面
- `src/template.html` … 画面のHTML/CSS
- `assets/` … 牛・豚・鶏の3Dモデル（CC0）

## ライセンス

この図鑑独自のコード・文章・画像のライセンスは現時点で未設定です（著作権は作者に帰属）。同梱の3Dモデル（CC0）と three.js（MIT）はそれぞれの条件に従います。
