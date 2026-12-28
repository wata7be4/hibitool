export type MaskCategory =
  | 'custom'
  | 'apiKey'
  | 'creditCard'
  | 'email'
  | 'phone'
  | 'postalCode'
  | 'ipv4'
  | 'url';

export type MaskStyle = 'numberedTag' | 'categoryTag' | 'bullets';

export interface MaskRuleOptions {
  email: boolean;
  phone: boolean;
  postalCode: boolean;
  creditCard: boolean;
  ipv4: boolean;
  apiKey: boolean;
  url: boolean;
  customWords: string;
  ignoreCaseCustom: boolean;
}

export const DEFAULT_MASK_OPTIONS: MaskRuleOptions = {
  email: true,
  phone: true,
  postalCode: true,
  creditCard: true,
  ipv4: true,
  apiKey: true,
  url: false,
  customWords: '',
  ignoreCaseCustom: true,
};

export interface MaskMatch {
  start: number;
  end: number;
  category: MaskCategory;
  original: string;
}

export type MaskedSegment =
  | { kind: 'plain'; text: string }
  | { kind: 'masked'; category: MaskCategory; original: string; replacement: string };

export interface MaskMappingEntry {
  replacement: string;
  original: string;
  category: MaskCategory;
  count: number;
}

export interface MaskResult {
  maskedText: string;
  segments: MaskedSegment[];
  counts: Record<MaskCategory, number>;
  totalMatches: number;
  mappings: MaskMappingEntry[];
}

export const CATEGORY_META: Record<
  MaskCategory,
  { label: string; tagJa: string; tagEn: string; priority: number }
> = {
  custom: { label: '任意ワード', tagJa: '伏せ字', tagEn: 'MASK', priority: 8 },
  apiKey: { label: 'APIキー・トークン', tagJa: 'トークン/鍵', tagEn: 'SECRET', priority: 7 },
  creditCard: { label: 'カード番号', tagJa: 'カード番号', tagEn: 'CARD', priority: 6 },
  email: { label: 'メールアドレス', tagJa: 'メール', tagEn: 'EMAIL', priority: 5 },
  phone: { label: '電話番号', tagJa: '電話番号', tagEn: 'PHONE', priority: 4 },
  postalCode: { label: '郵便番号', tagJa: '郵便番号', tagEn: 'POSTAL', priority: 3 },
  ipv4: { label: 'IPv4アドレス', tagJa: 'IPアドレス', tagEn: 'IP', priority: 2 },
  url: { label: 'URL', tagJa: 'URL', tagEn: 'URL', priority: 1 },
};

interface CandidateMatch extends MaskMatch {
  priority: number;
}

export function isValidLuhn(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  if (/^(\d)\1+$/.test(digits)) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function isPlausibleCreditCard(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, '');
  if (!/^(?:4|5[1-5]|2[2-7]|3|6)/.test(digits)) return false;
  return isValidLuhn(digits);
}

export function parseCustomWords(raw: string): string[] {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const part of raw.split(/[\r\n,、]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      words.push(trimmed);
    }
  }
  return words.sort((a, b) => b.length - a.length);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectRegexMatches(
  text: string,
  regex: RegExp,
  category: MaskCategory,
  validate?: (value: string) => boolean,
): CandidateMatch[] {
  const matches: CandidateMatch[] = [];
  const priority = CATEGORY_META[category].priority;
  const globalRegex = new RegExp(
    regex.source,
    regex.flags.includes('g') ? regex.flags : `${regex.flags}g`,
  );

  let match: RegExpExecArray | null;
  while ((match = globalRegex.exec(text)) !== null) {
    const value = match[0];
    if (!value) {
      globalRegex.lastIndex += 1;
      continue;
    }
    if (validate && !validate(value)) {
      continue;
    }
    matches.push({
      start: match.index,
      end: match.index + value.length,
      category,
      original: value,
      priority,
    });
  }

  return matches;
}

function trimTrailingUrlPunctuation(rawUrl: string): string {
  return rawUrl.replace(/[.,;:!?)\]}>」』）】]+$/u, '');
}

function isPlausibleJapanesePhone(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, '');
  if (candidate.startsWith('+81')) {
    return digits.length >= 11 && digits.length <= 13;
  }
  if (digits.length !== 10 && digits.length !== 11) {
    return false;
  }
  if (/^0{4,}/.test(digits)) {
    return false;
  }
  // 11-digit Japanese numbers are mobile/IP/VoIP (050, 070, 080, 090) or 0120/0800 toll-free (10/11)
  if (digits.length === 11 && !/^(0[5789]0|0800)/.test(digits)) {
    return false;
  }
  return true;
}

