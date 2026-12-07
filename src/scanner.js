import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { sameCode } from './products.js';

export async function scanStream(stream, video, onCode, ignoredCode = '') {
  const hints = new Map([
    [DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
      BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF, BarcodeFormat.CODABAR,
    ]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  const reader = new BrowserMultiFormatReader(hints);
  let lastIgnoredAt;
  return reader.decodeFromStream(stream, video, (result) => {
    const code = result?.getText().trim();
    if (ignoredCode) {
      const now = performance.now();
      lastIgnoredAt ??= now;
      if (code && sameCode(code, ignoredCode)) {
        lastIgnoredAt = now;
        return;
      }
      if (code || now - lastIgnoredAt >= 1200) ignoredCode = '';
    }
    if (code) onCode(code);
  });
}
