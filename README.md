# ヒビツール（hibitool）

登録不要・完全ブラウザ完結（ツール本体のデータ送信ゼロ）で、毎朝 2:00（JST）頃に AI が少しずつ育てるプライバシー道具箱です。

- **公開URL（GitHub Pages）**: https://wata7be4.github.io/hibitool/
- **自動更新ルール**: [PRODUCT_VISION.md](./PRODUCT_VISION.md) / [GEMINI.md](./GEMINI.md)
- **進化ログ**: [EVOLUTION_LOG.md](./EVOLUTION_LOG.md)
- **ご意見フォーム連携仕様**: [docs/FEEDBACK_SPEC.md](./docs/FEEDBACK_SPEC.md)
- **自動実行（`/automation`）設定手順**: [docs/AUTOMATION_SETUP.md](./docs/AUTOMATION_SETUP.md)

## 初期同梱ツール
- **文字数・行数カウント**（`char-counter`）：絵文字（書記素単位）・改行除外・空白除外・行数・段落数・UTF-8バイト数・原稿用紙換算（サンプル文章ワンクリック体験つき）
- **画像リサイズ・形式変換**（`image-resizer`）：ブラウザ内 Canvas で縮小・WebP/JPEG/PNG変換（EXIF自動削除・サンプル画像自動生成つき）
- **QRコード生成**（`qr-generator`）：テキスト/URL・Wi-Fi接続対応、コントラスト警告つき、PNG/SVG保存

## 主な体験機能
- **次回 02:00 JST 自動進化カウントダウン** と稼働スロット可視化（12スロット）
- **ゼロ送信ライブ検証（Performance API 実測）**：ヘッダーまたはコンソールから、このタブで外部通信が 0 件であることをリアルタイムに確認
- **クイック検索コマンドパレット（`⌘K` / `Ctrl+K`）**：ツール検索・テーマ切替・検証画面起動をキーボードで完結
- **ローカルピン留め・絞り込み・ライト/ダーク切替**：すべて端末内 `localStorage` のみで完結
- **ネイティブ埋め込みご意見フォーム**：ヒビツール統一デザインのフォームから GAS ウェブアプリ経由で Googleスプレッドシート（`responses` タブ）へ直接送信（設定は [docs/FEEDBACK_SPEC.md](./docs/FEEDBACK_SPEC.md)）

## ローカル開発コマンド
```bash
npm install
npm run dev       # 開発サーバー
npm run verify    # 不変条件チェック + Vitest + 型チェック + 本番ビルド
npm run preview   # 本番ビルドのローカルプレビュー
```

## プライバシーと実験的サービスについて
- ツール本体に入力したテキスト・画像・設定値はブラウザ内でのみ処理され、外部サーバーへ送信されません。
- ご意見フォームを導入された場合のみ、送信されたフォーム内容が連携スプレッドシートに記録されます。
- 実験的なサービスのため、機能は予告なく変更・削除される可能性があります。
