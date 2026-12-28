import { useId, useMemo, useState } from 'react';
import {
  DEFAULT_PASSWORD_OPTIONS,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  type PasswordGenerationOptions,
  type StrengthLevel,
  clampPasswordLength,
  evaluatePasswordStrength,
  generatePassword,
  generatePasswordBatch,
} from './logic';

type ToolMode = 'generate' | 'check';

const LENGTH_PRESETS = [12, 16, 24, 32] as const;

function getStrengthColor(level: StrengthLevel): string {
  switch (level) {
    case 'very-weak':
    case 'weak':
      return 'var(--color-danger)';
    case 'fair':
      return 'var(--color-warn)';
    case 'strong':
    case 'very-strong':
      return 'var(--color-accent)';
  }
}

export function PasswordGeneratorTool() {
  const generatedInputId = useId();
  const lengthRangeId = useId();
  const lengthNumberId = useId();
  const upperId = useId();
  const lowerId = useId();
  const digitsId = useId();
  const symbolsId = useId();
  const ambiguousId = useId();
  const genMeterId = useId();
  const checkInputId = useId();
  const checkMeterId = useId();

  const [mode, setMode] = useState<ToolMode>('generate');
  const [options, setOptions] = useState<PasswordGenerationOptions>(DEFAULT_PASSWORD_OPTIONS);
  const [generated, setGenerated] = useState(() => generatePassword(DEFAULT_PASSWORD_OPTIONS));
  const [showGenerated, setShowGenerated] = useState(true);
  const [candidates, setCandidates] = useState<string[]>([]);

  const [checkPassword, setCheckPassword] = useState('');
  const [showCheckPassword, setShowCheckPassword] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const generatedReport = useMemo(
    () => evaluatePasswordStrength(generated.password),
    [generated.password],
  );
  const checkReport = useMemo(
    () => evaluatePasswordStrength(checkPassword),
    [checkPassword],
  );

  function regenerateWith(nextOptions: PasswordGenerationOptions, message?: string) {
    const next = generatePassword(nextOptions);
    setOptions(nextOptions);
    setGenerated(next);
    setCandidates([]);
    if (message !== undefined) {
      setStatusMessage(message);
    }
  }

  function handleLengthChange(raw: number) {
    const clamped = clampPasswordLength(raw);
    regenerateWith({ ...options, length: clamped }, '');
  }

  function handleToggleCharset(
    key: 'uppercase' | 'lowercase' | 'digits' | 'symbols',
    checked: boolean,
  ) {
    const nextOptions: PasswordGenerationOptions = { ...options, [key]: checked };
    const enabledCount = [
      nextOptions.uppercase,
      nextOptions.lowercase,
      nextOptions.digits,
      nextOptions.symbols,
    ].filter(Boolean).length;

    if (enabledCount === 0) {
      setStatusMessage('文字種は最低1つ選択したままにしてください。');
      return;
    }
    regenerateWith(nextOptions, '');
  }

  function handleToggleAmbiguous(checked: boolean) {
    regenerateWith({ ...options, excludeAmbiguous: checked }, '');
  }

  async function handleCopyText(value: string, label: string) {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setStatusMessage(`${label}をクリップボードにコピーしました。`);
    } catch {
      setStatusMessage('コピーに失敗しました。手動で選択してコピーしてください。');
    }
  }

  function handleGenerateBatch() {
    const list = generatePasswordBatch(options, 5).map((item) => item.password);
    setCandidates(list);
    setStatusMessage('5件の候補を端末内で生成しました。');
  }

  return (
    <div className="stack-md">
      <p className="callout callout-safe">
        ブラウザ標準の暗号学的乱数（<code>crypto.getRandomValues</code>
        ）を使って端末内だけで生成・診断します。パスワードが外部へ送信・保存されることは一切ありません。
      </p>

      <div className="breadcrumb-row">
        <div className="mode-tabs" role="group" aria-label="機能切り替え">
          <button
            type="button"
            className="mode-tab"
            aria-pressed={mode === 'generate'}
            onClick={() => {
              setMode('generate');
              setStatusMessage('');
            }}
          >
            パスワード生成
          </button>
          <button
            type="button"
            className="mode-tab"
            aria-pressed={mode === 'check'}
            onClick={() => {
              setMode('check');
              setStatusMessage('');
            }}
          >
            強度チェック
          </button>
        </div>
      </div>

      {mode === 'generate' ? (
        <div className="stack-md">
          <div className="preview-box">
            <label htmlFor={generatedInputId} className="field-label">
              生成されたパスワード
            </label>
            <div className="controls-row">
              <input
                id={generatedInputId}
                type={showGenerated ? 'text' : 'password'}
                readOnly
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                className="input input-mono"
                style={{ flex: '1 1 13rem', minInlineSize: 0 }}
                value={generated.password}
                onFocus={(e) => e.currentTarget.select()}
              />
              <div className="pill-row pill-row-start">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void handleCopyText(generated.password, '生成したパスワード')}
                >
                  コピー
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => regenerateWith(options, '新しいパスワードを生成しました。')}
                >
                  再生成
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-pressed={!showGenerated}
                  onClick={() => setShowGenerated((prev) => !prev)}
                >
                  {showGenerated ? '伏せる' : '表示'}
                </button>
              </div>
            </div>

            <div className="progress-wrap">
              <div className="breadcrumb-row text-sm">
                <label htmlFor={genMeterId} className="field-label">
                  推定強度
                </label>
                <span
                  className="tabular-nums"
                  style={{
                    color: getStrengthColor(generatedReport.level),
                    fontWeight: 700,
                  }}
                >
                  {generatedReport.label}（{generatedReport.entropyBits} bit）
                </span>
              </div>
              <progress
                id={genMeterId}
                className="progress-bar"
                max={100}
                value={generatedReport.score}
              />
            </div>
          </div>

          <div className="controls-grid">
            <div className="field">
              <label htmlFor={lengthRangeId} className="field-label tabular-nums">
                文字数: {options.length} 文字
              </label>
              <input
                id={lengthRangeId}
                type="range"
                min={MIN_PASSWORD_LENGTH}
                max={64}
                step={1}
                value={Math.min(64, options.length)}
                onChange={(e) => handleLengthChange(Number(e.target.value))}
              />
              <div className="pill-row pill-row-start">
                {LENGTH_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="filter-chip"
                    aria-pressed={options.length === preset}
                    onClick={() => handleLengthChange(preset)}
                  >
                    {preset}文字
                  </button>
                ))}
              </div>
            </div>

            <div className="field" style={{ maxInlineSize: '12rem' }}>
              <label htmlFor={lengthNumberId} className="field-label">
                数値で指定（{MIN_PASSWORD_LENGTH}〜{MAX_PASSWORD_LENGTH}）
              </label>
              <input
                id={lengthNumberId}
                type="number"
                min={MIN_PASSWORD_LENGTH}
                max={MAX_PASSWORD_LENGTH}
                inputMode="numeric"
                className="input tabular-nums"
                value={options.length}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (Number.isFinite(parsed)) {
                    handleLengthChange(parsed);
                  }
                }}
              />
            </div>
          </div>

          <div className="stack-sm">
            <span className="field-label">使用する文字種</span>
            <div className="controls-grid">
              <label htmlFor={upperId} className="checkbox-label">
                <input
                  id={upperId}
                  type="checkbox"
                  checked={options.uppercase}
                  onChange={(e) => handleToggleCharset('uppercase', e.target.checked)}
                />
                <span>英大文字（A–Z）</span>
              </label>

              <label htmlFor={lowerId} className="checkbox-label">
                <input
                  id={lowerId}
                  type="checkbox"
                  checked={options.lowercase}
                  onChange={(e) => handleToggleCharset('lowercase', e.target.checked)}
                />
                <span>英小文字（a–z）</span>
              </label>

              <label htmlFor={digitsId} className="checkbox-label">
                <input
                  id={digitsId}
                  type="checkbox"
                  checked={options.digits}
                  onChange={(e) => handleToggleCharset('digits', e.target.checked)}
                />
                <span>数字（0–9）</span>
              </label>

              <label htmlFor={symbolsId} className="checkbox-label">
                <input
                  id={symbolsId}
                  type="checkbox"
                  checked={options.symbols}
                  onChange={(e) => handleToggleCharset('symbols', e.target.checked)}
                />
                <span>記号（!@#$…）</span>
              </label>
            </div>

            <label htmlFor={ambiguousId} className="checkbox-label">
              <input
                id={ambiguousId}
                type="checkbox"
                checked={options.excludeAmbiguous}
                onChange={(e) => handleToggleAmbiguous(e.target.checked)}
              />
              <span>紛らわしい文字（0, O, o, 1, l, I）を除外する</span>
            </label>
          </div>

          <div className="stats-grid" aria-label="生成パスワードの指標">
            <div className="stat-tile stat-primary">
              <span className="stat-label">強度ランク</span>
              <span className="stat-value">{generatedReport.label}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">理論エントロピー</span>
              <span className="stat-value">{generated.entropyBits} bit</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">候補文字数</span>
              <span className="stat-value">{generated.charsetSize}種</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">総当たり解読目安</span>
              <span className="stat-value" style={{ fontSize: '1.18rem' }}>
                {generatedReport.crackTimeEstimate}
              </span>
            </div>
          </div>

          <div className="stack-sm">
            <div className="pill-row pill-row-start">
              <button
                type="button"
                className="btn btn-subtle btn-sm"
                onClick={handleGenerateBatch}
              >
                候補を5件まとめて生成
              </button>
              {candidates.length > 0 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void handleCopyText(candidates.join('\n'), '5件のパスワード候補')}
                >
                  5件まとめてコピー
                </button>
              )}
            </div>

            {candidates.length > 0 && (
              <ul className="stack-sm" aria-label="生成されたパスワード候補一覧">
                {candidates.map((pw, index) => (
                  <li
                    key={`${index}-${pw}`}
                    className="preview-box"
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <code
                      style={{
                        flex: '1 1 12rem',
                        minInlineSize: 0,
                        overflowWrap: 'anywhere',
                        paddingBlock: '0.32rem',
                        paddingInline: '0.55rem',
                      }}
                    >
                      {showGenerated ? pw : '•'.repeat(pw.length)}
                    </code>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void handleCopyText(pw, `候補 ${index + 1}`)}
                    >
                      コピー
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="stack-md">
          <div className="field">
            <div className="field-header-row">
              <label htmlFor={checkInputId} className="field-label">
                診断したいパスワード（端末内メモリのみで判定）
              </label>
              <button
                type="button"
                className="btn btn-subtle btn-sm"
                onClick={() => {
                  setCheckPassword('Tr0ub4dor&3');
                  setShowCheckPassword(true);
                  setStatusMessage('診断サンプルを入力しました。');
                }}
              >
                サンプルで試す
              </button>
            </div>
            <div className="controls-row">
              <input
                id={checkInputId}
                type={showCheckPassword ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                className="input input-mono"
                style={{ flex: '1 1 13rem', minInlineSize: 0 }}
                value={checkPassword}
                onChange={(e) => {
                  setCheckPassword(e.target.value);
                  if (statusMessage) setStatusMessage('');
                }}
                placeholder="パスワードを入力または貼り付け"
              />
              <div className="pill-row pill-row-start">
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-pressed={showCheckPassword}
                  onClick={() => setShowCheckPassword((prev) => !prev)}
                >
                  {showCheckPassword ? '隠す' : '表示'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!checkPassword}
                  onClick={() => {
                    setCheckPassword('');
                    setStatusMessage('入力をクリアしました。');
                  }}
                >
                  クリア
                </button>
              </div>
            </div>
          </div>

          <div className="progress-wrap">
            <div className="breadcrumb-row text-sm">
              <label htmlFor={checkMeterId} className="field-label">
                強度スコア
              </label>
              <span
                className="tabular-nums"
                style={{
                  color: checkPassword ? getStrengthColor(checkReport.level) : 'var(--color-ink-muted)',
                  fontWeight: 700,
                }}
              >
                {checkReport.label}
                {checkPassword ? `（${checkReport.entropyBits} bit）` : ''}
              </span>
            </div>
            <progress
              id={checkMeterId}
              className="progress-bar"
              max={100}
              value={checkReport.score}
            />
          </div>

          <div className="stats-grid" aria-label="診断結果">
            <div className="stat-tile stat-primary">
              <span className="stat-label">判定</span>
              <span className="stat-value">{checkReport.label}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">文字数</span>
              <span className="stat-value">{checkReport.length}文字</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">実効エントロピー</span>
              <span className="stat-value">{checkReport.entropyBits} bit</span>
            </div>
            <div className="stat-tile">
              <span className="stat-label">総当たり解読目安</span>
              <span className="stat-value" style={{ fontSize: '1.18rem' }}>
                {checkReport.crackTimeEstimate}
              </span>
            </div>
          </div>

          {checkPassword && (
            <div className="stack-sm">
              <span className="field-label">含まれる文字種</span>
              <div className="highlight-row">
                <span className="highlight-chip">
                  英大文字: {checkReport.hasUppercase ? 'あり' : 'なし'}
                </span>
                <span className="highlight-chip">
                  英小文字: {checkReport.hasLowercase ? 'あり' : 'なし'}
                </span>
                <span className="highlight-chip">
                  数字: {checkReport.hasDigits ? 'あり' : 'なし'}
                </span>
                <span className="highlight-chip">
                  記号: {checkReport.hasSymbols ? 'あり' : 'なし'}
                </span>
                {checkReport.hasOtherUnicode && (
                  <span className="highlight-chip">Unicode文字: あり</span>
                )}
              </div>
            </div>
          )}

          {checkReport.warnings.length > 0 && (
            <div className="callout callout-warn" role="status">
              <p className="field-label" style={{ marginBlockEnd: '0.35rem' }}>
                検出された弱点
              </p>
              <ul className="rule-list">
                {checkReport.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          )}

          {checkReport.suggestions.length > 0 && (
            <div className="callout">
              <p className="field-label" style={{ marginBlockEnd: '0.35rem' }}>
                改善のヒント
              </p>
              <ul className="rule-list">
                {checkReport.suggestions.map((suggestion) => (
                  <li key={suggestion}>{suggestion}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <p className="status-line" role="status" aria-live="polite">
        {statusMessage}
      </p>
    </div>
  );
}
