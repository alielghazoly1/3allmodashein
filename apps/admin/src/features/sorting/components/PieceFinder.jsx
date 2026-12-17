import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download, ImageUp, LoaderCircle, RotateCcw, ScanLine } from 'lucide-react';
import { VISUAL } from '@3allmoda/shared';
import { Alert, Button, Modal, notifyError, useCamera } from '@3allmoda/ui';
import { useLazyScanCodeQuery, useSearchByPhotoMutation } from '../sortingApi';
import { useBarcodeScan } from '../useBarcodeScan';
import { embedPiece, prepare } from '../visual/engine';
import { useVisualEngine } from '../visual/useFingerprints';

const ERRORS = {
  integrity: 'ملف البحث اتحمّل ناقص أو متغيّر — جرب تاني',
  download: 'التحميل وقف — اتأكد من النت وجرب تاني',
  photo: 'الصورة دي مش راضية تتقري — صوّر تاني',
};

/** Search by photo is made ready once on each device: its size, then how far the download is. */
function EngineNotice() {
  const { status, progress } = useVisualEngine();
  if (status === 'ready') return null;
  if (status === 'unsupported') return <Alert tone="warning">المتصفح ده مش بيدعم البحث بالصورة — حدّثه أو استخدم كروم. سكان الباركود شغال عادي.</Alert>;
  if (status === 'loading') {
    return (
      <div className="space-y-2 rounded-2xl bg-cream-100 px-4 py-3" role="status">
        <p className="flex items-center gap-2 text-sm font-bold">
          <LoaderCircle className="size-4 animate-spin" aria-hidden /> {progress < 1 ? `بنجهّز البحث بالصورة… ${Math.round(progress * 100)}%` : 'ثواني ونبدأ…'}
        </p>
        <span className="block h-1.5 overflow-hidden rounded-full bg-ink/10">
          <span className="block h-full rounded-full bg-blush-500 transition-[width]" style={{ width: `${progress * 100}%` }} />
        </span>
      </div>
    );
  }
  return (
    <Alert
      tone={status === 'error' ? 'danger' : 'info'}
      title={status === 'error' ? 'تجهيز البحث بالصورة موقفش صح' : 'البحث بالصورة محتاج تجهيز مرة واحدة على الجهاز ده'}
      action={
        <Button size="sm" icon={Download} onClick={() => prepare().catch((err) => toast.error(ERRORS[err.message] ?? 'البحث بالصورة مش راضي يشتغل على الجهاز ده'))}>
          {status === 'error' ? 'جرب تاني' : 'جهّزه دلوقتي'}
        </Button>
      }
    >
      تحميل حوالي 110 ميجا — يفضل على واي فاي.
    </Alert>
  );
}

/**
 * «دوّر على القطعة» — one camera for both: a barcode or QR code in front of it is read by itself; the button takes a
 * photo of the piece and looks for the customers' photos closest to it. A photo from the device works too.
 *   onResult({ kind: 'code', code, orders, similar } | { kind: 'photo', preview, items })
 */
export function PieceFinder({ code, onResult, onClose }) {
  const { status: engine } = useVisualEngine();
  const { videoRef, status: camera, error: cameraError, start, capture } = useCamera();
  const [busy, setBusy] = useState(null); // 'code' | 'photo'
  const [scanCode] = useLazyScanCodeQuery();
  const [searchByPhoto] = useSearchByPhotoMutation();
  const video = useRef(null);
  const file = useRef(null);

  const attach = useCallback(
    (node) => {
      video.current = node;
      videoRef(node);
    },
    [videoRef],
  );
  const getVideo = useCallback(() => video.current, []);
  useEffect(() => {
    start();
  }, [start]);

  const onCode = async (text) => {
    setBusy('code');
    navigator.vibrate?.(60);
    try {
      onResult({ kind: 'code', code: text, ...(await scanCode(text).unwrap()) });
    } catch (err) {
      notifyError(err);
      setBusy(null);
    }
  };
  // a code was read already and belongs to nothing: now it waits for a photo of the piece
  useBarcodeScan({ getVideo, active: camera === 'ready' && !busy && !code, onCode });

  const search = async (blob) => {
    if (!blob) return;
    setBusy('photo');
    try {
      const vector = await embedPiece(blob);
      const { items } = await searchByPhoto({ version: VISUAL.version, vector }).unwrap();
      onResult({ kind: 'photo', preview: URL.createObjectURL(blob), items, code });
    } catch (err) {
      if (err?.status) notifyError(err);
      else toast.error(ERRORS[err?.message] ?? 'البحث بالصورة وقف — جرب تاني');
      setBusy(null);
    }
  };

  const ready = engine === 'ready' && !busy;
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={ScanLine}
      title="دوّر على القطعة"
      description={code ? 'الكود ده جديد علينا — صوّر القطعة نفسها وهنفتكره المرة الجاية.' : 'وجّه الكاميرا على الباركود ويتقري لوحده — أو صوّر القطعة نفسها.'}
    >
      <div className="space-y-4">
        {camera === 'error' ? (
          <Alert
            tone="warning"
            title="الكاميرا مش شغالة"
            action={
              <Button size="sm" variant="secondary" icon={RotateCcw} onClick={start}>
                جرب تاني
              </Button>
            }
          >
            {cameraError} — تقدر تختار صورة من الجهاز.
          </Alert>
        ) : (
          <div className="relative mx-auto aspect-square max-h-[55dvh] overflow-hidden rounded-3xl bg-ink">
            <video ref={attach} autoPlay playsInline muted className="size-full object-cover" />
            <span className="pointer-events-none absolute inset-[9%] rounded-3xl border-2 border-white/70" aria-hidden />
            {(camera !== 'ready' || busy) && (
              <div className="absolute inset-0 grid place-items-center bg-ink/55 text-cream-50" role="status">
                <span className="flex flex-col items-center gap-2 text-sm font-bold">
                  <LoaderCircle className="size-8 animate-spin" aria-hidden />
                  {busy === 'photo' ? 'بندوّر على اللي شبهها…' : busy === 'code' ? 'قرينا الكود…' : 'بنفتح الكاميرا…'}
                </span>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 flex justify-center pb-4">
              <button
                type="button"
                onClick={async () => search(await capture())}
                disabled={camera !== 'ready' || !ready}
                className="grid size-16 place-items-center rounded-full border-4 border-white/90 bg-white/20 backdrop-blur transition active:scale-95 disabled:opacity-40"
                aria-label="صوّر القطعة ودوّر"
              >
                <span className="size-11 rounded-full bg-white" />
              </button>
            </div>
          </div>
        )}
        <EngineNotice />
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          name="piece"
          onChange={(event) => {
            search(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <Button variant="secondary" icon={ImageUp} fullWidth disabled={!ready} onClick={() => file.current?.click()}>
          اختار صورة من الجهاز
        </Button>
      </div>
    </Modal>
  );
}
