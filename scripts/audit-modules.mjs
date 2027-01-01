import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const KEEP_TITLE_PREFIX = '【残してほしい】';

export function getTodayJst() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function diffDays(fromYmd, toYmd) {
  const from = Date.parse(`${fromYmd}T00:00:00Z`);
  const to = Date.parse(`${toYmd}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.floor((to - from) / 86_400_000);
}

function extractStringArray(block, fieldName) {
  const match = block.match(new RegExp(`\\b${fieldName}\\s*:\\s*\\[([\\s\\S]*?)\\]`));
  if (!match) return [];
  const items = [];
  const strRegex = /(['"`])((?:\\.|(?!\1)[\s\S])*)\1/g;
  let m;
  while ((m = strRegex.exec(match[1])) !== null) {
    items.push(m[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));
  }
  return items;
}

function extractStringField(block, fieldName) {
  const match = block.match(
    new RegExp(`\\b${fieldName}\\s*:\\s*(['"])((?:\\\\.|(?!\\1)[\\s\\S])*)\\1`),
  );
  return match ? match[2].replace(/\\'/g, "'").replace(/\\"/g, '"') : '';
}

export function parseRegistry(registryContent) {
  const maxMatch = registryContent.match(/\bMAX_MODULES\s*=\s*(\d+)/);
  const maxModules = maxMatch ? Number(maxMatch[1]) : 12;

  const listMatch = registryContent.match(
    /export\s+const\s+TOOL_MODULES\s*(?::[^=]+)?=\s*\[([\s\S]*?)\n\];/,
  );
  if (!listMatch) {
    throw new Error('Could not locate TOOL_MODULES array in src/modules/registry.ts');
  }

  const body = listMatch[1];
  const modules = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === '{') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0 && start !== -1) {
        const block = body.slice(start, i + 1);
        const id = extractStringField(block, 'id');
        if (id) {
          modules.push({
            id,
            name: extractStringField(block, 'name'),
            category: extractStringField(block, 'category'),
            addedAt: extractStringField(block, 'addedAt'),
            shortDescription: extractStringField(block, 'shortDescription'),
            keywords: extractStringArray(block, 'keywords'),
            highlights: extractStringArray(block, 'highlights'),
          });
        }
        start = -1;
      }
    }
  }

  return { maxModules, modules };
}

function getModuleStats(modulesDir, id) {
  const dir = path.join(modulesDir, id);
  let fileCount = 0;
  let lineCount = 0;
  if (!fs.existsSync(dir)) return { fileCount, lineCount };

  const walk = (target) => {
    for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
      const full = path.join(target, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        fileCount += 1;
        const text = fs.readFileSync(full, 'utf8');
        lineCount += text.length === 0 ? 0 : text.split(/\r?\n/).length;
      }
    }
  };
  walk(dir);
  return { fileCount, lineCount };
}

export function parseResponseRows(rawRows, modules) {
  const counts = new Map();
  for (const mod of modules) {
    counts.set(mod.id, { keepVotes: 0, otherMentions: 0 });
  }
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return counts;
  }

  const byNameOrId = new Map();
  for (const mod of modules) {
    byNameOrId.set(mod.id.trim().toLowerCase(), mod.id);
    byNameOrId.set(mod.name.trim().toLowerCase(), mod.id);
  }

  for (let i = 0; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;
    // Skip header row
    if (i === 0 && String(row[0] ?? '').trim().toLowerCase() === 'timestamp') continue;

    const title = String(row[2] ?? '').trim();
    const targetTool = String(row[4] ?? '').trim().toLowerCase();
    const status = String(row[5] ?? '').trim().toLowerCase();

    if (status === 'rejected_unsafe') continue;
    if (!targetTool) continue;

    const matchedId = byNameOrId.get(targetTool);
    if (!matchedId) continue;

    const entry = counts.get(matchedId);
    if (title.startsWith(KEEP_TITLE_PREFIX)) {
      entry.keepVotes += 1;
    } else {
      entry.otherMentions += 1;
    }
  }

  return counts;
}

export function computeOverlapPairs(modules) {
  const normalized = modules.map((mod) => ({
    mod,
    kw: new Set(mod.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean)),
  }));

  const pairs = [];
  for (let i = 0; i < normalized.length; i += 1) {
    for (let j = i + 1; j < normalized.length; j += 1) {
      const a = normalized[i];
      const b = normalized[j];
      const sharedKeywords = [...a.kw].filter((k) => b.kw.has(k)).sort();
      const unionSize = new Set([...a.kw, ...b.kw]).size;
      const jaccard = unionSize === 0 ? 0 : sharedKeywords.length / unionSize;
      const sameCategory = a.mod.category === b.mod.category;

      if ((sameCategory && (sharedKeywords.length >= 2 || jaccard >= 0.12)) || sharedKeywords.length >= 3) {
        pairs.push({
          a: a.mod.id,
          b: b.mod.id,
          aName: a.mod.name,
          bName: b.mod.name,
          categoryA: a.mod.category,
          categoryB: b.mod.category,
          sameCategory,
          sharedKeywords,
          jaccard: Number(jaccard.toFixed(3)),
        });
      }
    }
  }

  pairs.sort((x, y) => {
    if (x.sameCategory !== y.sameCategory) return x.sameCategory ? -1 : 1;
    if (x.sharedKeywords.length !== y.sharedKeywords.length) {
      return y.sharedKeywords.length - x.sharedKeywords.length;
    }
    return y.jaccard - x.jaccard;
  });

  return pairs;
}

