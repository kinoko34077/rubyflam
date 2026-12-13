# Rubyflam 構文適合・実装境界（C）

## 根拠

- 小説家になろう「ルビの挿入」 https://syosetu.com/helpcenter/helppage/helppageid/42/
- 青空文庫入力編 4-1 https://www.aozora.gr.jp/aozora-manual/index-input.html
- 青空文庫注記一覧 https://www.aozora.gr.jp/annotation/etc.html
- JO移植元: `japanese-orthography/runtime/transform-shared.js` blob `24518621cb7816f8daee6bc67911a14bed74cac6`、commit `14a567b31d655b98e4ebeb5a9e2bcf348f66ec39`。文字種・文字数・明示/暗黙範囲判定の知識を再利用。元文UTF-16位置を走査時に保持し、旧正規化処理とUI設定は持ち込まない。JO #14/PR #17、Rubyflam #1の由来・検証記録参照。
- WASMは実行依存としない（Rubyflam #1の2026-12-09比較検証）。

## 解析契約

parseNarou/parseAozora は同期、入力はJS文字列。原文の非重複・全域分割を `segments` として返す。spanはUTF-16半開区間。rawは元文の対応範囲そのもの。rubyは別途親文字・読みの範囲を持つ。restoreOriginalは全rawを連結。文字数の判定は暫定コードポイント単位とし、なろう本家の非明記挙動と区別する。

| 範囲 | 適合ケース | 状態 |
|---|---|---|
| なろう | 明示全半角、漢字仮名の暗黙、半全角丸括弧、抑制、親文字10字・通常読み10字/仮名系20字 | 基本fixtureと公開実例に基づく限定修正 |
| 青空文庫 | 全角縦線、単一文字種、特殊漢字、欧文、複数ルビ、10字超 | 基本fixtureを実装 |
| 共通 | 原文保持、絵文字、補助平面漢字、不閉記号 | 回帰fixtureを実装 |
| 青空文庫外字・アクセント・左右ルビ・ルビ状注記 | 公式注記一覧 | 外字・アクセント、左ルビ参照型/開始終了型、ルビ状注記を追加。複合範囲は後続照合 |
| JO拡張 | 任意区切り・緩い暗黙範囲・上限設定 | 同一コアの別legacy入口・代表回帰。実consumerの変更は#2 |
| 未記載境界 | なろうの記号例外・字数単位・縦線抑制の表示・改行/重複記号・不正構文 | 本家未実測。現段階の方針をfixture化し、完全互換とは称さない |
| 出力 | 相互変換・HTML | 通常ルビの正規化/相互変換・原文復元・HTML fragmentを実装。対象外は診断 |

実行: Node 22以上で `npm test`。外部依存・ビルドは不要。ブラウザの実動作、既存consumer回帰、ライセンス選択・配布は別途受入。テストは実行結果をPRで確認する。

### 特殊注記の範囲契約

青空文庫の外字注記・アクセント分解は元の記法を保ち、親文字候補の原文範囲に含める。字形画像・アクセントの復号は実装しない。ルビとルビ状の注記（`type: "note"`）を別扱いにし、左側は `side: "left"`。引用型の注記segmentは注記自身のrawとspanを持ち、baseSpanは先行する親文字を指せる。左右のルビが同じ親文字を参照する場合は同一baseSpanになる。開始終了型は全範囲をrawとして保持する。複雑な重なり・照合できない親文字は診断と元文保持を優先し、完全互換とは称さない。

### 出力契約

`restoreOriginal(result)` は完全復元。`convertNotation(result, target)` は通常ルビを全角縦線の明示形式へ正規化し、変換先で再解析した意味と通常文字が同一の場合だけ `ok:true`。非互換の左右ルビ/注記・字数超過・未解決外字/アクセント・再解析不一致は `ok:false` とし、text/formatは元入力/元形式を返す。青空文庫内の特殊注記はそのまま保持。非ルビ注記をなろうへ移すときは元記法を保持し診断する。診断範囲は元入力座標。

`renderHtml(result)` はエスケープ済みHTML fragmentと診断を返す。左右ルビは親文字を重複させず、反対側はCSS ruby-position:underの入れ子。ルビ状注記はdata属性で識別。非ルビ注記・未解析記法は文字として保持。青空文庫外字やアクセント分解の字形は未解決のまま表示し診断する。全文組版は対象外。実ブラウザの水平/縦書き位置、DOM安全性、公開ESM入口を `npm run test:browser` で検証する。左右ルビのCSS継承による同側配置を防ぐため、反対側の入れ子に通常側ルビがある場合は `ruby-position:over` を明示する。

