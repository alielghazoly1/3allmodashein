import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImageUp, LoaderCircle, RotateCcw, ScanLine } from 'lucide-react';
import { Alert, Button, Modal, notifyError, pastedImages, useCamera, useFileDrop } from '@3allmoda/ui';
import { useLazyScanCodeQuery, useSearchByPhotoMutation, useVisualReadyQuery } from '../sortingApi';
import { fileToPiece, toPiece } from '../piecePhoto';
import { useBarcodeScan } from '../useBarcodeScan';

/** The photo just taken, still, while the server looks for what resembles it — or why it couldn't. */
function TakenPhoto({ piece, error, onRetry, onAnother }) {
  return (
    <div className="space-y-4">
      <div className="relative mx-auto aspect-square max-h-[55dvh] overflow-hidden rounded-3xl bg-ink">
        <img src={piece.preview} alt="القطعة اللي بندوّر عليها" className={`size-full ${piece.taken ? 'object-cover' : 'object-contain'}`} />
        {!error && (
          <div className="absolute inset-0 grid place-items-end bg-gradient-to-t from-ink/70 to-transparent p-5 text-cream-50" role="status">
            <span className="flex w-full items-center justify-center gap-2 text-sm font-bold">
              <LoaderCircle className="size-5 animate-spin" aria-hidden /> بندوّر على اللي شبهها…
            </span>
          </div>
        )}
      </div>
      {error && (
        <>
          <Alert tone="danger">{error}</Alert>
          <div className="grid grid-cols-2 gap-2">
            <Button icon={RotateCcw} onClick={onRetry}>
              جرب تاني
            </Button>
            <Button variant="secondary" icon={Camera} onClick={onAnother}>
              صورة تانية
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * «دوّر على القطعة» — one camera for both: a barcode or QR code in front of it is read by itself; the button takes the
 * photo and searches at once (one press, nothing to confirm). A photo of the device does the same: chosen, dropped or pasted.
 *   onResult({ kind: 'code', code, orders, similar } | { kind: 'photo', piece, items, waiting, code })
 */
export function PieceFinder({ code, onResult, onClose }) {
  useVisualReadyQuery(undefined, { refetchOnMountOrArgChange: true }); // the server wakes up while the camera opens
  const { videoRef, status: camera, error: cameraError, start, stop } = useCamera();
  const [scanCode, { isFetching: readingCode }] = useLazyScanCodeQuery();
  const [searchByPhoto] = useSearchByPhotoMutation();
  const [piece, setPiece] = useState(null); // the photo taken: from here on there is no camera
  const [error, setError] = useState(null);
  const video = useRef(null);
  const input = useRef(null);
  const request = useRef(null);
  const taking = useRef(false); // a double press is one photo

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
  useEffect(() => () => request.current?.abort(), []); // closed while searching: no answer pops up later

  const search = async (wanted) => {
    setError(null);
    setPiece(wanted);
    request.current = searchByPhoto(wanted.file);
    try {
      const { items, waiting } = await request.current.unwrap();
      onResult({ kind: 'photo', piece: wanted, items, waiting, code });
    } catch (err) {
      if (err?.name !== 'AbortError') setError(err?.data?.message ?? 'النت وقف في النص — جرب تاني');
    }
  };

  /** `make` draws the photo; the camera closes as soon as it is drawn. */
  const take = async (make) => {
    if (taking.current) return;
    taking.current = true;
    try {
      const made = make();
      video.current?.pause();
      const wanted = await made;
      stop();
      await search(wanted);
    } catch {
      video.current?.play().catch(() => {});
      notifyError({ data: { message: 'الصورة دي مش راضية تتفتح — جرب صورة JPG أو سكرين شوت' } });
    } finally {
      taking.current = false;
    }
  };
  const shoot = () => {
    navigator.vibrate?.(30);
    take(async () => ({ ...(await toPiece(video.current, { square: true })), taken: true }));
  };
  const choose = (files) => files[0] && take(() => fileToPiece(files[0]));
  const another = () => {
    setPiece(null);
    setError(null);
    start();
  };

  const onCode = async (text) => {
    navigator.vibrate?.(60);
    try {
      onResult({ kind: 'code', code: text, ...(await scanCode(text).unwrap()) });
    } catch (err) {
      notifyError(err);
    }
  };
  // a code was read already and belongs to nothing: now it waits for a photo of the piece
  useBarcodeScan({ getVideo, active: camera === 'ready' && !readingCode && !piece && !code, onCode });

  const drop = useFileDrop({ onFiles: choose, disabled: Boolean(piece) });
  const paste = useRef(null);
  useEffect(() => {
    paste.current = (event) => !piece && choose(pastedImages(event));
  });
  useEffect(() => {
    const onPaste = (event) => paste.current(event);
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={ScanLine}
      title="دوّر على القطعة"
      description={piece ? undefined : code ? 'الكود ده جديد علينا — صوّر القطعة نفسها وهنفتكره المرة الجاية.' : 'صوّر القطعة أو ارفع صورتها — والباركود بيتقري لوحده.'}
    >
      {piece ? (
        <TakenPhoto piece={piece} error={error} onRetry={() => search(piece)} onAnother={another} />
      ) : (
        <div {...drop.props} className={`space-y-4 rounded-3xl ${drop.isOver ? 'ring-2 ring-blush-400' : ''}`}>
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
              {cameraError} — تقدر ترفع صورة من الجهاز.
            </Alert>
          ) : (
            <div className="relative mx-auto aspect-square max-h-[55dvh] overflow-hidden rounded-3xl bg-ink">
              <video ref={attach} autoPlay playsInline muted className="size-full object-cover" />
              <span className="pointer-events-none absolute inset-[9%] rounded-3xl border-2 border-white/70" aria-hidden />
              {(camera !== 'ready' || readingCode) && (
                <div className="absolute inset-0 grid place-items-center bg-ink/55 text-cream-50" role="status">
                  <span className="flex flex-col items-center gap-2 text-sm font-bold">
                    <LoaderCircle className="size-8 animate-spin" aria-hidden />
                    {readingCode ? 'قرينا الكود…' : 'بنفتح الكاميرا…'}
                  </span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 flex justify-center pb-4">
                <button
                  type="button"
                  onClick={shoot}
                  disabled={camera !== 'ready' || readingCode}
                  className="grid size-16 place-items-center rounded-full border-4 border-white/90 bg-white/20 backdrop-blur transition active:scale-95 disabled:opacity-40"
                  aria-label="صوّر القطعة ودوّر"
                >
                  <span className="size-11 rounded-full bg-white" />
                </button>
              </div>
            </div>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            hidden
            name="piece"
            onChange={(event) => {
              choose([...event.target.files]);
              event.target.value = '';
            }}
          />
          <Button variant="secondary" size="lg" icon={ImageUp} fullWidth disabled={readingCode} onClick={() => input.current?.click()}>
            ارفع صورة وشوف اللي شبهها
          </Button>
        </div>
      )}
    </Modal>
  );
}
