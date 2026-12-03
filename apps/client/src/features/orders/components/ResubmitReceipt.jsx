import { useState } from 'react';
import { toast } from 'sonner';
import { CircleX, Upload } from 'lucide-react';
import { Alert, Button, Card, CardBody, CardHeader, ErrorAlert, ImageDropzone, prepareImage, useUploadProgress } from '@3allmoda/ui';
import { useResubmitReceiptMutation } from '../ordersApi';
import { ErrorSupportActions } from '../../support/components/ContactSupport';

/** Shown when the payment was rejected: the reason + upload a new receipt. */
export function ResubmitReceipt({ order }) {
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [submitError, setSubmitError] = useState(null);
  const [resubmit, { isLoading }] = useResubmitReceiptMutation();
  const [preparing, setPreparing] = useState(false);
  const { uploadId, progress } = useUploadProgress();
  const busy = isLoading || preparing;

  const submit = async () => {
    setSubmitError(null);
    if (!file) {
      setFileError('ارفع صورة الوصل الجديدة');
      return;
    }

    const formData = new FormData();
    setPreparing(true);
    try {
      formData.append('receipt', await prepareImage(file));
    } catch (err) {
      setFileError(err.message);
      return;
    } finally {
      setPreparing(false);
    }

    try {
      await resubmit({ id: order.id, formData, uploadId }).unwrap();
      toast.success('تم رفع الوصل الجديد، هنراجعه في أقرب وقت');
      setFile(null);
    } catch (err) {
      setSubmitError(err);
    }
  };

  const percent = progress?.phase === 'uploading' ? ` ${progress.percent}%` : '';

  return (
    <Card className="border-rose-200">
      <CardHeader icon={CircleX} title="محتاجين وصل دفع جديد" description="راجع السبب، وارفع صورة وصل واضحة وهنراجعها تاني فوراً." />
      <CardBody className="space-y-4">
        <Alert tone="danger" title="سبب الرفض">
          {order.rejectionReason || 'لم نتمكن من تأكيد عملية الدفع.'}
        </Alert>
        <ImageDropzone
          value={file}
          onChange={(next) => {
            setFile(next);
            setFileError('');
          }}
          onError={setFileError}
          invalid={Boolean(fileError)}
          disabled={busy}
          uploading={busy}
          progress={progress}
          uploadLabel="جاري رفع الوصل"
          processingLabel="بنحفظ الوصل…"
          title="ارفع صورة الوصل الجديدة"
        />
        {fileError && <p className="text-[13px] font-medium text-rose-600">{fileError}</p>}
        {submitError && (
          <ErrorAlert
            error={submitError}
            title="الوصل مترفعش"
            onRetry={submit}
            renderSupport={(details) => <ErrorSupportActions details={details} orderId={order.id} />}
          />
        )}
        <Button onClick={submit} loading={busy} icon={Upload} size="lg" fullWidth>
          {busy ? `جاري رفع الوصل…${percent}` : 'إرسال الوصل الجديد'}
        </Button>
      </CardBody>
    </Card>
  );
}
