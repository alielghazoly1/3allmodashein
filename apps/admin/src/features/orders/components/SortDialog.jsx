import { useState } from 'react';
import { toast } from 'sonner';
import { Camera, ListChecks, PackageCheck } from 'lucide-react';
import { UPLOAD_LIMITS } from '@3allmoda/shared';
import {
  Button,
  Field,
  ImagesPicker,
  Modal,
  TextArea,
  UploadProgressBar,
  notifyError,
  prepareImages,
  useCamera,
  useUploadProgress,
} from '@3allmoda/ui';
import { useSortOrderMutation } from '../ordersApi';
import { CameraDialog } from './CameraDialog';

const MAX = UPLOAD_LIMITS.maxSortingPhotos;

/** Sorting done: photos of the products (camera or files) + an optional note for the customer. */
export function SortDialog({ order, open, onClose }) {
  const [photos, setPhotos] = useState([]);
  const [note, setNote] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const { videoRef, status: cameraStatus, error: cameraError, start, stop, capture } = useCamera();
  const [sortOrder, { isLoading }] = useSortOrderMutation();
  const [preparing, setPreparing] = useState(false);
  const { uploadId, progress } = useUploadProgress();
  const busy = isLoading || preparing;
  // what the team prepared to buy: the sorter checks it against what arrived
  const expected = { products: order.products?.length ?? 0, pieces: (order.products ?? []).reduce((sum, product) => sum + (product.qty ?? 1), 0) };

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
    setNote('');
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
    if (note.trim()) formData.append('note', note.trim());

    try {
      await sortOrder({ id: order.id, formData, uploadId }).unwrap();
      toast.success(photos.length ? `تم الفرز ورفع ${photos.length} صور للعميل` : 'تم تسجيل الفرز');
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
        icon={PackageCheck}
        title="تم فرز الطلب"
        description={`طلب ${order.code} — الصور هتظهر للعميل في صفحة متابعة الطلب.`}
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
                  ? `تأكيد الفرز ورفع ${photos.length} صور`
                  : 'تأكيد الفرز بدون صور'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {expected.products > 0 && (
            <p className="flex items-center gap-2.5 rounded-2xl bg-violet-50 px-4 py-3 text-sm text-violet-900 ring-1 ring-violet-200/70">
              <ListChecks className="size-[18px] shrink-0 text-violet-600" aria-hidden />
              <span>
                المفروض يكون في الطلب <b>{expected.products} منتج ({expected.pieces} قطعة)</b> — قائمتهم بالصور والمقاسات في كارت «منتجات الطلب».
              </span>
            </p>
          )}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">صور المنتجات</p>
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
            <p className="text-xs text-ink-muted">لحد {MAX} صور. الصور الكبيرة بتتصغر تلقائياً قبل الرفع.</p>
          </div>

          <Field label="رسالة للعميل" htmlFor="sortNote" optional>
            <TextArea
              id="sortNote"
              rows={2}
              maxLength={300}
              className="min-h-20"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="مثلاً: كل القطع وصلت سليمة ✨"
            />
          </Field>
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
