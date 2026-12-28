import type { ToolModule } from '../types/module';
import { CharCounterTool } from './char-counter';
import { ImageResizerTool } from './image-resizer';
import { QrGeneratorTool } from './qr-generator';

export const MAX_MODULES = 12;

export const TOOL_MODULES: readonly ToolModule[] = [
  {
    id: 'char-counter',
    name: '文字数・行数カウント',
    shortDescription:
      '文字数・改行除外・空白除外・行数・段落数・バイト数・原稿用紙換算をリアルタイムで集計します。絵文字も1文字として正確にカウント。',
    category: 'text',
    addedAt: '2026-12-28',
    icon: 'text',
    component: CharCounterTool,
  },
  {
    id: 'image-resizer',
    name: '画像リサイズ・形式変換',
    shortDescription:
      '画像をブラウザ内だけで縮小・WebP/JPEG/PNG変換します。再エンコード時にEXIFメタデータも自動で取り除かれるため安心です。',
    category: 'image',
    addedAt: '2026-12-28',
    icon: 'image',
    component: ImageResizerTool,
  },
  {
    id: 'qr-generator',
    name: 'QRコード生成',
    shortDescription:
      'URL・テキスト・Wi-Fi接続情報からQRコードを端末内で生成。コントラスト警告つきでPNG/SVG形式の保存にも対応します。',
    category: 'utility',
    addedAt: '2026-12-28',
    icon: 'qr',
    component: QrGeneratorTool,
  },
];

export function getToolModuleById(id: string): ToolModule | undefined {
  return TOOL_MODULES.find((mod) => mod.id === id);
}
