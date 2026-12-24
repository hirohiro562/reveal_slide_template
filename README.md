# スライドテンプレート

reveal.js を使った、1280×720 固定のスライドのテンプレートです。`template.html` をブラウザで開くだけで動きます。オフラインでも動きます。

このフォルダは、ほかのテンプレートを作るときの元にします。

- 渡すときは、フォルダごと渡します。ZIP で受け取ったら、展開してから開きます。
- 表示するだけなら Python は要りません。使うのは、STL を変換するときと、FEM を解き直すとき(numpy と scipy も必要)だけです。

## 入っているサンプル

`template.html` に並んでいる順です。番号は、`template.html` のコメントに書いてある番号です。

| 番号 | スライド | 内容 |
|---|---|---|
| 01〜06 | 表紙、説明、配色、数式、写真、比較 | 文章のスライドの見本 |
| 07 | シミュレーター | 非線形振動子の時間変化と位相平面 |
| 08 | BCCモデル | 結晶格子の 3D 表示 |
| 08d | STL モデル | STL ファイルの 3D 表示(マグカップ、鳥居の 2 枚) |
| 08c | 片持ち梁の有限要素解析 | Python で解いた結果の表示 |
| 08e | 自然対流 | 熱流体のシミュレーション(ブラウザ内で計算) |
| 08f | カルマン渦 | 円柱を過ぎる流れのシミュレーション(ブラウザ内で計算) |
| 09 | まとめ | 要点の行リスト |

## フォルダ構成

```
(このフォルダ)
├─ template.html          スライド本体(中身だけ。見た目と動きは css/ と js/)
├─ css/
│  ├─ theme.css           配色・フォント・文字サイズ・寸法  ← 見た目を変えるときは主にここ
│  ├─ base.css            スライドの枠、タイトル、ページ番号、本文領域、表紙、写真、PDF
│  ├─ parts.css           部品(facts, eqbox, cmp, hl, code, btn, 配色の見本)
│  └─ demos.css           動くデモの見た目(.sim, .vw, .flow, .vk)
├─ js/
│  ├─ core.js             ページ番号、数式、カーソル非表示、reveal.js の設定、共通の道具 TPL
│  ├─ demo-oscillator.js  07 シミュレーター
│  ├─ viewer3d.js         3D ビューアの共通部(カメラ、マウス操作、ボタン、描画ループ)
│  ├─ view-bcc.js         08 BCC 格子
│  ├─ view-stl.js         08d STL モデル(どの STL にも共通)
│  ├─ stl-名前.js         08d の形のデータ(STL 1 つにつき 1 つ。自動で作られる)
│  ├─ view-fem.js         08c 有限要素解析(データ: fem-data.js、予備の解析: fem-solver.js)
│  ├─ flow-solver.js      08e 自然対流の計算(差分法)
│  ├─ demo-flow.js        08e 自然対流の表示
│  ├─ karman-solver.js    08f カルマン渦の計算(格子ボルツマン法)
│  └─ demo-karman.js      08f カルマン渦の表示
├─ models/                元の STL(mug.stl、torii.stl)
├─ stl2js.ipynb           STL の変換(Jupyter 用。中で tools/stl2js.py を呼ぶ)
├─ tools/stl2js.py        STL を js/stl-名前.js に変換する
├─ FEM/beam.py            fem-data.js を作る
├─ palettes.html          配色 20 案の見本
├─ fonts/                 Noto Sans JP(可変フォント)
├─ photos/                写真
├─ vendor/                reveal.js、notes プラグイン、KaTeX、three.js
├─ licenses/              同梱しているライブラリとフォントのライセンス
└─ LICENSE.txt            このテンプレート自体の利用条件
```

CSS は `theme.css → base.css → parts.css → demos.css` の順に読みます。後ろのファイルほど前のファイルの変数を使います。
JS は `vendor → core.js → viewer3d.js → データ → view-*.js / demo-*.js` の順です。

## 新しいテンプレートを作る手順

1. このフォルダごとコピーして、名前を付けます(例: `template_seminar/`)。
2. `css/theme.css` を書き換えます。配色、フォント、文字サイズ、余白はここで決まります。
3. 形を変えたい部分(タイトルの飾り、表紙の配置など)は、`css/base.css` の該当箇所を書き換えます。
4. いらないスライドを `template.html` から消します。デモを使わない場合は、次の読み込みも消します。
   - `css/demos.css`、`js/demo-oscillator.js`、`js/viewer3d.js`、`js/view-*.js`、`js/stl-*.js`、`js/fem-data.js`、`js/fem-solver.js`、`js/flow-solver.js`、`js/demo-flow.js`、`js/karman-solver.js`、`js/demo-karman.js`、`vendor/three/three.min.js`
   - 消し忘れても動作に影響はありません(該当する要素が無ければ何もしない作りです)。
5. 新しい部品を作ったら、`css/parts.css` に足します。1 回の発表だけの調整は、`template.html` の `<style>` に書きます。

