import type { ComponentType } from 'react';

export type ToolCategory = 'text' | 'image' | 'utility' | 'developer';

export interface ToolModule {
  id: string;
  name: string;
  shortDescription: string;
  category: ToolCategory;
  /** YYYY-MM-DD — used to enforce the 3-day no-delete rule in PRODUCT_VISION.md */
  addedAt: string;
  /** Semantic key for inline safe SVG icon rendering */
  icon: 'text' | 'image' | 'qr' | 'wrench';
  component: ComponentType;
}
