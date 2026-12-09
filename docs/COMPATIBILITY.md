# Rubyflam 構文適合・実装境界（B1）

## 根拠

- 小説家になろう「ルビの挿入」 https://syosetu.com/helpcenter/helppage/helppageid/42/
- 青空文庫入力編 4-1 https://www.aozora.gr.jp/aozora-manual/index-input.html
- 青空文庫注記一覧 https://www.aozora.gr.jp/annotation/etc.html
- JO移植元: `japanese-orthography/runtime/transform-shared.js` blob `24518621cb7816f8daee6bc67911a14bed74cac6`、commit `14a567b31d655b98e4ebeb5a9e2bcf348f66ec39`。文字種・文字数・明示/暗黙範囲判定の知識を再利用。元文UTF-16位置を走査時に保持し、旧正規化処理とUI設定は持ち込まない。JO #14/PR #17、Rubyflam #1の由来・検証記録参照。
- WASMは実行依存としない（Rubyflam #1の2026-12-09比較検証）。

## B1契約

parseNarou/parseAozora は同期、入力はJS文字列。原文の非重複・全域分割を `segments` として返す。spanはUTF-16半開区間。rawは元文の対応範囲そのもの。rubyは別途親文字・読みの範囲を持つ。restoreOriginalは全rawを連結。文字数の判定は暫定コードポイント単位とし、なろう本家の非明記挙動と区別する。

| 範囲 | 適合ケース | 状態 |
|---|---|---|
| なろう | 明示全半角、漢字仮名の暗黙、半全角丸括弧、抑制、10文字 | 基本fixtureを実装 |
| 青空文庫 | 全角縦線、単一文字種、特殊漢字、欧文、複数ルビ、10字超 | 基本fixtureを実装 |
| 共通 | 原文保持、絵文字、補助平面漢字、不閉記号 | 回帰fixtureを実装 |
| 青空文庫外字・アクセント・左右ルビ・ルビ状注記 | 公式注記一覧 | B2未実装 |
| JO拡張 | 任意区切り・緩い暗黙範囲・上限設定 | 実consumer移行で必要な契約を限定して実装 |
| 未記載境界 | なろうの記号例外・字数単位・縦線抑制の表示・改行/重複記号・不正構文 | 本家未実測。現段階の方針をfixture化し、完全互換とは称さない |
| 出力 | 相互変換・HTML | C未実装 |

実行: Node 22以上で `npm test`。外部依存・ビルドは不要。ブラウザの実動作、既存consumer回帰、ライセンス選択・配布は別途受入。テストは実行結果をPRで確認する。
