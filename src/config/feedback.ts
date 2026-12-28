export const FEEDBACK_CONFIG = {
  /**
   * Googleフォームの公開URLを設定する差し替え口（例: https://docs.google.com/forms/d/e/.../viewform）
   * ビルド時環境変数 VITE_FEEDBACK_FORM_URL が指定されていればそちらを優先します。
   */
  formUrl: '',
  spreadsheetNote:
    'Googleフォームの送信内容は連携スプレッドシートにのみ保存され、毎朝 2:00（JST）頃の自動進化ジョブで未処理行を確認します。ツール本体への入力内容・画像は一切送信されません。',
} as const;

export function getFeedbackFormUrl(): string | null {
  const envUrl = import.meta.env.VITE_FEEDBACK_FORM_URL as string | undefined;
  const candidate = (envUrl ?? FEEDBACK_CONFIG.formUrl).trim();
  if (!candidate || !candidate.startsWith('https://')) {
    return null;
  }
  return candidate;
}