export function detectSensitiveMatches(text: string, options: MaskRuleOptions): MaskMatch[] {
  if (!text) return [];

  const candidates: CandidateMatch[] = [];

  if (options.customWords.trim()) {
    const words = parseCustomWords(options.customWords);
    if (words.length > 0) {
      const pattern = words.map(escapeRegExp).join('|');
      const flags = options.ignoreCaseCustom ? 'gi' : 'g';
      candidates.push(...collectRegexMatches(text, new RegExp(pattern, flags), 'custom'));
    }
  }

  if (options.apiKey) {
    const apiPatterns = [
      /\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*/g,
      /\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
      /\bsk-(?:proj-|ant-api\d+-)?[A-Za-z0-9_-]{20,}\b/g,
      /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g,
      /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
      /\bAIza[0-9A-Za-z_-]{35}\b/g,
      /\bAKIA[0-9A-Z]{16}\b/g,
      /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
      /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    ];
    for (const pattern of apiPatterns) {
      candidates.push(...collectRegexMatches(text, pattern, 'apiKey'));
    }
  }

  if (options.creditCard) {
    candidates.push(
      ...collectRegexMatches(
        text,
        /(?<![\dA-Za-z])(?:\d[ -]?){12,18}\d(?![\dA-Za-z])/g,
        'creditCard',
        isPlausibleCreditCard,
      ),
    );
  }

  if (options.email) {
    candidates.push(
      ...collectRegexMatches(
        text,
        /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
        'email',
      ),
    );
  }

  if (options.phone) {
    const hyphenatedPhone =
      /(?<![\dA-Za-z-])(?:\+81-[1-9]\d{0,3}-\d{1,4}-\d{3,4}|0[5789]0-\d{4}-\d{4}|0120-\d{3}-\d{3}|0800-\d{3}-\d{4}|0\d{1,4}-\d{1,4}-\d{3,4})(?![\dA-Za-z-])/g;
    const compactPhone = /(?<![\d〒-])0(?:[5789]0\d{8}|120\d{6}|800\d{7}|[1-9]\d{8})(?![\d-])/g;

    candidates.push(
      ...collectRegexMatches(text, hyphenatedPhone, 'phone', isPlausibleJapanesePhone),
      ...collectRegexMatches(text, compactPhone, 'phone', isPlausibleJapanesePhone),
    );
  }

  if (options.postalCode) {
    candidates.push(
      ...collectRegexMatches(
        text,
        /(?:〒\s*\d{3}-\d{4}|(?<![\d-])\d{3}-\d{4}(?![\d-]))/g,
        'postalCode',
      ),
    );
  }

  if (options.ipv4) {
    candidates.push(
      ...collectRegexMatches(
        text,
        /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])/g,
        'ipv4',
      ),
    );
  }

  if (options.url) {
    const rawUrlMatches = collectRegexMatches(
      text,
      /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/g,
      'url',
    );
    for (const item of rawUrlMatches) {
      const cleaned = trimTrailingUrlPunctuation(item.original);
      if (cleaned.length > 'https://'.length) {
        candidates.push({
          ...item,
          end: item.start + cleaned.length,
          original: cleaned,
        });
      }
    }
  }

  // Sort by earliest start, then highest priority, then longest match
  candidates.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.priority !== b.priority) return b.priority - a.priority;
    return b.end - b.start - (a.end - a.start);
  });

  const resolved: MaskMatch[] = [];
  let cursor = 0;
  for (const item of candidates) {
    if (item.start < cursor) continue;
    resolved.push({
      start: item.start,
      end: item.end,
      category: item.category,
      original: item.original,
    });
    cursor = item.end;
  }

  return resolved;
}

function createEmptyCounts(): Record<MaskCategory, number> {
  return {
    custom: 0,
    apiKey: 0,
    creditCard: 0,
    email: 0,
    phone: 0,
    postalCode: 0,
    ipv4: 0,
    url: 0,
  };
}

function formatBulletMask(original: string): string {
  const length = Math.min(Math.max(original.length, 4), 12);
  return '●'.repeat(length);
}

export function maskSensitiveText(
  text: string,
  options: MaskRuleOptions = DEFAULT_MASK_OPTIONS,
  style: MaskStyle = 'numberedTag',
): MaskResult {
  const counts = createEmptyCounts();
  if (!text) {
    return {
      maskedText: '',
      segments: [],
      counts,
      totalMatches: 0,
      mappings: [],
    };
  }

  const matches = detectSensitiveMatches(text, options);
  if (matches.length === 0) {
    return {
      maskedText: text,
      segments: [{ kind: 'plain', text }],
      counts,
      totalMatches: 0,
      mappings: [],
    };
  }

  const categoryCounter: Record<MaskCategory, number> = createEmptyCounts();
  const valueToTag = new Map<string, string>();
  const mappingMap = new Map<string, MaskMappingEntry>();
  const segments: MaskedSegment[] = [];

  let cursor = 0;
  let maskedText = '';

  for (const match of matches) {
    if (match.start > cursor) {
      const plain = text.slice(cursor, match.start);
      segments.push({ kind: 'plain', text: plain });
      maskedText += plain;
    }

    counts[match.category] += 1;

    let replacement: string;
    if (style === 'numberedTag') {
      const key = `${match.category}:${match.original}`;
      const existing = valueToTag.get(key);
      if (existing) {
        replacement = existing;
      } else {
        categoryCounter[match.category] += 1;
        replacement = `[${CATEGORY_META[match.category].tagEn}_${categoryCounter[match.category]}]`;
        valueToTag.set(key, replacement);
      }
    } else if (style === 'categoryTag') {
      replacement = `[${CATEGORY_META[match.category].tagJa}]`;
    } else {
      replacement = formatBulletMask(match.original);
    }

    const mapKey = `${match.category}:${match.original}:${replacement}`;
    const prevEntry = mappingMap.get(mapKey);
    if (prevEntry) {
      prevEntry.count += 1;
    } else {
      mappingMap.set(mapKey, {
        replacement,
        original: match.original,
        category: match.category,
        count: 1,
      });
    }

    segments.push({
      kind: 'masked',
      category: match.category,
      original: match.original,
      replacement,
    });
    maskedText += replacement;
    cursor = match.end;
  }

  if (cursor < text.length) {
    const tail = text.slice(cursor);
    segments.push({ kind: 'plain', text: tail });
    maskedText += tail;
  }

  return {
    maskedText,
    segments,
    counts,
    totalMatches: matches.length,
    mappings: Array.from(mappingMap.values()),
  };
}