export function computeSlotPhase(moduleCount, maxModules) {
  if (moduleCount >= maxModules) return 'AT_CAPACITY';
  if (moduleCount >= 10) return 'CONSOLIDATE_PREFERRED';
  return 'NORMAL';
}

export function runModuleAudit({
  rootDir = ROOT,
  today = getTodayJst(),
  responses = [],
} = {}) {
  const registryPath = path.join(rootDir, 'src', 'modules', 'registry.ts');
  const modulesDir = path.join(rootDir, 'src', 'modules');
  const evolutionLogPath = path.join(rootDir, 'public', 'evolution-log.json');

  const registryContent = fs.readFileSync(registryPath, 'utf8');
  const { maxModules, modules } = parseRegistry(registryContent);

  const dirNames = fs
    .readdirSync(modulesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  if (dirNames.length !== modules.length) {
    throw new Error(
      `Module count mismatch: src/modules/ has ${dirNames.length} dirs (${dirNames.join(', ')}), but registry.ts parsed ${modules.length} modules.`,
    );
  }

  const evolutionLog = fs.existsSync(evolutionLogPath)
    ? JSON.parse(fs.readFileSync(evolutionLogPath, 'utf8'))
    : [];

  const responseCounts = parseResponseRows(responses, modules);
  const overlapPairs = computeOverlapPairs(modules);
  const sameCategoryOverlapIds = new Set();
  for (const pair of overlapPairs) {
    if (pair.sameCategory) {
      sameCategoryOverlapIds.add(pair.a);
      sameCategoryOverlapIds.add(pair.b);
    }
  }

  const auditedModules = modules.map((mod) => {
    const stats = getModuleStats(modulesDir, mod.id);
    const touching = evolutionLog.filter(
      (entry) => Array.isArray(entry.touchedModules) && entry.touchedModules.includes(mod.id),
    );
    const isFromUserRequest = touching.some(
      (entry) => typeof entry.feedbackRef === 'string' && entry.feedbackRef.trim().length > 0,
    );
    const dates = touching
      .map((entry) => String(entry.date ?? ''))
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort();
    const lastTouchedAt = dates.length > 0 ? dates[dates.length - 1] : mod.addedAt;
    const touchCount = touching.length;
    const recentImproveCount = touching.filter((entry) => {
      if (entry.actionType !== 'improve' && entry.actionType !== 'fix') return false;
      const d = String(entry.date ?? '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
      const elapsed = diffDays(d, today);
      return elapsed >= 0 && elapsed < 7;
    }).length;

    const ageDays = diffDays(mod.addedAt, today);
    const daysSinceUpdate = Math.max(0, diffDays(lastTouchedAt, today));
    const { keepVotes, otherMentions } = responseCounts.get(mod.id) ?? {
      keepVotes: 0,
      otherMentions: 0,
    };

    const protectedNew = ageDays < 3;
    const protectedUserRequest = isFromUserRequest && ageDays < 14;
    const protectedRecentImprove = recentImproveCount > 0;
    const isProtected = protectedNew || protectedUserRequest || protectedRecentImprove;
    const inSameCategoryOverlap = sameCategoryOverlapIds.has(mod.id);

    const score =
      keepVotes * 30 +
      otherMentions * 15 +
      (isFromUserRequest ? 20 : 0) +
      Math.max(0, touchCount - 1) * 10 -
      (inSameCategoryOverlap ? 5 : 0) -
      Math.floor(Math.max(0, daysSinceUpdate - 14) / 7);

    const protectionReasons = [];
    if (protectedNew) protectionReasons.push('new<3d');
    if (protectedUserRequest) protectionReasons.push('userReq<14d');
    if (protectedRecentImprove) protectionReasons.push('recentImprove<7d');

    return {
      id: mod.id,
      name: mod.name,
      category: mod.category,
      addedAt: mod.addedAt,
      ageDays,
      lastTouchedAt,
      daysSinceUpdate,
      touchCount,
      recentImproveCount,
      isFromUserRequest,
      fileCount: stats.fileCount,
      lineCount: stats.lineCount,
      keepVotes,
      otherMentions,
      inSameCategoryOverlap,
      score,
      protectedNew,
      protectedUserRequest,
      protectedRecentImprove,
      isProtected,
      protectionReasons,
    };
  });

  const slotPhase = computeSlotPhase(modules.length, maxModules);
  const phaseGuidance =
    slotPhase === 'AT_CAPACITY'
      ? '上限到達: 新規追加の前に、類似ツールの統合（最優先）または支持・更新の低い候補の整理・入れ替えが必要です。'
      : slotPhase === 'CONSOLIDATE_PREFERRED'
        ? '引き締めフェーズ: 未処理要望がない日は新規追加を控え、既存改善・品質向上・重複統合を優先します。'
        : '通常成長フェーズ: 要望対応・新規追加・既存改善をバランス良く進めます。';

  const replacementCandidates = auditedModules
    .filter((mod) => !mod.protectedNew)
    .sort((a, b) => {
      if (a.isProtected !== b.isProtected) return a.isProtected ? 1 : -1;
      if (a.score !== b.score) return a.score - b.score;
      return b.ageDays - a.ageDays;
    });

  return {
    today,
    moduleCount: modules.length,
    maxModules,
    slotPhase,
    phaseGuidance,
    responsesProvided: Array.isArray(responses) && responses.length > 0,
    modules: auditedModules,
    overlapPairs,
    replacementCandidates: replacementCandidates.map((m) => ({
      id: m.id,
      name: m.name,
      score: m.score,
      isProtected: m.isProtected,
      protectionReasons: m.protectionReasons,
      inSameCategoryOverlap: m.inSameCategoryOverlap,
      keepVotes: m.keepVotes,
      otherMentions: m.otherMentions,
      ageDays: m.ageDays,
    })),
  };
}

function formatHumanReport(report) {
  const lines = [];
  lines.push(`=== 日々ツール モジュール監査レポート (${report.today} JST) ===`);
  lines.push(`稼働スロット: ${report.moduleCount} / ${report.maxModules}  |  フェーズ: ${report.slotPhase}`);
  lines.push(`方針目安: ${report.phaseGuidance}`);
  lines.push(`スプレッドシート集計: ${report.responsesProvided ? '連携済み' : '未指定（--responses-stdin で応援票・要望を反映可）'}`);
  lines.push('');
  lines.push('--- モジュール一覧（スコア高いほど継続優先） ---');
  const header = ['id', 'cat', 'age', 'lastTouch', 'tch', 'lines', 'keep', 'msg', 'score', 'protection'];
  lines.push(
    `${header[0].padEnd(20)} ${header[1].padEnd(8)} ${header[2].padStart(4)} ${header[3].padEnd(10)} ${header[4].padStart(3)} ${header[5].padStart(5)} ${header[6].padStart(4)} ${header[7].padStart(3)} ${header[8].padStart(5)}  ${header[9]}`,
  );
  for (const mod of report.modules) {
    const prot = mod.protectionReasons.length > 0 ? mod.protectionReasons.join(',') : 'eligible';
    lines.push(
      `${mod.id.padEnd(20)} ${mod.category.padEnd(8)} ${String(mod.ageDays).padStart(4)} ${mod.lastTouchedAt.padEnd(10)} ${String(mod.touchCount).padStart(3)} ${String(mod.lineCount).padStart(5)} ${String(mod.keepVotes).padStart(4)} ${String(mod.otherMentions).padStart(3)} ${String(mod.score).padStart(5)}  ${prot}`,
    );
  }
  lines.push('');
  lines.push('--- 機能重複・統合検討ペア ---');
  if (report.overlapPairs.length === 0) {
    lines.push('  検出された重複候補ペアはありません。');
  } else {
    for (const pair of report.overlapPairs) {
      const tag = pair.sameCategory ? '[同カテゴリ]' : '[異カテゴリ]';
      lines.push(
        `  ${tag} ${pair.a} ↔ ${pair.b} (jaccard=${pair.jaccard}, 共通キーワード: ${pair.sharedKeywords.join(', ')})`,
      );
    }
  }
  lines.push('');
  lines.push('--- 整理・入れ替え候補ランキング（追加3日未満の絶対保護を除外） ---');
  for (const [idx, c] of report.replacementCandidates.entries()) {
    const flag = c.isProtected ? `[ソフト保護: ${c.protectionReasons.join(',')}]` : '[対象可]';
    const overlap = c.inSameCategoryOverlap ? ' 重複あり' : '';
    lines.push(
      `  ${idx + 1}. ${c.id} (${c.name}) score=${c.score} keep=${c.keepVotes} msg=${c.otherMentions} age=${c.ageDays}d ${flag}${overlap}`,
    );
  }
  return lines.join('\n');
}

function parseCliArgs(argv) {
  const args = { json: false, today: undefined, responsesStdin: false, responsesPath: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') args.json = true;
    else if (arg === '--responses-stdin') args.responsesStdin = true;
    else if (arg === '--today' && argv[i + 1]) args.today = argv[++i];
    else if (arg === '--responses' && argv[i + 1]) args.responsesPath = argv[++i];
  }
  return args;
}

function readStdinSync() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function main() {
  const args = parseCliArgs(process.argv.slice(2));
  let responses = [];
  if (args.responsesStdin) {
    const raw = readStdinSync().trim();
    if (raw) {
      responses = JSON.parse(raw);
    }
  } else if (args.responsesPath) {
    responses = JSON.parse(fs.readFileSync(args.responsesPath, 'utf8'));
  }

  const report = runModuleAudit({
    today: args.today ?? getTodayJst(),
    responses,
  });

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatHumanReport(report));
  }
}

const isEntrypoint =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isEntrypoint) {
  main();
}
