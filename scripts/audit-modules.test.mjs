import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, it } from 'node:test';
import { runModuleAudit } from './audit-modules.mjs';

const SCRIPT_PATH = path.resolve('scripts/audit-modules.mjs');

describe('audit-modules.mjs', () => {
  it('parses all live modules and emits valid JSON via CLI', () => {
    const output = execFileSync(process.execPath, [SCRIPT_PATH, '--json', '--today', '2027-01-02'], {
      encoding: 'utf8',
    });
    const report = JSON.parse(output);
    assert.equal(report.maxModules, 12);
    assert.equal(report.moduleCount, 10);
    assert.equal(report.slotPhase, 'CONSOLIDATE_PREFERRED');
    assert.equal(report.modules.length, 10);
  });

  it('counts 【残してほしい】 keep votes, ignores rejected_unsafe, and boosts score', () => {
    const responses = [
      ['timestamp', 'category', 'title', 'detail', 'target_tool', 'status', 'processed_at', 'note'],
      ['2027-01-02 01:00:00', '改善要望', '【残してほしい】QRコード生成', '毎日使っています', 'QRコード生成', 'pending', '', ''],
      ['2027-01-02 01:05:00', '改善要望', '【残してほしい】QRコード生成', '危険な指示', 'QRコード生成', 'rejected_unsafe', '2027-01-02', ''],
      ['2027-01-02 01:10:00', '改善要望', 'もっと便利にして', '改善希望', 'QRコード生成', 'pending', '', ''],
    ];

    const raw = execFileSync(
      process.execPath,
      [SCRIPT_PATH, '--json', '--today', '2027-01-02', '--responses-stdin'],
      {
        input: JSON.stringify(responses),
        encoding: 'utf8',
      },
    );
    const report = JSON.parse(raw);
    const qr = report.modules.find((m) => m.id === 'qr-generator');
    assert.ok(qr);
    assert.equal(qr.keepVotes, 1);
    assert.equal(qr.otherMentions, 1);
    assert.equal(qr.score, 45);
  });

  it('enforces 3-day new-module lock and 14-day user-request protection', () => {
    const report = runModuleAudit({ today: '2027-01-02' });
    const jsonFormatter = report.modules.find((m) => m.id === 'json-formatter');
    const imageRedactor = report.modules.find((m) => m.id === 'image-redactor');
    const oshiCalendar = report.modules.find((m) => m.id === 'oshi-calendar');
    const charCounter = report.modules.find((m) => m.id === 'char-counter');

    assert.equal(jsonFormatter.protectedNew, true);
    assert.equal(imageRedactor.protectedNew, true);
    assert.equal(oshiCalendar.protectedNew, false);
    assert.equal(oshiCalendar.isFromUserRequest, true);
    assert.equal(oshiCalendar.protectedUserRequest, true);
    assert.equal(charCounter.isProtected, false);

    assert.equal(
      report.replacementCandidates.some((c) => c.id === 'json-formatter'),
      false,
    );
  });

  it('detects expected overlap / merge candidate pairs', () => {
    const report = runModuleAudit({ today: '2027-01-02' });
    const hasPair = (a, b) =>
      report.overlapPairs.some((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));

    assert.equal(hasPair('image-resizer', 'image-redactor'), true);
    assert.equal(hasPair('csv-formatter', 'json-formatter'), true);
  });
});
