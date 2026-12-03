import { Camera, Check, LoaderCircle } from 'lucide-react';
import { Alert, Button, Modal } from '@3allmoda/ui';

/**
 * Live camera to photograph the products right from the dashboard.
 * The parent owns useCamera() and starts it when opening this dialog.
 */
export function CameraDialog({ videoRef, status, error, onShoot, open, onClose, count, max }) {
  const full = count >= max;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      icon={Camera}
      title="تصوير المنتجات"
      description={`صوّر المنتجات عشان العميل يطمن — ${count} من ${max} صور`}
      footer={
        <Button icon={Check} onClick={onClose}>
          تم
        </Button>
      }
    >
      {status === 'error' ? (
        <Alert tone="warning" title="الكاميرا مش شغالة">
          {error} — تقدر تختار الصور من الجهاز بدل الكاميرا.
        </Alert>
      ) : (
        <div className="relative overflow-hidden rounded-2xl bg-ink">
          <video ref={videoRef} autoPlay playsInline muted className="aspect-[3/4] w-full object-cover sm:aspect-video" />
          {status !== 'ready' && (
            <div className="absolute inset-0 grid place-items-center text-cream-50">
              <LoaderCircle className="size-8 animate-spin" />
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 flex justify-center bg-linear-to-t from-ink/70 to-transparent pt-10 pb-5">
            <button
              type="button"
              onClick={onShoot}
              disabled={status !== 'ready' || full}
              className="grid size-18 place-items-center rounded-full border-4 border-white/90 bg-white/20 backdrop-blur transition active:scale-95 disabled:opacity-40"
              aria-label="التقاط صورة"
            >
              <span className="size-13 rounded-full bg-white" />
            </button>
          </div>
        </div>
      )}
      {full && <p className="mt-3 text-center text-sm font-semibold text-amber-700">وصلت للحد الأقصى ({max} صور).</p>}
    </Modal>
  );
}