Node package self-referenceと長い不正入力の復元もテストする。ブラウザ検証はChromeの実際のDOM/計算済みスタイル/矩形を確認する代表テストであり、全ブラウザや本家表示との完全互換を保証しない。

### JO/TAR互換入口（公式モードから分離）
`parseLegacyRuby(source, markers?, options?)` は同じ原文・範囲契約。旧 `parseRubySegments` / `parseRenderableRubySegments` は旧構造 `{type,text,base,ruby}` を返す薄い投影であり、公式モードの上限・丸括弧自動判定は適用しない。必要な任意区切り、上限（未指定/非正値は旧仕様に従い無制限）、厳密な漢字末尾優先・明示的loose選択を実装。標準《》優先で、別ページ区切りは未認識textだけを処理。旧 `normalizeNarouRubyText` は互換入口の結果から暗黙ルビの始点を明示化する。旧textは縦線を含まない設計のため、新規利用には原文を保持する `parseLegacyRuby` を優先する。
根拠: JO `runtime/transform-shared.js` blob `24518621cb7816f8daee6bc67911a14bed74cac6`、TAR `tools/verify_runtime.js` blob `5a7737964cc94afb4a955bb62ae4e6923a9b4fcb` の `verifyRubySharedBehavior`、TAR content.js、JO transform-engine.js/orthography-resolver.jsの実呼出。URL/domain・enabled/hiddenの設定解決は利用側責務。旧Unicode破損を再現しない。未定義の不正構文・改行をまたぐ旧認識・既存consumer全体回帰は別途照合。

### 同期classic scriptの生成
`npm run build:classic` で同一ESM正本から `dist/rubyflam.classic.js` を決定的生成する。ブラウザのclassic scriptは同期で `globalThis.Rubyflam`、CommonJSラッパーでは `module.exports` を提供。生成物はソースから再現し、別の手編集パーサは持たない。Node VMと実Chromeで公開API・代表動作の一致を確認する。既存repoへのsource-lockとファイル配置は#2で決定する。classic生成とnpm registryへの公開は別判定。

### D2b-1 欧文・アクセント範囲
- 青空文庫入力編4-1/5/6（https://www.aozora.gr.jp/aozora-manual/index-input.html ）に基づき、暗黙親文字候補の欧文をラテン・ギリシア・キリールへ拡張し、欧文文字間の記号を親文字範囲に含める。空白・語頭語末記号を無条件に連結せず、複数語をまとめる際は明示縦線を用いる。
- https://www.aozora.gr.jp/annotation/external_character.html と https://www.aozora.gr.jp/accent_separation.html に基づき、マクロン等の分解記号と空白を含む範囲を保全する。分解記号のある欧文の範囲候補として検出し、字形の復号・全組合せ検証は行わない。複数語の分解範囲へ暗黙ルビを推測で適用しない。通常の亀甲括弧の誤認を抑制する。未解決記法の出力診断は保守的なまま維持する。
- 代表境界、公式モード分離、原文座標、変換拒否、10万文字の未閉鎖括弧を回帰化。測定ログは実行環境の参考値であり速度保証ではない。
- なろうの公式未記載条件（文字数の実測単位、一部記号・抑制表示・不正構文）は未照合。過去の第三者報告を現行本家の実測と同一視しない。

### D2b-2 外字分類・複合注記と型契約
公式外字注記一覧 https://www.aozora.gr.jp/annotation/external_character.html とその他 https://www.aozora.gr.jp/annotation/etc.html を根拠とする。外字の原文は保持したまま、明示Unicodeスカラーと限定した既知の名称・漢字構成/水準表記から親文字候補を分類する。全外字を漢字扱いしない。不明分類は診断し、暗黙範囲を推測せず明示ルビを利用できる。外字辞書や字形変換は持ち込まない。
入れ子・重複範囲・非ルビ組版注記が範囲内にある場合は、原文保持と診断を優先し架空の親文字を作らない。独立ルビは維持。後方参照が不透明な注記内部に掛からないようにする。公式の同一親文字左右ルビ・外字を含む開始終了型は維持する。一般的な組版の重複範囲を完全描画する機能ではない。
型検証: `npm run test:types` は利用者と同じpackage自己参照をTypeScriptのstrict/NodeNextで実際に型検査する。CI runnerにtscが存在しなかったため、TypeScript 5.8.3（Apache-2.0）を開発専用に固定し、package-lock.jsonのintegrityをnpm ciで検証してから型検査する。install scriptsは無効。実行依存ゼロは維持し、ライブラリ本体やclassic生成にTypeScriptを組み込まない。型検査のみの開発環境で必要となる。公式/legacyモードの戻り値のformat型、ruby/note/textの識別、旧互換APIおよび不正引数を検証する。長文の実測はrunner参考値、速度保証は設けない。