## 配色を変える

`css/theme.css` の配色の欄から、使う案の行だけをコメントから外します。VS Code なら、行を選んで `Ctrl+/` を押します。

| 変数 | 役割 |
|---|---|
| `--main` | 濃色。文字、表紙と写真スライドの背景、枠の線 |
| `--accent` | 差し色。タイトル下の短い線、マーカー、強調する列 |
| `--bg` | 背景。表紙では文字色 |

薄い線や塗りは、この 3 色から作っています(`--line`、`--tint`、`--marker` など)。濃さは `theme.css` で調整します。
CSS の中に色を直接書かないでください。配色を切り替えたときに、その部分だけ残ってしまいます。

案を足すときは、`palettes.html` の `P` の配列にも足すと見本で確認できます。

## スライドの書き方

```html
<section class="slide"><h1 class="t">タイトル</h1>
  <div class="content">
    <p>本文。<span class="hl">強調語</span>、<b>太字</b></p>
    <p class="note">注釈(小さい文字)</p>
  </div>
  <aside class="notes">発表者ノート(S キーで表示)</aside>
</section>
```

| クラス | 付ける場所 | 意味 |
|---|---|---|
| `slide` | `section` | スライド 1 枚(必須) |
| `dark` | `section` | 濃色の背景 |
| `cover` | `section` | 表紙(ページ番号なし) |
| `photo` / `photo single` | `section` | 全面写真 / 下部を暗くする |
| `nopg` | `section` | ページ番号を付けない |
| `content` | `div` | 本文領域(左 56px、上 168px、1168×504px) |
| `facts` | `div` | 項目と内容の行リスト(`.row` の中に `.k` と `.v`) |
| `eqbox` | `div` | 数式などの強調枠 |
| `cmp` | `div` | 2 列の比較(`.col`、強調する列に `ac`) |
| `hl` | `span` | 差し色のマーカー |
| `note` | 任意 | 注釈の文字サイズ |
| `btn` / `btn pri` | `button` | ボタン / 濃色のボタン |

`<span data-var="--main"></span>` と書くと、`theme.css` の値(今の配色では `#1e1e20`)がそこに表示されます。

数式は `$…$`(文中)と `$$…$$`(別行立て)で書きます(KaTeX)。

## 動くデモを作るとき

`js/demo-oscillator.js` を参考に、次の形にすると、ほかのスライドに影響しません。

```js
(function(){
  const el = document.getElementById('myCanvas'); if(!el) return;   // 要素が無ければ何もしない
  const C = TPL.colors();               // { main, accent, bg }(theme.css の色)
  const line = ()=>TPL.alpha(C.main,.2);   // canvas 用の半透明色(使うたびに今の色から作る)
  TPL.onTheme(()=>Object.assign(C,TPL.colors()));   // ダークモードの切り替えで色を読み直す
  TPL.whilePresent(el.closest('section'), entered=>{
    if(entered){ /* スライドに来たときの初期化 */ }
    /* 毎フレームの描画(表示中のスライドだけ動く) */
  });
})();
```

- canvas は CSS の `var()` や `color-mix()` を読めません。色は必ず `TPL.colors()` と `TPL.alpha()` で作ります。
- 見た目は `css/demos.css` に、デモごとのクラス(`.sim`、`.vw` のような)でまとめます。

## 3D ビューア(共通部 `js/viewer3d.js`)

BCC 格子、STL、FEM の 3 つのビューアーが共通部を使います。

```html
<div class="vw glass" data-viewer="stl" data-src="mug">
  <canvas class="gl" data-role="gl"></canvas>
  …パネル(template.html の 08d を参照)
</div>
```

- `data-viewer` は表示の種類、`data-src` は `window.DATA` のデータ名です。
- 要素は `id` ではなく `data-role` で探すので、同じビューアーを何枚でも置けます。
- 読み込み順は `three.min.js → core.js → viewer3d.js → データ → view-*.js` です。
- FEM の条件を変えるときは `python FEM/beam.py --p 20000` のように解き直します(引数は小文字)。`data-fallback` を付けた枠は、データが無いとブラウザ内で解きます。
- 表示の種類を足すときは、`js/viewer3d.js` の冒頭の説明を参照してください。

マウス操作は、左ドラッグで回転、右ドラッグ(または Shift + 左ドラッグ)で移動、ホイールで拡大縮小です。

## 自分の STL を載せる(08d)

例として `gear.stl` を載せます。`js/view-stl.js` は書き換えません。

1. **STL を置く**: `models/` に `gear.stl` を入れます。ファイル名は半角英数字にします。使えるのはバイナリ形式だけです(ASCII 形式は不可)。
2. **変換する**: 次のどちらかで `js/stl-gear.js` を作ります。
   - ターミナル: このフォルダで `python tools/stl2js.py models/gear.stl` を実行します。
   - Jupyter: `stl2js.ipynb` の最初のセルを `STL = "models/gear.stl"` に変えて、「すべて実行」を押します。手順 3 と 4 で貼るものも表示されます。
