# Rubyflam（ルビ振らん）

汎用の混在ルビ記法、小説家になろう形式と青空文庫形式のルビ表記を、単体で解析・正規化・変換・再出力することを目的とする共通ライブラリ。

正式名は **Rubyflam**、日本語名は **ルビ振らん**、GitHubリポジトリ名は `rubyflam`。npmパッケージ名は `rubyflam`、初回配布版は `0.1.0`（仮受入）。公開状況は [#34](https://github.com/kinoko34077/rubyflam/issues/34) を参照。

## 現在の状態
両形式の基本ルビ、青空文庫の特殊注記、原文復元、非破壊の記法変換、HTML fragment出力、旧JO/TAR互換入口を実装。Node・TypeScript・実Chromeの代表検証済み。本家未記載挙動・一部外字/複合注記の完全互換は [#1](https://github.com/kinoko34077/rubyflam/issues/1) で未受入。既存consumer移行は [#2](https://github.com/kinoko34077/rubyflam/issues/2) で対象別に進行。npm初回配布と本家完全互換の受入は独立。

```js
import { parseNarou, parseAozora, restoreOriginal, convertNotation, renderHtml } from './src/index.js';
const result = parseNarou('｜漢字《かんじ》');
// result.segments[0].base === '漢字'
// restoreOriginal(result) === '｜漢字《かんじ》'
// convertNotation(result, 'aozora').ok === true
// renderHtml(result).html はHTML fragment
```

Node 22以上で `npm test`。外部実行依存なし。`npm run build:classic` で同じ実装の同期classic scriptを生成可能。旧JO/TAR互換入口は [構文適合文書](docs/COMPATIBILITY.md) を参照。実装契約・確認済み範囲は [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md) 。

## npmからの利用

初回公開後、次のように版を固定して利用できます（Node.js 22以上、実行時依存なし）。

```sh
npm install --save-exact rubyflam@0.1.0
```

```js
import { parseRuby, renderHtml } from 'rubyflam';
const result = parseRuby('｜漢字《かんじ》');
console.log(renderHtml(result).html);
```

npm配布物はESM・型定義・仕様・ライセンスを含みます。同期classic生成物は従来どおりリポジトリの `npm run build:classic` から生成します。0.xは仮受入版であり、全サイト完全互換や安定APIを保証しません。

## 汎用入口
`parseRuby(source, options?)` は既定で親文字・読み各60コードポイント（調査済みサイトの最大有限上限）とし、全半角縦線、角括弧・丸括弧・明示≪≫、青空文庫注記、pixiv rb、`#親文字__読み__#` を混在解析する。既存の `parseNarou`・`parseAozora`・旧JO互換は維持。普通の非仮名丸括弧は明示縦線がなければルビにしない。サイト固有の完全互換ではなく、汎用ルールの詳細は [構文適合文書](docs/COMPATIBILITY.md) 。

```js
parseRuby(text); // 各60文字
parseRuby(text, {maxBaseLength:20, maxRubyLength:50});
parseRuby(text, {maxBaseLength:0, maxRubyLength:0}); // 無制限
parseRuby(text, {profile:"kakuyomu"});
parseRuby(text, {profile:"narou", maxRubyLength:100});
```
`RUBY_PROFILES` は読み取り専用の既定値。個別指定は該当上限の文字種別例外も置換する。上限超過は切り詰めず原文保持。サイト別プリセットは確認済み規則の近似であり、未観測条件を完全互換とはしない。

## 目標
- 小説家になろう公式のルビ挙動（明示／省略／括弧／抑制／長さ・文字種・無効入力）をテストで検証し、互換性を保証する。
- 青空文庫記法を共通解析コアへ統合する。`aozora-wasm 0.5.0` は比較検証で公式記法との不一致と依存負担を確認し、必須実行依存には採用しない。
- `japanese-orthography/runtime/transform-shared.js` など既存ルビコードを正本・回帰テストとして移植し、重複実装を残さない。
- 入力の原文範囲・記法・読み・親文字を保全し、HTML等へのレンダリングと再シリアライズを分離する。
- 対象APIの独立受入後、各既存リポのルビ処理を利用側アダプターへ段階的に置換する。

## 参照
- 既存正本: https://github.com/kinoko34077/japanese-orthography
- 既存ランタイム: https://github.com/kinoko34077/japanese-orthography/blob/main/runtime/transform-shared.js
- 青空文庫パーサ候補: https://github.com/P4suta/aozora
- 管理: https://github.com/kinoko34077/devflow

## 境界
- 本リポはルビ記法の解析・構造化・描画用データ変換を所有する。漢字の読み自動生成、辞書・語義解決、歴史的表記変換は対象外。
- 2026-12-12本人指示により本家未記載挙動の直接観測を再開（#1）。旧互換APIの移行は独立受入済み（#2）。完全互換を宣言する条件は維持する。
- MITライセンスで公開ソースを提供する。npm初回配布は2026-12-13本人承認（#34）。以降のリリースは検証・承認境界に従う。第三者由来の素材に適用される権利を上書きしない。

## 創設と命名の履歴
- [devflow #1046](https://github.com/kinoko34077/devflow/issues/1046) により `japanese-ruby-parser` という仮名で公開リポを作成。
- 2026-11-17 JSTに同一リポを **Rubyflam（ルビ振らん）** / `kinoko34077/rubyflam` に改名。コミット・Issue履歴は継承。
- 名称確定と開発経緯・実装受入: [Rubyflam #1](https://github.com/kinoko34077/rubyflam/issues/1)。後続リポ統合: [#2](https://github.com/kinoko34077/rubyflam/issues/2)。現行 [devflow Control #1048](https://github.com/kinoko34077/devflow/issues/1048)。
- `.github/repository-bootstrap.json` は**創設時の旧名を記録する履歴**であり、現在のリポ名は本README・GitHubリポ設定・Controlに従う。

## ライセンス
[MIT](LICENSE)（2026-12-09、所有者指定）。同期classic生成物にも同じ著作権表示・許諾文を含める。TypeScriptは開発時専用（Apache-2.0）、実行依存ゼロ。配布パッケージの内容は `npm run test:package` で非公開のローカルpack検証を行う。

## 簡易確認ページ
`npm run build:playground` で `dist/rubyflam-check.html` を生成し、ブラウザで開く。単一HTMLで通信・インストール不要（生成にはNode 22以上が必要）。手入力、汎用・サイト別・旧互換モード、親文字/読みの任意上限（0で無制限）、縦横書き、変換・警告・解析データを確認できる。入力は送信・保存しない。本家完全互換の証明ではない。GitHub Pages公開先: https://kinoko34077.github.io/rubyflam/ （公開の受入記録は #19）。

ルビの位置は `renderHtml(result, {rubyOffsetPx: -2})` で補正できる。CSS px単位、0はブラウザ標準、負は親文字側、正は外側。横書きと縦書き（vertical-rl）・左右ルビで共通。確認ページの距離入力から試せる。

### 任意記号・描画設定
`parseRuby(text,{additionalMarkers:[{open:"[",close:"]"}],additionalBaseMarkers:["@"]})` は既存記法に追加。 `markers` と `baseMarkers` はそれぞれ通常括弧ペア・親文字開始記号のリストを置換（空配列で無効）。ペアに `explicitOnly:true` を設定可能。既存タグ・注記は独立した有効化設定。 `renderHtml(result,{rubyFontSizePercent:75,rubyOffsetPx:-2})` で親文字に対する読み文字サイズと距離を指定。省略時はネイティブ描画、確認ページのサイズ既定50%。
