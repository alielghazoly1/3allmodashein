import { useEffect, useRef } from 'react';

const FORMATS = ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'itf', 'data_matrix', 'pdf417'];
const EVERY_MS = 300;

let detector;
/** The reader (its WebAssembly is served by us), loaded the first time the camera opens. */
async function loadDetector() {
  detector ??= (async () => {
    const [{ BarcodeDetector, prepareZXingModule }, { default: wasm }] = await Promise.all([
      import('barcode-detector/ponyfill'),
      import('zxing-wasm/reader/zxing_reader.wasm?url'),
    ]);
    prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasm : prefix + path) } });
    return new BarcodeDetector({ formats: FORMATS });
  })();
  try {
    return await detector;
  } catch (err) {
    detector = undefined;
    throw err;
  }
}

/** Reads the barcodes the camera sees while `active`; `onCode(text)` once, for the first one. */
export function useBarcodeScan({ getVideo, active, onCode }) {
  const callback = useRef(onCode);
  useEffect(() => {
    callback.current = onCode;
  });
  useEffect(() => {
    if (!active) return undefined;
    let stopped = false;
    let timer;
    (async () => {
      const reader = await loadDetector().catch(() => null); // without it, taking a photo still works
      const look = async () => {
        if (stopped || !reader) return;
        const video = getVideo();
        const codes = video?.videoWidth ? await reader.detect(video).catch(() => []) : [];
        if (stopped) return;
        const text = codes.find((code) => code.rawValue)?.rawValue;
        if (text) return callback.current(text);
        timer = setTimeout(look, EVERY_MS);
      };
      look();
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, getVideo]);
}
