export interface ResourceEntryLike {
  name: string;
  initiatorType?: string;
}

export interface AuditedResourceItem {
  name: string;
  displayPath: string;
  initiatorType: string;
  classification: 'local' | 'external';
}

export interface PrivacyAuditSummary {
  totalCount: number;
  localCount: number;
  externalCount: number;
  items: AuditedResourceItem[];
  checkedAt: string;
}

function formatDisplayPath(rawName: string, pageOrigin: string): string {
  if (rawName.startsWith('data:')) {
    const mime = rawName.slice(5, rawName.indexOf(',') > 5 ? rawName.indexOf(',') : 40);
    return `data:${mime}（インライン）`;
  }
  if (rawName.startsWith('blob:')) {
    return 'blob:（ブラウザ内メモリ）';
  }
  try {
    const url = new URL(rawName, pageOrigin || 'http://localhost');
    if (url.origin === pageOrigin) {
      return url.pathname + url.search;
    }
    return url.origin + url.pathname;
  } catch {
    return rawName.slice(0, 60);
  }
}

export function classifyResourceEntries(
  entries: readonly ResourceEntryLike[],
  pageOrigin: string,
): PrivacyAuditSummary {
  const items: AuditedResourceItem[] = [];
  let localCount = 0;
  let externalCount = 0;

  for (const entry of entries) {
    const raw = entry.name?.trim();
    if (!raw) continue;

    let isLocal = false;
    if (raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('/')) {
      isLocal = true;
    } else {
      try {
        const parsed = new URL(raw, pageOrigin || undefined);
        isLocal =
          parsed.protocol === 'data:' ||
          parsed.protocol === 'blob:' ||
          (pageOrigin !== '' && parsed.origin === pageOrigin);
      } catch {
        isLocal = false;
      }
    }

    if (isLocal) localCount += 1;
    else externalCount += 1;

    items.push({
      name: raw,
      displayPath: formatDisplayPath(raw, pageOrigin),
      initiatorType: entry.initiatorType || 'other',
      classification: isLocal ? 'local' : 'external',
    });
  }

  return {
    totalCount: items.length,
    localCount,
    externalCount,
    items,
    checkedAt: new Date().toLocaleTimeString('ja-JP', { hour12: false }),
  };
}

export function collectLivePrivacyAudit(): PrivacyAuditSummary {
  if (typeof window === 'undefined' || typeof performance === 'undefined') {
    return {
      totalCount: 0,
      localCount: 0,
      externalCount: 0,
      items: [],
      checkedAt: '--:--:--',
    };
  }

  const rawEntries =
    typeof performance.getEntriesByType === 'function'
      ? (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
      : [];

  return classifyResourceEntries(
    rawEntries.map((entry) => ({
      name: entry.name,
      initiatorType: entry.initiatorType,
    })),
    window.location.origin,
  );
}
