import { useState } from 'react';
import { toast } from 'sonner';
import { Camera, PackageCheck, PartyPopper, SearchX } from 'lucide-react';
import { PHOTOS, UPLOAD_LIMITS, formatCount } from '@3allmoda/shared';
import {
  Button,
  ImagesPicker,
  Modal,
  UploadProgressBar,
  notifyError,
  prepareImages,
  useCamera,
  useUploadProgress,
} from '@3allmoda/ui';
import { useSortOrderMutation } from '../ordersApi';
import { CameraDialog } from './CameraDialog';

const MAX = UPLOAD_LIMITS.maxSortingPhotos;

/**
 * Sorting done — the order moves to «تم الفرز»; photos of the products for the customer are optional.
 *   order — { id, code, customer, photos? } (`photos`: the sorting desk's, each found or not)
 */
export function SortDialog({ order, open, onClose }) {
  const [photos, setPhotos] = useState([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const { videoRef, status: cameraStatus, error: cameraError, start, stop, capture } = useCamera();
  const [sortOrder, { isLoading }] = useSortOrderMutation();
  const [preparing, setPreparing] = useState(false);
  const { uploadId, progress } = useUploadProgress();
  const busy = isLoading || preparing;
  const pieces = order.sorting?.photos ?? (order.foundCount !== undefined ? order.photos : []);
  const missing = pieces.filter((photo) => !photo.found).length;
  const complete = pieces.length > 0 && !missing;

  const openCamera = () => {
    setCameraOpen(true);
    start();
  };
  const closeCamera = () => {
    stop();
    setCameraOpen(false);
  };
  const shoot = async () => {
    const file = await capture();
    if (file) setPhotos((current) => [...current, file].slice(0, MAX));
  };

  const close = () => {
    setPhotos([]);
    onClose();
  };

  const submit = async () => {
    const formData = new FormData();
    setPreparing(true);
    try {
      const files = await prepareImages(photos); // ≤ 1600px WebP → fast upload, small storage
      files.forEach((file) => formData.append('photos', file));
    } catch (err) {
      toast.error(err.message);
      return;
    } finally {
      setPreparing(false);
    }

    try {
      await sortOrder({ id: order.id, formData, uploadId }).unwrap();
      toast.success(photos.length ? `تم الفرز ورفع ${formatCount(photos.length, PHOTOS)} للعميل` : 'تم تسجيل الفرز');
      close();
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={close}
        size="lg"
        icon={complete ? PartyPopper : PackageCheck}
        title={complete ? `أوردر ${order.customer?.name ?? ''} كمل` : 'تم فرز الطلب'}
        description={`طلب ${order.code}${complete ? ' — كل القطع اتلقت. أكّد عشان يتنقل لـ «تم الفرز».' : ' — هيتنقل لـ «تم الفرز».'}`}
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              إلغاء
            </Button>
            <Button onClick={submit} loading={busy} icon={PackageCheck}>
              {busy && photos.length
                ? progress?.phase === 'uploading'
                  ? `جاري رفع الصور… ${progress.percent}%`
                  : progress?.phase === 'processing'
                    ? 'بنحفظ الصور…'
                    : 'بنجهز الصور…'
                : photos.length
                  ? `تأكيد الفرز ورفع ${formatCount(photos.length, PHOTOS)}`
                  : 'تأكيد الفرز بدون صور'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {missing > 0 && (
            <p className="flex items-center gap-2.5 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">
              <SearchX className="size-[18px] shrink-0" aria-hidden />
              لسه {formatCount(missing, PHOTOS)} متعلّمتش «لقيتها» — لو ناقصة، سجّلها في «النواقص».
            </p>
          )}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">صور للعميل (اختياري)</p>
              <Button size="sm" variant="dark" icon={Camera} onClick={openCamera} disabled={photos.length >= MAX}>
                صوّر بالكاميرا
              </Button>
            </div>
            <ImagesPicker
              value={photos}
              onChange={setPhotos}
              onError={(message) => toast.error(message)}
              max={MAX}
              disabled={busy}
              uploading={busy}
              progress={isLoading ? progress : null}
            />
            {busy && photos.length > 0 && <UploadProgressBar progress={isLoading ? progress : null} label="جاري رفع الصور" processingLabel="بنحفظ الصور…" />}
            <p className="text-xs text-ink-muted">لحد {formatCount(MAX, PHOTOS)}. الصور الكبيرة بتتصغر تلقائياً قبل الرفع.</p>
          </div>

        </div>
      </Modal>

      <CameraDialog
        videoRef={videoRef}
        status={cameraStatus}
        error={cameraError}
        onShoot={shoot}
        open={cameraOpen}
        onClose={closeCamera}
        count={photos.length}
        max={MAX}
      />
    </>
  );
}
