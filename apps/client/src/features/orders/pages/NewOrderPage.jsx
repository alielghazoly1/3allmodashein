import { useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { Lightbulb, LockKeyhole, Send, TriangleAlert } from 'lucide-react';
import { ORDER_LIMITS, productLinkSchema } from '@3allmoda/shared';
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  CharCount,
  ErrorAlert,
  Field,
  ImageDropzone,
  PageHeader,
  TextArea,
  UploadProgressBar,
  applyServerErrors,
  prepareImage,
  useDocumentTitle,
  useUploadProgress,
} from '@3allmoda/ui';
import { useCreateOrderMutation } from '../ordersApi';
import { LinksField } from '../components/LinksField';
import { useAppConfig } from '../../config/configApi';
import { ErrorSupportActions, WhatsAppSupportButton } from '../../support/components/ContactSupport';

const newOrderSchema = z.object({
  receipt: z.custom((value) => value instanceof File, 'ارفع صورة وصل الدفع'),
  links: z
    .array(z.object({ value: productLinkSchema }))
    .min(1, 'حط لينك واحد على الأقل')
    .max(ORDER_LIMITS.maxLinks, `أقصى عدد ${ORDER_LIMITS.maxLinks} لينك`),
  note: z.string().max(ORDER_LIMITS.maxNoteLength, `الملاحظات أقصى حد ${ORDER_LIMITS.maxNoteLength} حرف`),
});

/** API field names → form field names (links.2 → links.2.value). */
const toFormField = (field) => field.replace(/^links\.(\d+)$/, 'links.$1.value');

export default function NewOrderPage() {
  useDocumentTitle('تأكيد طلب جديد');
  const navigate = useNavigate();
  const { uploads, support } = useAppConfig();
  const [createOrder] = useCreateOrderMutation();
  const [submitError, setSubmitError] = useState(null);
  const errorRef = useRef(null);
  const { uploadId, progress } = useUploadProgress();

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(newOrderSchema),
    defaultValues: { receipt: null, links: [{ value: '' }], note: '' },
  });
  const note = useWatch({ control, name: 'note' });

  // bring the explanation into view when sending fails
  useEffect(() => {
    if (submitError) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [submitError]);

  const onSubmit = handleSubmit(async ({ receipt, links, note: text }) => {
    setSubmitError(null);

    let image;
    try {
      image = await prepareImage(receipt);
    } catch (err) {
      setError('receipt', { type: 'file', message: err.message });
      return;
    }

    const formData = new FormData();
    formData.append('receipt', image);
    formData.append('links', JSON.stringify(links.map((link) => link.value)));
    if (text.trim()) formData.append('note', text.trim());

    try {
      const order = await createOrder({ formData, uploadId }).unwrap();
      toast.success('تم إرسال طلبك! جاري التحقق من عملية الدفع');
      navigate(`/orders/${order.id}`, { replace: true });
    } catch (err) {
      if (!applyServerErrors(err, setError, undefined, toFormField)) setSubmitError(err);
    }
  });

  return (
    <>
      <PageHeader
        backTo="/orders"
        backLabel="طلباتي"
        title="تأكيد طلب جديد"
        description="ارفع صورة وصل الدفع وحط لينكات منتجاتك من SHEIN، وإحنا هنراجع ونأكد طلبك."
      />

      {!uploads.available && (
        <Alert
          tone="warning"
          icon={TriangleAlert}
          title="رفع الصور واقف مؤقتاً عندنا"
          className="mb-5"
          action={<WhatsAppSupportButton size="sm" message="أهلاً، عايز أبعت وصل الدفع ولينكات طلبي" />}
        >
          الفريق اتبلغ وبيصلح المشكلة. جرب كمان شوية، أو ابعت الوصل واللينكات لخدمة العملاء{support.whatsapp ? ' على واتساب' : ''}.
        </Alert>
      )}

      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <Card>
          <CardHeader step={1} title="صورة وصل الدفع" description="صورة واضحة لعملية التحويل (إنستاباي، فودافون كاش، …)." />
          <CardBody>
            <Controller
              control={control}
              name="receipt"
              render={({ field, fieldState }) => (
                <Field error={fieldState.error?.message}>
                  <ImageDropzone
                    value={field.value}
                    onChange={(file) => {
                      field.onChange(file);
                      if (file) clearErrors('receipt');
                    }}
                    onError={(message) => setError('receipt', { type: 'file', message })}
                    invalid={Boolean(fieldState.error)}
                    disabled={isSubmitting}
                    uploading={isSubmitting}
                    progress={progress}
                    uploadLabel="جاري رفع الوصل"
                    processingLabel="بنحفظ الوصل…"
                    title="اسحب صورة الوصل هنا أو اضغط للاختيار"
                  />
                </Field>
              )}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader step={2} title="لينكات المنتجات" description="حط لينك الباج (Bag) من SHEIN، أو لينك كل منتج لوحده." />
          <CardBody className="space-y-4">
            <LinksField control={control} register={register} setValue={setValue} errors={errors.links} />
            <div className="flex gap-3 rounded-2xl bg-gold-50 px-4 py-3 text-sm leading-relaxed text-gold-900 ring-1 ring-gold-200/60">
              <Lightbulb className="mt-0.5 size-[18px] shrink-0 text-gold-600" />
              <p>
                من تطبيق SHEIN اضغط <b>مشاركة</b> وانسخ اللينك، وبعدين الصقه هنا. لو نسخت رسالة فيها كذا لينك، هنفصلهم لك تلقائياً.
              </p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader step={3} title="ملاحظات" description="اختياري — المقاسات، الألوان، أو أي تفاصيل تحب نعرفها." />
          <CardBody>
            <Field error={errors.note?.message} action={<CharCount value={note} max={ORDER_LIMITS.maxNoteLength} />}>
              <TextArea
                rows={4}
                maxLength={ORDER_LIMITS.maxNoteLength + 50}
                placeholder="مثال: الفستان مقاس M والجزمة مقاس 38"
                invalid={Boolean(errors.note)}
                aria-label="ملاحظات"
                {...register('note')}
              />
            </Field>
          </CardBody>
        </Card>

        {submitError && (
          <div ref={errorRef}>
            <ErrorAlert
              error={submitError}
              title="الطلب متبعتش"
              onRetry={onSubmit}
              renderSupport={(details) => <ErrorSupportActions details={details} />}
            />
          </div>
        )}

        <div className="sticky bottom-20 z-20 sm:static">
          <div className="rounded-3xl border border-line/80 bg-white/90 p-3 shadow-lift backdrop-blur sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
            <Button type="submit" size="lg" fullWidth loading={isSubmitting} icon={Send}>
              {!isSubmitting
                ? 'إرسال الطلب للتأكيد'
                : progress?.phase === 'uploading'
                  ? `جاري رفع الوصل… ${progress.percent}%`
                  : progress?.phase === 'processing'
                    ? 'بنحفظ الوصل ونسجل طلبك…'
                    : 'بنجهز الوصل…'}
            </Button>
            {isSubmitting && progress && <UploadProgressBar progress={progress} label="جاري رفع الوصل" processingLabel="بنسجل طلبك…" className="mt-3" />}
          </div>
          <p className="mt-3 hidden items-center justify-center gap-1.5 text-xs text-ink-muted sm:flex">
            <LockKeyhole className="size-3.5" /> الصور واللينكات بتتراجع من فريقنا بس، ومحدش غيرك يقدر يشوف طلبك.
          </p>
        </div>
      </form>
    </>
  );
}
