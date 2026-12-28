import { describe, expect, it } from 'vitest';
import {
  MAX_QR_LENGTH,
  buildQrFilename,
  buildWifiPayload,
  calculateContrastRatio,
  escapeWifiField,
  evaluateQrContrast,
  validateQrInput,
} from './logic';

describe('qr-generator logic', () => {
  it('validates empty and overly long inputs', () => {
    expect(validateQrInput('   ').valid).toBe(false);
    expect(validateQrInput('https://example.com').valid).toBe(true);
    expect(validateQrInput('a'.repeat(MAX_QR_LENGTH + 1)).valid).toBe(false);
  });

  it('escapes special characters in Wi-Fi QR payloads', () => {
    expect(escapeWifiField('a;b,c:d"e\\f')).toBe('a\\;b\\,c\\:d\\"e\\\\f');
    expect(
      buildWifiPayload({
        ssid: 'Home:WiFi;1',
        password: 'p,a\\ss',
        encryption: 'WPA',
        hidden: true,
      }),
    ).toBe('WIFI:T:WPA;S:Home\\:WiFi\\;1;P:p\\,a\\\\ss;H:true;;');
  });

  it('omits password for nopass Wi-Fi networks', () => {
    expect(
      buildWifiPayload({
        ssid: 'Guest',
        password: 'ignored',
        encryption: 'nopass',
        hidden: false,
      }),
    ).toBe('WIFI:T:nopass;S:Guest;P:;H:false;;');
  });

  it('calculates contrast ratio and warns on low or inverted contrast', () => {
    expect(calculateContrastRatio('#000000', '#ffffff')).toBe(21);
    expect(evaluateQrContrast('#111111', '#ffffff').safe).toBe(true);

    const low = evaluateQrContrast('#cccccc', '#ffffff');
    expect(low.safe).toBe(false);
    expect(low.warning).toBeDefined();

    const inverted = evaluateQrContrast('#ffffff', '#000000');
    expect(inverted.safe).toBe(false);
    expect(inverted.inverted).toBe(true);
  });

  it('sanitizes QR download filenames', () => {
    expect(buildQrFilename('https://example.com/hello?a=1', 'png')).toBe(
      'hibitool-example-com-hello-a-1.png',
    );
    expect(buildQrFilename('   ', 'svg')).toBe('hibitool-qrcode.svg');
  });
});
