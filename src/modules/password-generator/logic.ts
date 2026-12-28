export const UPPERCASE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const LOWERCASE_CHARS = 'abcdefghijklmnopqrstuvwxyz';
export const DIGIT_CHARS = '0123456789';
export const SYMBOL_CHARS = '!@#$%^&*()-_=+[]{}|;:,.<>?';

const AMBIGUOUS_CHARS = new Set(['0', 'O', 'o', '1', 'l', 'I']);

const COMMON_WEAK_PATTERNS = [
  'password',
  'passw0rd',
  'qwerty',
  'asdfgh',
  'zxcvbn',
  '123456',
  '654321',
  'admin',
  'letmein',
  'welcome',
  'iloveyou',
  'abc123',
] as const;

export const MIN_PASSWORD_LENGTH = 4;
export const MAX_PASSWORD_LENGTH = 128;

export interface PasswordGenerationOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  digits: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
}

export const DEFAULT_PASSWORD_OPTIONS: PasswordGenerationOptions = {
  length: 16,
  uppercase: true,
  lowercase: true,
  digits: true,
  symbols: true,
  excludeAmbiguous: false,
};

export type RandomIntFn = (maxExclusive: number) => number;

export interface GeneratedPasswordResult {
  password: string;
  charsetSize: number;
  entropyBits: number;
}

export type StrengthLevel = 'very-weak' | 'weak' | 'fair' | 'strong' | 'very-strong';

export interface PasswordStrengthReport {
  length: number;
  poolSize: number;
  entropyBits: number;
  score: number;
  level: StrengthLevel;
  label: string;
  crackTimeEstimate: string;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasDigits: boolean;
  hasSymbols: boolean;
  hasOtherUnicode: boolean;
  warnings: string[];
  suggestions: string[];
}

/**
 * Generates a cryptographically strong uniform integer in [0, maxExclusive)
 * using rejection sampling to eliminate modulo bias.
 */
export function defaultRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > 0x100000000) {
    throw new RangeError('maxExclusive must be an integer between 1 and 2^32');
  }
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    throw new Error('Web Crypto API (crypto.getRandomValues) が利用できません。');
  }

  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  let value = 0;
  do {
    cryptoObj.getRandomValues(buf);
    value = buf[0] ?? 0;
  } while (value >= limit);

  return value % maxExclusive;
}

export function clampPasswordLength(length: number): number {
  if (!Number.isFinite(length)) return DEFAULT_PASSWORD_OPTIONS.length;
  return Math.min(MAX_PASSWORD_LENGTH, Math.max(MIN_PASSWORD_LENGTH, Math.round(length)));
}

function filterAmbiguous(chars: string, excludeAmbiguous: boolean): string {
  if (!excludeAmbiguous) return chars;
  return Array.from(chars)
    .filter((ch) => !AMBIGUOUS_CHARS.has(ch))
    .join('');
}

export function getCharacterGroups(options: PasswordGenerationOptions): string[] {
  const groups: string[] = [];
  if (options.uppercase) {
    groups.push(filterAmbiguous(UPPERCASE_CHARS, options.excludeAmbiguous));
  }
  if (options.lowercase) {
    groups.push(filterAmbiguous(LOWERCASE_CHARS, options.excludeAmbiguous));
  }
  if (options.digits) {
    groups.push(filterAmbiguous(DIGIT_CHARS, options.excludeAmbiguous));
  }
  if (options.symbols) {
    groups.push(filterAmbiguous(SYMBOL_CHARS, options.excludeAmbiguous));
  }
  return groups.filter((group) => group.length > 0);
}

function shuffleInPlace<T>(items: T[], randomInt: RandomIntFn): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return items;
}