### D2b-2b 旧実装の直接比較
固定JO blobとRubyflamの同一入力比較（40入力×6 profile/設定、normalizer 40×3）を実施。初期parse差分35/240、normalizer差分18/120。旧JOの結合濁点・旧文字範囲、明示ルビの改行跨ぎ、既存縦線の正規化保持をlegacyだけに修正。比較後parse差分12/240、normalizer差分6/120は絵文字/補助平面漢字の旧破損を正さない限り一致しない意図的変更。比較用旧実装を恒久依存・複製せず、差を生じた入力の代表回帰だけを保持する。公式modeの改行・文字数条件は変更しない。これは代表条件の直接比較であって全consumerや本家の未記載条件の完全互換を意味しない。

### MIT採用と配布境界（2026-12-09）
所有者の明示指定によりRubyflamをMITとする。LICENSEが許諾文の正本。package metadataと生成classicの完全なライセンスバナーをこれに整合させる。JO由来コードの出典は従来の記録を保持し、JO/TAR全体や第三者の素材をMITに変更しない。TypeScriptは開発専用Apache-2.0、WASM等の実行依存はない。`npm run test:package` は隔離した一時ディレクトリでローカルnpm packと展開・利用側importを検証し、公開は行わない。2026-12-13本人承認で初回npm配布を許可し、packageを公開可能な設定へ移行（#34）。配布版0.1.0は仮受入であり、完全互換宣言ではない。ライセンス選択は完了、技術的完全互換の判定とは分離する。

### ルビ距離補正（#16）
`renderHtml(result, {rubyOffsetPx?: number})` の描画専用任意指定。0・省略は旧HTMLと同一。有限の数値をCSS pxで標準位置に対して外向き正/内向き負に移動（小数可）。横書き horizontal-tb、縦書き vertical-rl の両側/注記で同一値。ネイティブruby/rtを維持し、非0の補正はrt内部の通常inline spanに論理方向insetを適用する（#28: WebKitでrt自体のrelativeが無効になる問題への共通修正）。0/省略はspanを生成せず従来HTMLのまま。親文字の位置や解析データを変更しない。字形のインク境界間の絶対距離ではなく、行間の予約も増やさないため、大きな値は他の行や親文字との重なり得る。vertical-lrやiOS Safari実機の座標は未検証。WebKitGTKとChromeで横/縦・両側の読み文字座標を確認する。非有限/非数値は0に縮退し `invalid-ruby-offset` 診断。入力値をCSS文字列として受理しない。確認ページの初期値は暫定-2px、API既定値は0。実行依存追加なし。

### なろう公開実例の照合（#21、2026-12-12）
本家公開の検証記事 https://ncode.syosetu.com/n4252jl/2/ をHTTP200で取得し、実際のruby/rtを現行解析結果と照合（#1の観測記録）。公式ヘルプ上の一般10字制限とは別に、英字・漢字英字混在の暗黙丸括弧ルビ、仮名系20字の明示ルビ、々の丸括弧暗黙不成立を確認。Narou modeの暗黙親文字候補を漢字とASCII/全角英字の連続範囲へ拡張し、々は暗黙除外、明示では許容。仮名系のみ読み上限20、非仮名・親文字上限10を維持。同じ長さ規則を変換判定にも再利用。記事の説明に基づき仮名系の明示丸括弧も認識する。角括弧の暗黙境界、20字判定の全文字種、明示丸括弧の全条件、過長暗黙範囲・記号例外・字数単位等はなお任意入力の本家プレビュー未観測。記事の投稿時入力を新たに実行したものではなく、完全互換宣言はしない。Aozora/legacy modeは旧契約を保持。

