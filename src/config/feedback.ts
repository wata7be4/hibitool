export const FEEDBACK_CATEGORIES = [
  '機能リクエスト',
  '改善要望',
  '不具合報告',
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_MAX_TITLE = 120;
export const FEEDBACK_MAX_DETAIL = 1500;
export const FEEDBACK_KEEP_TITLE_PREFIX = '【残してほしい】';

export type FeedbackIntent = 'request' | 'improve' | 'keep';

export function buildFeedbackHref(toolId: string, intent: 'keep' | 'improve'): string {
  return `#/feedback?tool=${encodeURIComponent(toolId)}&intent=${intent}`;
}

export function parseFeedbackRouteParams(rawQuery: string): {
  toolId?: string;
  intent?: FeedbackIntent;
} {
  const params = new URLSearchParams(rawQuery);
  const rawTool = params.get('tool')?.trim();
  const rawIntent = params.get('intent')?.trim();
  const intent: FeedbackIntent | undefined =
    rawIntent === 'request' || rawIntent === 'improve' || rawIntent === 'keep'
      ? rawIntent
      : undefined;

  return {
    toolId: rawTool ? rawTool : undefined,
    intent,
  };
}

export function buildFeedbackPreset(
  toolName: string | undefined,
  intent: FeedbackIntent | undefined,
): {
  category: FeedbackCategory;
  targetTool: string;
  title: string;
  detail: string;
} {
  if (intent === 'keep' && toolName) {
    return {
      category: '改善要望',
      targetTool: toolName,
      title: `${FEEDBACK_KEEP_TITLE_PREFIX}${toolName}`,
      detail: 'よく使っているので、上限整理の際も残してほしいです。',
    };
  }
  if (intent === 'improve' && toolName) {
    return {
      category: '改善要望',
      targetTool: toolName,
      title: '',
      detail: '',
    };
  }
  return {
    category: '機能リクエスト',
    targetTool: toolName ?? '新規ツール希望',
    title: '',
    detail: '',
  };
}

export const FEEDBACK_CONFIG = {
  /**
   * Google Apps Script ウェブアプリの公開URL（/exec で終わる URL）を設定する差し替え口
   * 例: https://script.google.com/macros/s/AKfycb.../exec
   * ビルド時環境変数 VITE_FEEDBACK_GAS_URL が指定されていればそちらを優先します。
   */
  gasEndpointUrl:
    'https://script.google.com/macros/s/AKfycbyKp-U4y9Ysv3zTuytlfne7UtxXk3hBDFdWDxgsG4np_x9msdMz-fgkVKa55R5IaMaBGA/exec',
  /** 自動作成済みの連携スプレッドシートID（クライアントからは直接アクセスしません） */
  spreadsheetId: '10DXifr4mEevciesjaew-CuDDwOoPBM5KzNtM8z-6UgM',
  spreadsheetNote:
    '送信されたご意見のみが管理用スプレッドシート（responses タブ）に記録され、毎朝 2:00（JST）頃の自動進化で確認します。ツール本体への入力内容・画像は一切送信されません。',
} as const;

export function validateGasEndpointUrl(rawUrl: string): {
  endpointUrl: string | null;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { endpointUrl: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      endpointUrl: null,
      error: '正しい URL 形式（https://script.google.com/macros/s/.../exec）を入力してください。',
    };
  }

  if (parsed.protocol !== 'https:' || parsed.hostname !== 'script.google.com') {
    return {
      endpointUrl: null,
      error: 'Google Apps Script（https://script.google.com/macros/s/.../exec）の URL のみ指定できます。',
    };
  }

  if (!/^\/macros\/(?:u\/\d+\/)?s\/[^/]+\/exec$/.test(parsed.pathname)) {
    if (parsed.pathname.endsWith('/dev')) {
      return {
        endpointUrl: null,
        error: 'テスト用 URL（/dev）ではなく、デプロイ済みの公開 URL（/exec）を使用してください。',
      };
    }
    return {
      endpointUrl: null,
      error: 'URL の末尾は /exec である必要があります（デプロイ画面の「ウェブアプリ URL」をコピーしてください）。',
    };
  }

  return { endpointUrl: parsed.toString() };
}

export function getConfiguredFeedbackEndpointUrl(): string | null {
  const envUrl = import.meta.env.VITE_FEEDBACK_GAS_URL as string | undefined;
  const candidate = envUrl ?? FEEDBACK_CONFIG.gasEndpointUrl;
  return validateGasEndpointUrl(candidate).endpointUrl;
}

export function validateFeedbackSubmission(input: {
  category: string;
  title: string;
  detail: string;
}): { valid: boolean; error?: string } {
  if (!(FEEDBACK_CATEGORIES as readonly string[]).includes(input.category)) {
    return { valid: false, error: '種別を選択してください。' };
  }
  const titleLen = input.title.trim().length;
  if (titleLen === 0) {
    return { valid: false, error: 'タイトルを入力してください。' };
  }
  if (titleLen > FEEDBACK_MAX_TITLE) {
    return { valid: false, error: `タイトルは ${FEEDBACK_MAX_TITLE} 文字以内で入力してください。` };
  }
  const detailLen = input.detail.trim().length;
  if (detailLen === 0) {
    return { valid: false, error: '詳細内容を入力してください。' };
  }
  if (detailLen > FEEDBACK_MAX_DETAIL) {
    return { valid: false, error: `詳細内容は ${FEEDBACK_MAX_DETAIL} 文字以内で入力してください。` };
  }
  return { valid: true };
}
