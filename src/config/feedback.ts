export const FEEDBACK_CONFIG = {
  /**
   * Googleフォームの公開URLを設定する差し替え口
   * 例: https://docs.google.com/forms/d/e/1FAIpQLSc.../viewform
   * 自動で ?embedded=true が付与され、このページ内に直接埋め込み表示されます。
   * ビルド時環境変数 VITE_FEEDBACK_FORM_URL が指定されていればそちらを優先します。
   */
  formUrl: '',
  spreadsheetNote:
    'Googleフォームの送信内容は連携スプレッドシートにのみ保存され、毎朝 2:00（JST）頃の自動進化ジョブで未処理行を確認します。ツール本体への入力内容・画像は一切送信されません。',
} as const;

export function toGoogleFormEmbedUrl(rawUrl: string): {
  embedUrl: string | null;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { embedUrl: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      embedUrl: null,
      error: '正しい URL 形式（https://docs.google.com/forms/...）を入力してください。',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      embedUrl: null,
      error: 'セキュリティのため https:// で始まる URL のみ埋め込みできます。',
    };
  }

  if (parsed.hostname === 'forms.gle') {
    return {
      embedUrl: null,
      error:
        '短縮 URL（forms.gle）は iframe 埋め込み非対応です。ブラウザで開いた先の「https://docs.google.com/forms/d/e/.../viewform」URL を使用してください。',
    };
  }

  if (parsed.hostname !== 'docs.google.com' || !parsed.pathname.startsWith('/forms/')) {
    return {
      embedUrl: null,
      error: 'Googleフォーム（docs.google.com/forms/...）の URL のみ埋め込みに対応しています。',
    };
  }

  parsed.searchParams.delete('usp');
  parsed.searchParams.set('embedded', 'true');

  return { embedUrl: parsed.toString() };
}

export function getConfiguredFeedbackEmbedUrl(): string | null {
  const envUrl = import.meta.env.VITE_FEEDBACK_FORM_URL as string | undefined;
  const candidate = envUrl ?? FEEDBACK_CONFIG.formUrl;
  return toGoogleFormEmbedUrl(candidate).embedUrl;
}
