import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

export async function scanStream(stream, video, onCode) {
  const hints = new Map([
    [DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
      BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF, BarcodeFormat.CODABAR,
    ]],
    [DecodeHintType.TRY_HARDER, true],
  ]);
  const reader = new BrowserMultiFormatReader(hints);
  let lastSeen = '';
  let lastSeenAt = -Infinity;
  return reader.decodeFromStream(stream, video, (result) => {
    if (!result) return;

    const code = result.getText().trim();
    const now = performance.now();
    const canRegister = code !== lastSeen || now - lastSeenAt >= 1200;
    if (canRegister && code && onCode(code)) lastSeen = code;
    if (code === lastSeen) lastSeenAt = now;
  });
}