## 汎用モード (#24)
`parseRuby(source)` の format は generic。親文字・読みは非空。#26により既定は各60コードポイント、0で項目別無制限（旧#24の無制限既定を変更）。改行をまたぐ不完全構文は認識しない。全半角縦線＋《》、明示≪≫（不等号との競合を避け暗黙では認識しない）、明示丸括弧（任意の読み）、暗黙角括弧（任意の読み）、青空文庫の既存注記・外字、pixiv `[[rb:親文字 > 読み]]`（区切り周辺の空白は除く）、第三者資料による `#親文字__読み__#` を同一走査で認識する。明示指定優先。暗黙親文字は漢字（々等を含む）、欧文・数字の連続を一範囲とし、仮名は同種の連続。欧文の一部内部句読点を許容。異なる範囲解釈が競合する場合の汎用独自規則であり、全サイトの一致を保証しない。暗黙丸括弧は漢字・欧文・数字範囲と仮名読みの組合せに限定（通常の括弧文との曖昧性は残る）。縦線直後の開き括弧は抑制し、text.display と raw を分離して原文復元を維持する。傍点 `《《...》》` はルビではないため原文保持。hash形式の読みが単一中黒の場合も傍点との競合を理由に原文保持・診断する。未知タグ・不正構文は推測で変換しない。既存モードの制限・変換先制限・安全なHTML escapeは不変。pixiv公式 https://www.pixiv.help/hc/ja/articles/235584168 、hash形式は第三者報告 https://kakuyomu.jp/works/1177354054887461010/episodes/1177354054887475663 に基づく汎用対応で、現行サイト直接互換は未確認。

## 設定とサイト別プリセット (#26)
既定→profile→個別指定。各数値は非負の安全な整数、0は無制限、不正値はRangeError。上限はUnicodeコードポイント数（サイト側の厳密な計測単位は未観測）。超過した候補は全体を原文保持・length-limit、切詰めや短い暗黙候補への再解釈はしない。タグ、左ルビ、注記にも適用。maxBaseLength/maxRubyLengthを個別指定すると該当文字種別例外を解除し、maxKanaRubyLength/maxAsciiBaseLength/maxAsciiRubyLengthで明示再設定可。RUBY_PROFILESは読み取り専用。
| profile | 親/読み | 暗黙親 | 丸括弧・特記事項 |
|---|---|---|---|
| generic | 60/60 | 混在 | 明示任意・暗黙仮名、既存混在構文 |
| narou | 10/10（仮名20） | 既存漢字/英字 | 仮名、抑制原文保持、記号制約 |
| aozora | 0/0 | 青空規則 | 注記・全角縦線 |
| kakuyomu / estar | 20/50 | 漢字 | 丸括弧なし、縦線抑制 |
| noveldays | 20/50 | 漢字 | 特殊文字許容リスト |
| novelup | 50/50 | 漢字・半角英数 | 丸括弧・抑制 |
| hameln | 20/20（純半角英数60） | なし | 明示角括弧のみ |
| pixiv | 60/60（本ライブラリの安全既定） | なし | rbタグのみ |
| note / novema | 60/60（安全既定） | なし | 明示角括弧 |
根拠は #23 の公式資料、#21の本家公開例。ハーメルンの混在字数換算、各サイトの細かな漢字範囲・過長時挙動、ノベルアップ＋の丸括弧詳細は未観測。pixiv/note/ノベマの60はサイトの公称値ではない。特殊タグ内専用構文・傍点表示・エディタ操作は対象外。旧parseNarou/parseAozoraは同じprofileを呼ぶ薄い入口、旧legacyは従来契約を維持。変換先の制約は入力profileの上書きとは独立。

### 任意区切り・描画設定（#30）
`markers` は通常の角括弧・丸括弧等のペアリストを置換し、独自ペアは通常角括弧相当の意味となる。 `additionalMarkers` は追加。 `baseMarkers` / `additionalBaseMarkers` は明示親文字開始記号の置換/追加。各記号は非空・改行なしのリテラル文字列、同じ開始記号の重複はエラー。長い開始記号を優先（明示専用は条件成立時のみ候補）。タグ・青空文庫注記が有効な場合の固有構文は通常区切りより優先する。同一開始記号の予約衝突を拒否。上限・文字種・原文復元は既存の規則。 `rubyFontSizePercent` は非負有限数のCSS %、省略または不正値は既存ネイティブ描画（不正値は診断）。0%は非表示相当。距離補正は独立。確認ページの既定50%。旧JO互換の戻り値・緩い範囲・明示失敗時の暗黙再判定・二段階解析は維持。
