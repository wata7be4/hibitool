/**
 * 日々ツール ご意見・機能リクエスト受信 Webアプリ（Google Apps Script）
 *
 * 使い方（約30秒・ID書き換え不要）:
 * 1. スプレッドシート「日々ツール ご意見・機能リクエスト」を開く
 * 2. 上部メニュー「拡張機能」→「Apps Script」を開く
 * 3. 既存のコードをすべて削除し、このファイルの内容を貼り付けて保存（Ctrl+S / ⌘S）
 * 4. 右上「デプロイ」→「新しいデプロイ」→ 種類の歯車アイコン「ウェブアプリ」を選択
 *    - 実行するユーザー: 自分
 *    - アクセスできるユーザー: 全員
 * 5. 「デプロイ」を押し、表示された https://script.google.com/macros/s/.../exec URL を
 *    日々ツールの src/config/feedback.ts の gasEndpointUrl に設定する
 */

const SHEET_NAME = 'responses';
const HEADERS = [
  'timestamp',
  'category',
  'title',
  'detail',
  'target_tool',
  'status',
  'processed_at',
  'note',
];
const ALLOWED_CATEGORIES = ['機能リクエスト', '改善要望', '不具合報告'];

function sanitizeCell(value, maxLength) {
  const raw = String(value || '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);

  // スプレッドシート数式インジェクション対策（先頭が = + - @ の場合にエスケープ）
  if (/^[=+\-@]/.test(raw)) {
    return "'" + raw;
  }
  return raw;
}

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function jsonOutput(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function doGet() {
  return jsonOutput({ ok: true, service: 'hibitool-feedback' });
}

function doPost(e) {
  try {
    const params = (e && e.parameter) || {};

    // ボット対策ハニーポット: 隠し項目に入力があれば記録せず正常終了する
    if (params.website && String(params.website).trim() !== '') {
      return jsonOutput({ ok: true });
    }

    const rawCategory = sanitizeCell(params.category, 30);
    const category = ALLOWED_CATEGORIES.includes(rawCategory)
      ? rawCategory
      : '機能リクエスト';
    const title = sanitizeCell(params.title, 120);
    const detail = sanitizeCell(params.detail, 1500);
    const targetTool = sanitizeCell(params.target_tool, 80) || '新規ツール希望';

    if (!title || !detail) {
      return jsonOutput({ ok: false, error: 'title and detail are required' });
    }

    const timestamp = Utilities.formatDate(
      new Date(),
      'Asia/Tokyo',
      'yyyy-MM-dd HH:mm:ss',
    );

    const sheet = getOrCreateSheet();
    sheet.appendRow([timestamp, category, title, detail, targetTool, 'pending', '', '']);

    return jsonOutput({ ok: true });
  } catch (err) {
    return jsonOutput({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
