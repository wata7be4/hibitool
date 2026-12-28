import { useId, useMemo, useState } from 'react';
import {
  CATEGORY_META,
  DEFAULT_MASK_OPTIONS,
  type MaskCategory,
  type MaskRuleOptions,
  type MaskStyle,
  maskSensitiveText,
} from './logic';
import './styles.css';

const SAMPLE_TEXT = `【お問い合わせ転送メモ】
送信者: 佐藤 花子 <sato.hanako@example.co.jp>
折り返し先: 090-1234-5678（または 03-5555-0199）
郵送先: 〒150-0001 東京都渋谷区神宮前1-2-3
社内サーバー: 192.168.10.24 / 管理画面 https://internal.example.co.jp/admin
決済テスト番号: 4111-1111-1111-1111
Authorization: Bearer secret_demo_token_20261229xyz`;

const SAMPLE_CUSTOM_WORDS = '佐藤 花子, 東京都渋谷区神宮前1-2-3';

const RULE_ITEMS: ReadonlyArray<{
  key: keyof Pick<
    MaskRuleOptions,
    'email' | 'phone' | 'postalCode' | 'creditCard' | 'ipv4' | 'apiKey' | 'url'
  >;
  label: string;
}> = [
  { key: 'email', label: 'メールアドレス' },
  { key: 'phone', label: '電話番号（携帯・固定）' },
  { key: 'postalCode', label: '郵便番号' },
  { key: 'creditCard', label: 'クレジットカード番号' },
  { key: 'ipv4', label: 'IPv4 アドレス' },
  { key: 'apiKey', label: 'APIキー・Bearerトークン' },
  { key: 'url', label: 'URL（http / https）' },
];