export function generatePassword(
  options: PasswordGenerationOptions,
  randomInt: RandomIntFn = defaultRandomInt,
): GeneratedPasswordResult {
  const groups = getCharacterGroups(options);
  if (groups.length === 0) {
    throw new Error('少なくとも1つ以上の文字種を選択してください。');
  }

  const length = clampPasswordLength(options.length);
  const fullPool = groups.join('');
  const charsetSize = fullPool.length;
  const chars: string[] = [];

  if (length >= groups.length) {
    // Guarantee at least one character from each selected group
    for (const group of groups) {
      chars.push(group[randomInt(group.length)]!);
    }
    while (chars.length < length) {
      chars.push(fullPool[randomInt(charsetSize)]!);
    }
  } else {
    const shuffledGroups = shuffleInPlace([...groups], randomInt);
    for (let i = 0; i < length; i += 1) {
      const group = shuffledGroups[i]!;
      chars.push(group[randomInt(group.length)]!);
    }
  }

  shuffleInPlace(chars, randomInt);

  const entropyBits = Math.round(length * Math.log2(charsetSize) * 10) / 10;
  return {
    password: chars.join(''),
    charsetSize,
    entropyBits,
  };
}

export function generatePasswordBatch(
  options: PasswordGenerationOptions,
  count: number,
  randomInt: RandomIntFn = defaultRandomInt,
): GeneratedPasswordResult[] {
  const safeCount = Math.min(20, Math.max(1, Math.round(count)));
  const results: GeneratedPasswordResult[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    results.push(generatePassword(options, randomInt));
  }
  return results;
}

export function estimateCrackTimeLabel(entropyBits: number): string {
  if (entropyBits <= 0) return '-';
  // Conservative offline fast-hash attack assumption: 10^10 guesses/sec, average 2^(bits - 1)
  const log10Seconds = (entropyBits - 1) * Math.LOG10E * Math.LN2 - 10;
  if (log10Seconds < 0) return '1秒未満';
  if (log10Seconds < Math.log10(60)) return '数秒〜数十秒';
  if (log10Seconds < Math.log10(3600)) return '数分〜数十分';
  if (log10Seconds < Math.log10(86400)) return '数時間';
  if (log10Seconds < Math.log10(86400 * 30)) return '数日〜数週間';
  if (log10Seconds < Math.log10(86400 * 365)) return '数か月';
  if (log10Seconds < Math.log10(86400 * 365 * 100)) return '数年〜数十年';
  if (log10Seconds < Math.log10(86400 * 365 * 10000)) return '数百年〜数千年';
  return '数万年以上';
}

