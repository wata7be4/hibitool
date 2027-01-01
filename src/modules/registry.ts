import type { ToolModule } from '../types/module';
import { CharCounterTool } from './char-counter';
import { CsvFormatterTool } from './csv-formatter';
import { ImageRedactorTool } from './image-redactor';
import { ImageResizerTool } from './image-resizer';
import { JsonFormatterTool } from './json-formatter';
import { OshiCalendarTool } from './oshi-calendar';
import { PasswordGeneratorTool } from './password-generator';
import { QrGeneratorTool } from './qr-generator';
import { TextDiffTool } from './text-diff';
import { TextMaskerTool } from './text-masker';

export const MAX_MODULES = 12;

export const TOOL_MODULES: readonly ToolModule[] = [
  {
    id: 'char-counter',
    name: '文字数・行数カウント',
    shortDescription:
      '文字数・改行除外・空白除外・行数・段落数・バイト数・原稿用紙換算をリアルタイム集計。',
    category: 'text',
    addedAt: '2026-12-28',
    icon: 'text',
    keywords: ['文字', '行数', 'バイト', '原稿用紙', '絵文字', 'count', 'text', 'utf8'],
    highlights: ['書記素・絵文字対応', '目標進捗バー'],
    component: CharCounterTool,
  },
  {
    id: 'text-diff',
    name: 'テキスト差分比較（Diff）',
    shortDescription:
      '2つの文章や設定テキストを行単位・文字単位でブラウザ内比較。統合・左右ビューやUnified Diff出力に対応。',
    category: 'text',
    addedAt: '2026-12-28',
    icon: 'text',
    keywords: ['差分', 'diff', '比較', '文章', 'テキスト', '変更', 'compare', 'merge'],
    highlights: ['行内文字ハイライト', '統合 / 左右表示'],
    component: TextDiffTool,
  },
  {
    id: 'text-masker',
    name: '個人情報・機密マスキング',
    shortDescription:
      'メール・電話番号・クレカ番号・APIキー・任意NGワードをブラウザ内だけで自動検出し、AI共有や社外共有向けに伏せ字化。',
    category: 'text',
    addedAt: '2026-12-29',
    icon: 'text',
    keywords: [
      'マスク',
      '伏せ字',
      '個人情報',
      'pii',
      '機密',
      '匿名化',
      'redact',
      'mask',
      'メール',
      '電話',
      'apiキー',
      'ai',
    ],
    highlights: ['AI共有用連番タグ', '任意ワード対応'],
    component: TextMaskerTool,
  },
  {
    id: 'csv-formatter',
    name: 'CSV / TSV 表ビューア＆変換',
    shortDescription:
      'Shift_JIS・UTF-8の文字化けを解消して表で確認。CSV・TSV・Markdown表・JSON変換やExcel向けBOM付き保存もブラウザ内だけで完結。',
    category: 'text',
    addedAt: '2026-12-31',
    icon: 'text',
    keywords: [
      'csv',
      'tsv',
      'excel',
      'shift_jis',
      'sjis',
      '文字化け',
      '表',
      'テーブル',
      'markdown',
      'json',
      '変換',
      '整形',
    ],
    highlights: ['Shift_JIS文字化け解消', 'MD表 / JSON / Excel保存'],
    component: CsvFormatterTool,
  },
  {
    id: 'json-formatter',
    name: 'JSON 整形・エラー診断・ツリー',
    shortDescription:
      'APIレスポンスや設定JSONを端末内だけで整形・圧縮・構文診断。JSONC修復、JSONL変換、ツリー検索・パスコピーにも対応。',
    category: 'text',
    addedAt: '2027-01-02',
    icon: 'text',
    keywords: [
      'json',
      'jsonl',
      'ndjson',
      'jsonc',
      '整形',
      'フォーマット',
      '圧縮',
      'minify',
      '構文',
      'エラー',
      'ツリー',
      'jsonpath',
      'unicode',
    ],
    highlights: ['構文エラー位置診断', 'ツリー検索・JSONL対応'],
    component: JsonFormatterTool,
  },
  {
    id: 'image-resizer',
    name: '画像リサイズ・形式変換',
    shortDescription:
      'ブラウザ内だけで縮小・PDF / WebP / JPEG / PNG / AVIF / BMP / ICO 変換。EXIF も自動削除。',
    category: 'image',
    addedAt: '2026-12-28',
    icon: 'image',
    keywords: [
      '画像',
      'リサイズ',
      '縮小',
      '変換',
      'pdf',
      'heic',
      'heif',
      'iphone',
      'avif',
      'bmp',
      'ico',
      'webp',
      'jpeg',
      'png',
      'exif',
      '圧縮',
      'image',
    ],
    highlights: ['PDF / AVIF / ICO対応', 'EXIF自動削除'],
    component: ImageResizerTool,
  },
  {
    id: 'image-redactor',
    name: '画像モザイク・ぼかし・黒塗り',
    shortDescription:
      'スクショや写真の個人情報・顔・住所をブラウザ内だけでモザイク・ぼかし・黒塗り加工。保存時にEXIFも自動削除。',
    category: 'image',
    addedAt: '2027-01-01',
    icon: 'image',
    keywords: [
      'モザイク',
      'ぼかし',
      '黒塗り',
      '白塗り',
      '目隠し',
      '画像',
      'スクショ',
      '個人情報',
      'プライバシー',
      'exif',
      'mosaic',
      'blur',
      'redact',
    ],
    highlights: ['モザイク / ぼかし / 黒塗り', 'EXIF自動削除・Undo可'],
    component: ImageRedactorTool,
  },
  {
    id: 'qr-generator',
    name: 'QRコード生成',
    shortDescription:
      'URL・テキスト・Wi-Fi 接続情報を端末内で QR 化。コントラスト警告つきで PNG/SVG 保存。',
    category: 'utility',
    addedAt: '2026-12-28',
    icon: 'qr',
    keywords: ['qr', 'QRコード', 'wifi', 'URL', 'svg', 'png', 'バーコード'],
    highlights: ['Wi-Fi QR対応', 'PNG / SVG'],
    component: QrGeneratorTool,
  },
  {
    id: 'password-generator',
    name: 'パスワード生成・強度診断',
    shortDescription:
      'crypto.getRandomValues による端末内乱数生成と、エントロピー・弱点パターン診断を完全ローカルで実行。',
    category: 'utility',
    addedAt: '2026-12-28',
    icon: 'wrench',
    keywords: ['パスワード', '生成', '強度', 'セキュリティ', '乱数', 'crypto', 'password'],
    highlights: ['CSPRNG端末内生成', '強度・弱点診断'],
    component: PasswordGeneratorTool,
  },
  {
    id: 'oshi-calendar',
    name: '推し活情報カレンダー',
    shortDescription:
      '複数の推しのTV・ラジオ・雑誌・ライブ・チケット締切を端末内だけで管理。公式文面からの自動まとめや.ics通知出力に対応。',
    category: 'utility',
    addedAt: '2026-12-30',
    icon: 'wrench',
    keywords: [
      '推し活',
      'カレンダー',
      '予定',
      'ライブ',
      'チケット',
      '締切',
      'テレビ',
      'ラジオ',
      '雑誌',
      'ics',
      '通知',
      'oshi',
      'calendar',
    ],
    highlights: ['公式文面の自動まとめ', 'リマインド / .ics出力'],
    component: OshiCalendarTool,
  },
];

export function getToolModuleById(id: string): ToolModule | undefined {
  return TOOL_MODULES.find((mod) => mod.id === id);
}

/**
 * ツール統合・改名時の旧ID → 新ID リダイレクトマップ。
 * 統合後も既存ブックマーク（#/tool/<old-id>）を壊さないために使用する。
 */
export const LEGACY_TOOL_REDIRECTS: Readonly<Record<string, string>> = {};

export function resolveToolModule(
  id: string,
): { module: ToolModule; redirectedFrom?: string } | undefined {
  const direct = getToolModuleById(id);
  if (direct) {
    return { module: direct };
  }
  const mappedId = LEGACY_TOOL_REDIRECTS[id];
  if (mappedId) {
    const target = getToolModuleById(mappedId);
    if (target) {
      return { module: target, redirectedFrom: id };
    }
  }
  return undefined;
}