3. **読み込みを足す**: `template.html` の `js/view-stl.js` の行の上に 1 行足します。`js/view-stl.js` の行は、STL がいくつあっても 1 つだけです。

   ```html
   <script src="js/stl-mug.js"></script>
   <script src="js/stl-gear.js"></script>   <!-- 追加 -->
   <script src="js/view-stl.js"></script>
   ```
4. **スライドを足す**: 08d の `<section>` をコピーして、題名と `data-src="gear"` を変えます。
5. ブラウザで再読み込みします。大きさと中心は自動でそろいます。

STL を作り直したときは、手順 2 をもう一度行って再読み込みするだけです。

| 症状 | 確認すること |
|---|---|
| 「バイナリ形式の STL ではありません」 | バイナリ形式で書き出し直す |
| 「データ "gear" が見つかりません」 | 手順 3 の行があるか。`data-src` とファイル名が同じか(大文字と小文字も区別) |
| 横倒しで表示される | Z 軸が上になるように書き出し直す |
| 動きが重い | 三角形の数を減らす(目安は 10 万個以下) |

## 自然対流(08e)

左右の壁の温度が違う正方形容器の自然対流を、ブラウザの中で解きます(2 次元、差分法、64×64 分割、ブシネスク近似)。

- 平均ヌッセルト数は、文献値(de Vahl Davis, 1983)と Ra = 10³〜10⁵ で約 2% 以内で一致します。Ra = 10⁶ では約 9% ずれるので、スライダーの上限は 10⁵ です。
- 動きが重いときは、`js/demo-flow.js` の `SUB`(1 フレームあたりの計算ステップ数)を減らします。
- 粒子の速さは、見やすいように最大流速で割って表示しています。実際の速さはパネルの「流速」(容器内の最大値)で比べます。値はすべて無次元です。

## カルマン渦(08f)

円柱を過ぎる流れを、ブラウザの中で解きます(2 次元、格子ボルツマン法、360×120 格子)。Re は 20〜200 です。

- 計算領域の上下が円柱に近いので、St 数と抗力係数は広い空間の値より 1 割ほど大きくなります(Re = 100 で St 0.178、Cd 1.58)。領域を縦に約 2.7 倍広げ(`NY` 120 → 324)、円柱を流入側の境界から 1.5 倍離す(`CX` 80 → 120)と St 0.166、Cd 1.46 になり、よく知られた値(約 0.165、約 1.4)に近づくことを確認しています。
- Re = 300 では計算が発散したので、スライダーの上限は 200 です。
- 動きが重いときは、`js/demo-karman.js` の `SUB` を減らします。

## 操作

| キー | 動作 |
|---|---|
| → / Space | 次へ |
| ← | 前へ |
| S | 発表者ビュー(ノート、次のスライド、タイマー) |
| D | ダークモードの切り替え(右下のボタンでも可) |
| F | フルスクリーン |
| Esc | 一覧 |

PDF は、Chrome で `template.html?print-pdf` を開き、印刷 → PDF に保存(余白なし、背景のグラフィックをオン)で書き出します。

## ライセンス

このテンプレート自体(HTML、CSS、JS、Python、ノートブック、写真、3D モデル、説明文)は、自由に使えます。改変、再配布、商用利用もでき、連絡やクレジットの表記は要りません(CC0 1.0。`LICENSE.txt` を参照)。

ただし、次の同梱物にはそれぞれのライセンスが適用されます。いずれも再配布できます。このフォルダを人に渡すときは、`licenses/` も一緒に渡してください。

| 名前 | 場所 | ライセンス |
|---|---|---|
| reveal.js 5.1.0(notes プラグインを含む) | `vendor/` | MIT |
| KaTeX 0.16.9(数式用フォントを含む) | `vendor/katex/` | MIT |
| three.js r160 | `vendor/three/` | MIT |
| Noto Sans JP | `fonts/` | SIL Open Font License 1.1 |

## 注意点

- キャンバスの大きさを変えるときは、`theme.css` の `--slide-w` / `--slide-h` と、`js/core.js` の `Reveal.initialize` の `width` / `height` を両方変えます。3D ビューアの枠の大きさは、`css/demos.css` の `.vw` と `js/viewer3d.js` の `W` / `H` を揃えます。
- 飾りの CSS は `section.slide::before` のように `section` で限定します。`.slide::before` と書くと、reveal が作る背景用の要素にも付いてしまいます。
- 写真は HTML 側で `style="background-image:url('photos/…')"` と書きます。CSS 変数で `url()` を渡すと、`css/` から見た相対パスになり表示されません。
- `color-mix()` を使っているので、古いブラウザでは薄い線や塗りが出ません(Chrome / Edge 111 以降、Firefox 113 以降、Safari 16.2 以降なら問題ありません)。
- `vendor/three/three.min.js` は読み込み時に「非推奨」の警告をコンソールに出しますが、動作には影響しません。