function hasRepeatedRun(chars: readonly string[], minRun = 3): boolean {
  let run = 1;
  for (let i = 1; i < chars.length; i += 1) {
    if (chars[i] === chars[i - 1]) {
      run += 1;
      if (run >= minRun) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

function hasSequentialAsciiRun(chars: readonly string[], minRun = 4): boolean {
  if (chars.length < minRun) return false;
  let ascRun = 1;
  let descRun = 1;

  for (let i = 1; i < chars.length; i += 1) {
    const prev = chars[i - 1]!.codePointAt(0) ?? -1;
    const curr = chars[i]!.codePointAt(0) ?? -1;
    const isAsciiAlnum =
      ((prev >= 48 && prev <= 57) && (curr >= 48 && curr <= 57)) ||
      ((prev >= 65 && prev <= 90) && (curr >= 65 && curr <= 90)) ||
      ((prev >= 97 && prev <= 122) && (curr >= 97 && curr <= 122));

    if (isAsciiAlnum && curr - prev === 1) {
      ascRun += 1;
      descRun = 1;
    } else if (isAsciiAlnum && prev - curr === 1) {
      descRun += 1;
      ascRun = 1;
    } else {
      ascRun = 1;
      descRun = 1;
    }

    if (ascRun >= minRun || descRun >= minRun) {
      return true;
    }
  }
  return false;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthReport {
  const chars = Array.from(password);
  const length = chars.length;

  if (length === 0) {
    return {
      length: 0,
      poolSize: 0,
      entropyBits: 0,
      score: 0,
      level: 'very-weak',
      label: '未入力',
      crackTimeEstimate: '-',
      hasUppercase: false,
      hasLowercase: false,
      hasDigits: false,
      hasSymbols: false,
      hasOtherUnicode: false,
      warnings: [],
      suggestions: ['パスワードを入力するか、「パスワード生成」タブで作成してください。'],
    };
  }

  let hasUppercase = false;
  let hasLowercase = false;
  let hasDigits = false;
  let hasSymbols = false;
  let hasOtherUnicode = false;

  for (const ch of chars) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 65 && cp <= 90) {
      hasUppercase = true;
    } else if (cp >= 97 && cp <= 122) {
      hasLowercase = true;
    } else if (cp >= 48 && cp <= 57) {
      hasDigits = true;
    } else if (cp >= 32 && cp <= 126) {
      hasSymbols = true;
    } else {
      hasOtherUnicode = true;
    }
  }

  let poolSize = 0;
  if (hasUppercase) poolSize += UPPERCASE_CHARS.length;
  if (hasLowercase) poolSize += LOWERCASE_CHARS.length;
  if (hasDigits) poolSize += DIGIT_CHARS.length;
  if (hasSymbols) poolSize += 32;
  if (hasOtherUnicode) poolSize += 64;

  const rawEntropy = poolSize > 0 ? length * Math.log2(poolSize) : 0;

  const warnings: string[] = [];
  const suggestions: string[] = [];
  let penaltyBits = 0;

  const lower = password.toLowerCase();
  if (COMMON_WEAK_PATTERNS.some((pattern) => lower.includes(pattern))) {
    penaltyBits += 28;
    warnings.push('推測されやすい定番の文字列（password / qwerty / 123456 など）が含まれています。');
  }

  if (hasRepeatedRun(chars, 3)) {
    penaltyBits += 14;
    warnings.push('同じ文字が3文字以上連続しています（例: aaa, 111）。');
  }

  if (hasSequentialAsciiRun(chars, 4)) {
    penaltyBits += 14;
    warnings.push('連続した数字やアルファベット順の並びが含まれています（例: 1234, abcd）。');
  }

  const uniqueRatio = new Set(chars).size / length;
  if (length >= 6 && uniqueRatio <= 0.45) {
    penaltyBits += 12;
    warnings.push('同じ文字の繰り返しが多く、実質的な複雑さが低下しています。');
  }

  const entropyBits = Math.max(0, Math.round((rawEntropy - penaltyBits) * 10) / 10);

  if (length < 12) {
    suggestions.push('12文字以上（重要なアカウントでは16文字以上）にすると安全性が大きく高まります。');
  }

  const kindCount = [hasUppercase, hasLowercase, hasDigits, hasSymbols].filter(Boolean).length;
  if (kindCount < 3) {
    suggestions.push('英大文字・英小文字・数字・記号のうち3種類以上を組み合わせることをおすすめします。');
  }

  if (warnings.length > 0) {
    suggestions.push('規則性や単語を含まないランダムな文字列に置き換えるとより安全です。');
  }

  let level: StrengthLevel;
  let label: string;
  if (length < 8 || entropyBits < 28) {
    level = 'very-weak';
    label = 'とても弱い';
  } else if (entropyBits < 50) {
    level = 'weak';
    label = '弱い';
  } else if (entropyBits < 70) {
    level = 'fair';
    label = '普通';
  } else if (entropyBits < 96) {
    level = 'strong';
    label = '強い';
  } else {
    level = 'very-strong';
    label = 'とても強い';
  }

  const score = Math.min(100, Math.max(4, Math.round((entropyBits / 112) * 100)));

  return {
    length,
    poolSize,
    entropyBits,
    score: length < 8 ? Math.min(score, 32) : score,
    level,
    label,
    crackTimeEstimate: estimateCrackTimeLabel(entropyBits),
    hasUppercase,
    hasLowercase,
    hasDigits,
    hasSymbols,
    hasOtherUnicode,
    warnings,
    suggestions,
  };
}
