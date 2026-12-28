export const MAX_QR_LENGTH = 2000;

export type WifiEncryption = 'WPA' | 'WEP' | 'nopass';
export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export interface WifiPayloadInput {
  ssid: string;
  password: string;
  encryption: WifiEncryption;
  hidden: boolean;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function validateQrInput(text: string): { valid: boolean; reason?: string } {
  if (!text.trim()) {
    return { valid: false, reason: 'QRコードにするテキストまたはURLを入力してください。' };
  }
  if (text.length > MAX_QR_LENGTH) {
    return {
      valid: false,
      reason: `文字数が上限（${MAX_QR_LENGTH.toLocaleString()}文字）を超えています。`,
    };
  }
  return { valid: true };
}

export function escapeWifiField(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/:/g, '\\:')
    .replace(/"/g, '\\"');
}

export function buildWifiPayload(input: WifiPayloadInput): string {
  const ssid = input.ssid.trim();
  if (!ssid) return '';
  const escapedSsid = escapeWifiField(ssid);
  const escapedPassword = input.encryption === 'nopass' ? '' : escapeWifiField(input.password);
  const hiddenFlag = input.hidden ? 'H:true;' : 'H:false;';
  return `WIFI:T:${input.encryption};S:${escapedSsid};P:${escapedPassword};${hiddenFlag};`;
}

export function parseHexColor(hex: string): RgbColor | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return {
      r: Number.parseInt(cleaned[0] + cleaned[0], 16),
      g: Number.parseInt(cleaned[1] + cleaned[1], 16),
      b: Number.parseInt(cleaned[2] + cleaned[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: Number.parseInt(cleaned.slice(0, 2), 16),
      g: Number.parseInt(cleaned.slice(2, 4), 16),
      b: Number.parseInt(cleaned.slice(4, 6), 16),
    };
  }
  return null;
}

function relativeLuminance(rgb: RgbColor): number {
  const toLinear = (channel: number): number => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

export function calculateContrastRatio(fgHex: string, bgHex: string): number {
  const fg = parseHexColor(fgHex);
  const bg = parseHexColor(bgHex);
  if (!fg || !bg) return 0;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function evaluateQrContrast(fgHex: string, bgHex: string): {
  ratio: number;
  safe: boolean;
  inverted: boolean;
  warning?: string;
} {
  const fg = parseHexColor(fgHex);
  const bg = parseHexColor(bgHex);
  if (!fg || !bg) {
    return { ratio: 0, safe: false, inverted: false, warning: '有効なHEXカラーを指定してください。' };
  }
  const fgLum = relativeLuminance(fg);
  const bgLum = relativeLuminance(bg);
  const ratio = calculateContrastRatio(fgHex, bgHex);
  const inverted = fgLum > bgLum;

  if (ratio < 3) {
    return {
      ratio,
      safe: false,
      inverted,
      warning: `コントラスト比が低すぎます（${ratio}:1）。読み取れない可能性があります。`,
    };
  }
  if (inverted) {
    return {
      ratio,
      safe: false,
      inverted: true,
      warning: '背景色より前景色が明るいため、一部のカメラアプリで読み取りにくくなる場合があります。',
    };
  }
  return { ratio, safe: true, inverted: false };
}

export function buildQrFilename(label: string, ext: 'png' | 'svg'): string {
  const cleaned = label
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const base = cleaned || 'qrcode';
  return `hibitool-${base}.${ext}`;
}