export function TextMaskerTool() {
  const inputId = useId();
  const customWordsId = useId();
  const customCaseId = useId();
  const ruleBaseId = useId();

  const [text, setText] = useState('');
  const [style, setStyle] = useState<MaskStyle>('numberedTag');
  const [options, setOptions] = useState<MaskRuleOptions>(DEFAULT_MASK_OPTIONS);
  const [statusMessage, setStatusMessage] = useState('');

  const result = useMemo(
    () => maskSensitiveText(text, options, style),
    [text, options, style],
  );

  function toggleRule(
    key: keyof Pick<
      MaskRuleOptions,
      'email' | 'phone' | 'postalCode' | 'creditCard' | 'ipv4' | 'apiKey' | 'url'
    >,
    checked: boolean,
  ) {
    setOptions((prev) => ({ ...prev, [key]: checked }));
  }

  function handleLoadSample() {
    setText(SAMPLE_TEXT);
    setOptions((prev) => ({
      ...prev,
      customWords: prev.customWords.trim() ? prev.customWords : SAMPLE_CUSTOM_WORDS,
    }));
    setStatusMessage('サンプル文章と任意伏せ字ワードを読み込みました。');
  }

  function handleClear() {
    setText('');
    setStatusMessage('入力をクリアしました。');
  }

  async function handleCopy() {
    if (!result.maskedText) return;
    try {
      await navigator.clipboard.writeText(result.maskedText);
      setStatusMessage('マスキング後のテキストをクリップボードにコピーしました。');
    } catch {
      setStatusMessage('コピーに失敗しました。手動でテキストを選択してコピーしてください。');
    }
  }

  const secretAndCardCount =
    result.counts.apiKey + result.counts.creditCard + result.counts.ipv4;
  const contactCount = result.counts.email + result.counts.phone + result.counts.postalCode;

  return (
    <div className="stack-md">
      <p className="callout callout-safe">
        入力した文章・個人情報はブラウザ内のメモリだけで検出・伏せ字化され、外部サーバーへ送信・保存されることは一切ありません。生成AIへの質問前の下処理にも安全に使えます。
      </p>

      <div className="breadcrumb-row">
        <div className="mode-tabs" role="group" aria-label="置換形式">
          <button
            type="button"
            className="mode-tab"
            aria-pressed={style === 'numberedTag'}
            onClick={() => setStyle('numberedTag')}
          >
            連番タグ（AI向け）
          </button>
          <button
            type="button"
            className="mode-tab"
            aria-pressed={style === 'categoryTag'}
            onClick={() => setStyle('categoryTag')}
          >
            種別ラベル
          </button>
          <button
            type="button"
            className="mode-tab"
            aria-pressed={style === 'bullets'}
            onClick={() => setStyle('bullets')}
          >
            伏せ字（●）
          </button>
        </div>

        <div className="pill-row pill-row-start">
          <button type="button" className="btn btn-subtle btn-sm" onClick={handleLoadSample}>
            サンプル文章で試す
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void handleCopy()}
            disabled={!result.maskedText}
          >
            マスク結果をコピー
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleClear}
            disabled={!text}
          >
            クリア
          </button>
        </div>
      </div>

      <div className="masker-io-grid">
        <div className="field">
          <label htmlFor={inputId} className="field-label">
            元のテキスト（個人情報・機密を含む文章）
          </label>
          <textarea
            id={inputId}
            className="textarea masker-textarea"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (statusMessage) setStatusMessage('');
            }}
            placeholder="メール本文、エラーログ、問い合わせ内容などを貼り付けてください（端末内だけで処理されます）"
          />
        </div>

        <div className="field">
          <span className="field-label">マスキング結果プレビュー</span>
          <div
            className="masker-preview-surface"
            aria-label="マスキング結果プレビュー"
            tabIndex={0}
          >
            {!text ? (
              <span className="masker-preview-placeholder">
                左側に文章を入力すると、検出された箇所がハイライトされた安全なテキストがここに表示されます。
              </span>
            ) : (
              result.segments.map((seg, idx) =>
                seg.kind === 'plain' ? (
                  <span key={idx}>{seg.text}</span>
                ) : (
                  <mark
                    key={idx}
                    className="masker-highlight"
                    title={`${CATEGORY_META[seg.category].label}`}
                  >
                    {seg.replacement}
                  </mark>
                ),
              )
            )}
          </div>
        </div>
      </div>

      <div className="stack-sm">
        <span className="field-label">自動検出する項目</span>
        <div className="masker-options-grid" role="group" aria-label="自動検出する項目">
          {RULE_ITEMS.map((item) => {
            const checkboxId = `${ruleBaseId}-${item.key}`;
            return (
              <label key={item.key} htmlFor={checkboxId} className="checkbox-label">
                <input
                  id={checkboxId}
                  type="checkbox"
                  checked={options[item.key]}
                  onChange={(e) => toggleRule(item.key, e.target.checked)}
                />
                <span>{item.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="field">
        <div className="field-header-row">
          <label htmlFor={customWordsId} className="field-label">
            追加の伏せ字ワード（任意・改行またはカンマ区切り）
          </label>
          <label htmlFor={customCaseId} className="checkbox-label">
            <input
              id={customCaseId}
              type="checkbox"
              checked={options.ignoreCaseCustom}
              onChange={(e) =>
                setOptions((prev) => ({ ...prev, ignoreCaseCustom: e.target.checked }))
              }
            />
            <span>英字の大文字・小文字を区別しない</span>
          </label>
        </div>
        <textarea
          id={customWordsId}
          className="textarea masker-custom-input"
          value={options.customWords}
          onChange={(e) =>
            setOptions((prev) => ({ ...prev, customWords: e.target.value }))
          }
          placeholder="例: 担当者名, 株式会社〇〇, 社内プロジェクト名"
        />
      </div>

      <div className="stats-grid" aria-label="検出サマリー">
        <div className="stat-tile stat-primary">
          <span className="stat-label">合計マスク件数</span>
          <span className="stat-value">{result.totalMatches.toLocaleString()}件</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">連絡先（メール・電話・郵便）</span>
          <span className="stat-value">{contactCount.toLocaleString()}件</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">鍵・カード・IP</span>
          <span className="stat-value">{secretAndCardCount.toLocaleString()}件</span>
        </div>
        <div className="stat-tile">
          <span className="stat-label">任意ワード / URL</span>
          <span className="stat-value">
            {(result.counts.custom + result.counts.url).toLocaleString()}件
          </span>
        </div>
      </div>

      {result.mappings.length > 0 && (
        <details className="disclosure">
          <summary>
            置換対応表（端末内のみ・{result.mappings.length}種類）
          </summary>
          <div className="disclosure-body">
            <div className="audit-table-wrap">
              <table className="audit-table">
                <thead>
                  <tr>
                    <th scope="col">置換後</th>
                    <th scope="col">種別</th>
                    <th scope="col">元の文字列</th>
                    <th scope="col">回数</th>
                  </tr>
                </thead>
                <tbody>
                  {result.mappings.map((entry, idx) => (
                    <tr key={`${entry.category}-${entry.replacement}-${idx}`}>
                      <td className="font-mono">{entry.replacement}</td>
                      <td>{CATEGORY_META[entry.category as MaskCategory].label}</td>
                      <td className="font-mono" style={{ overflowWrap: 'anywhere' }}>
                        {entry.original}
                      </td>
                      <td className="tabular-nums">{entry.count}回</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      )}

      <p className="status-line" role="status" aria-live="polite">
        {statusMessage}
      </p>
    </div>
  );
}
