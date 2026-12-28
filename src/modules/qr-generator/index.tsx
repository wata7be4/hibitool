import { useEffect, useId, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  type ErrorCorrectionLevel,
  type WifiEncryption,
  buildQrFilename,
  buildWifiPayload,
  evaluateQrContrast,
  validateQrInput,
} from './logic';

type QrMode = 'text' | 'wifi';

export function QrGeneratorTool() {
  const textId = useId();
  const ssidId = useId();
  const passwordId = useId();
  const encryptionId = useId();
  const hiddenId = useId();
  const levelId = useId();
  const sizeId = useId();
  const fgId = useId();
  const bgId = useId();

  const [mode, setMode] = useState<QrMode>('text');
  const [textInput, setTextInput] = useState('https://wata7be4.github.io/hibitool/');
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const [encryption, setEncryption] = useState<WifiEncryption>('WPA');
  const [hidden, setHidden] = useState(false);

  const [errorLevel, setErrorLevel] = useState<ErrorCorrectionLevel>('M');
  const [size, setSize] = useState<number>(320);
  const [fgColor, setFgColor] = useState('#111815');
  const [bgColor, setBgColor] = useState('#ffffff');

  const [svgRaw, setSvgRaw] = useState('');
  const [pngDataUrl, setPngDataUrl] = useState('');
  const [genError, setGenError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const payload = useMemo(() => {
    if (mode === 'text') return textInput;
    return buildWifiPayload({ ssid, password, encryption, hidden });
  }, [mode, textInput, ssid, password, encryption, hidden]);

  const validation = useMemo(() => validateQrInput(payload), [payload]);
  const contrast = useMemo(
    () => evaluateQrContrast(fgColor, bgColor),
    [fgColor, bgColor],
  );

  useEffect(() => {
    if (!validation.valid) {
      setSvgRaw('');
      setPngDataUrl('');
      setGenError('');
      return;
    }

    let cancelled = false;
    const options = {
      errorCorrectionLevel: errorLevel,
      margin: 2,
      width: size,
      color: {
        dark: fgColor,
        light: bgColor,
      },
    };

    Promise.all([
      QRCode.toString(payload, { ...options, type: 'svg' }),
      QRCode.toDataURL(payload, options),
    ])
      .then(([svg, dataUrl]) => {
        if (cancelled) return;
        setSvgRaw(svg);
        setPngDataUrl(dataUrl);
        setGenError('');
      })
      .catch(() => {
        if (cancelled) return;
        setSvgRaw('');
        setPngDataUrl('');
        setGenError('QRコードの生成に失敗しました。入力内容や文字数をご確認ください。');
      });

    return () => {
      cancelled = true;
    };
  }, [payload, validation.valid, errorLevel, size, fgColor, bgColor]);

  const svgPreviewSrc = svgRaw
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgRaw)}`
    : '';

  const downloadLabel = mode === 'text' ? textInput : `wifi-${ssid || 'network'}`;

  function handleDownloadSvg() {
    if (!svgRaw) return;
    const blob = new Blob([svgRaw], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildQrFilename(downloadLabel, 'svg');
    link.click();
    URL.revokeObjectURL(url);
    setStatusMessage('SVGファイルを保存しました。');
  }

  async function handleCopySvg() {
    if (!svgRaw) return;
    try {
      await navigator.clipboard.writeText(svgRaw);
      setStatusMessage('SVGコードをクリップボードにコピーしました。');
    } catch {
      setStatusMessage('コピーに失敗しました。SVG保存ボタンをご利用ください。');
    }
  }

  return (
    <div className="qr-layout">
      <div className="stack-md">
        <div className="breadcrumb-row">
          <div className="mode-tabs" role="group" aria-label="QRコードの種類">
            <button
              type="button"
              className="mode-tab"
              aria-pressed={mode === 'text'}
              onClick={() => setMode('text')}
            >
              テキスト / URL
            </button>
            <button
              type="button"
              className="mode-tab"
              aria-pressed={mode === 'wifi'}
              onClick={() => setMode('wifi')}
            >
              Wi-Fi 接続
            </button>
          </div>
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={() => {
              if (mode === 'wifi') {
                setSsid('Cafe-Guest-5G');
                setPassword('hibitool2026');
                setEncryption('WPA');
                setHidden(false);
                setStatusMessage('Wi-Fi のサンプル情報を入力しました。');
              } else {
                setTextInput('https://wata7be4.github.io/hibitool/');
                setStatusMessage('日々ツールの URL をセットしました。');
              }
            }}
          >
            {mode === 'wifi' ? 'Wi-Fi サンプルで試す' : 'このサイトのURLをセット'}
          </button>
        </div>

        {mode === 'text' ? (
          <div className="field">
            <label htmlFor={textId} className="field-label">
              テキストまたは URL
            </label>
            <textarea
              id={textId}
              className="textarea"
              style={{ minBlockSize: '8rem' }}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="https://example.com や任意のテキスト"
            />
          </div>
        ) : (
          <div className="stack-sm">
            <div className="field">
              <label htmlFor={ssidId} className="field-label">
                ネットワーク名（SSID）
              </label>
              <input
                id={ssidId}
                type="text"
                className="input"
                value={ssid}
                onChange={(e) => setSsid(e.target.value)}
                placeholder="例: Home-WiFi"
              />
            </div>
            <div className="controls-grid">
              <div className="field">
                <label htmlFor={encryptionId} className="field-label">
                  暗号化方式
                </label>
                <select
                  id={encryptionId}
                  className="select"
                  value={encryption}
                  onChange={(e) => setEncryption(e.target.value as WifiEncryption)}
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">暗号化なし</option>
                </select>
              </div>
              {encryption !== 'nopass' && (
                <div className="field">
                  <label htmlFor={passwordId} className="field-label">
                    パスワード
                  </label>
                  <input
                    id={passwordId}
                    type="text"
                    className="input input-mono"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Wi-Fi パスワード"
                  />
                </div>
              )}
            </div>
            <label htmlFor={hiddenId} className="checkbox-label">
              <input
                id={hiddenId}
                type="checkbox"
                checked={hidden}
                onChange={(e) => setHidden(e.target.checked)}
              />
              <span>非公開ネットワーク（ステルス SSID）</span>
            </label>
            <p className="field-hint">
              入力した Wi-Fi 情報はブラウザ内だけで QR コード化され、外部に送信されません。
            </p>
          </div>
        )}

        <div className="controls-grid">
          <div className="field">
            <label htmlFor={levelId} className="field-label">
              誤り訂正レベル
            </label>
            <select
              id={levelId}
              className="select"
              value={errorLevel}
              onChange={(e) => setErrorLevel(e.target.value as ErrorCorrectionLevel)}
            >
              <option value="L">L（7% 復元）</option>
              <option value="M">M（15% 復元・標準）</option>
              <option value="Q">Q（25% 復元）</option>
              <option value="H">H（30% 復元）</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor={sizeId} className="field-label">
              PNG 書き出しサイズ
            </label>
            <select
              id={sizeId}
              className="select"
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
            >
              <option value={200}>200 × 200 px</option>
              <option value={320}>320 × 320 px</option>
              <option value={512}>512 × 512 px</option>
            </select>
          </div>
        </div>

        <div className="controls-grid">
          <div className="field">
            <label htmlFor={fgId} className="field-label">
              前景色（ドット）
            </label>
            <div className="color-field-row">
              <input
                id={fgId}
                type="color"
                className="color-input"
                value={fgColor}
                onChange={(e) => setFgColor(e.target.value)}
              />
              <code className="tabular-nums">{fgColor}</code>
            </div>
          </div>

          <div className="field">
            <label htmlFor={bgId} className="field-label">
              背景色
            </label>
            <div className="color-field-row">
              <input
                id={bgId}
                type="color"
                className="color-input"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
              />
              <code className="tabular-nums">{bgColor}</code>
            </div>
          </div>
        </div>

        {!contrast.safe && contrast.warning && (
          <p className="callout callout-warn" role="status">
            {contrast.warning}
          </p>
        )}

        {genError && (
          <p className="callout callout-danger" role="alert">
            {genError}
          </p>
        )}
      </div>

      <div className="qr-stage">
        {svgPreviewSrc ? (
          <div className="qr-frame">
            <img
              src={svgPreviewSrc}
              alt={mode === 'text' ? '入力テキストのQRコード' : 'Wi-Fi接続情報のQRコード'}
              width={256}
              height={256}
              className="qr-image"
            />
          </div>
        ) : (
          <p className="text-muted text-sm">
            {mode === 'wifi' && !ssid.trim()
              ? 'SSID を入力するとここに QR コードが表示されます。'
              : validation.reason ?? '内容を入力するとここに QR コードが表示されます。'}
          </p>
        )}

        <div className="pill-row">
          <a
            href={pngDataUrl || undefined}
            download={buildQrFilename(downloadLabel, 'png')}
            className={`btn btn-primary btn-sm ${pngDataUrl ? '' : 'is-disabled'}`}
            aria-disabled={!pngDataUrl}
            onClick={(e) => {
              if (!pngDataUrl) e.preventDefault();
            }}
          >
            PNG 保存
          </a>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleDownloadSvg}
            disabled={!svgRaw}
          >
            SVG 保存
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleCopySvg}
            disabled={!svgRaw}
          >
            SVG コピー
          </button>
        </div>

        <p className="field-hint tabular-nums">
          コントラスト比: {contrast.ratio > 0 ? `${contrast.ratio}:1` : '-'}
        </p>

        <p className="status-line" role="status" aria-live="polite">
          {statusMessage}
        </p>
      </div>
    </div>
  );
}
