import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { CloudUpload, LockKeyhole, Send, TriangleAlert } from 'lucide-react';
import { Alert, Button, Card, CardBody, CardHeader, ErrorAlert, ImageViewer, PageHeader, useDocumentTitle } from '@3allmoda/ui';
import { useAuth } from '../../auth/useAuth';
import { useAppConfig } from '../../config/configApi';
import { ErrorSupportActions, WhatsAppSupportButton } from '../../support/components/ContactSupport';
import { selectUploadSummary } from '../draft/orderDraftSlice';
import { openDraft, retryFailed, sendOrder } from '../draft/orderDraftThunks';
import { ReceiptPicker } from '../components/ReceiptPicker';
import { OrderRequestComposer } from '../components/OrderRequestComposer';
import { AddressFields } from '../components/AddressFields';

const reveal = (element) => element?.scrollIntoView({ behavior: 'smooth', block: 'center' });

/** The send button, always within reach on phones — it also says what the files are doing in the background. */
function SubmitBar() {
  const sending = useSelector((state) => state.orderDraft.sending);
  const { total, uploaded, uploading } = useSelector(selectUploadSummary, shallowEqual);
  const label =
    sending === 'waiting' ? `بنخلّص رفع الملفات… (${uploaded} من ${total})` : sending === 'sending' ? 'بنسجل طلبك…' : 'إرسال الطلب للتأكيد';

  return (
    <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 sm:static">
      <div className="rounded-3xl border border-line/80 bg-white/90 p-3 shadow-lift backdrop-blur sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
        {uploading > 0 && sending === 'idle' && (
          <p className="mb-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-ink-soft" role="status">
            <CloudUpload className="size-4 animate-pulse text-blush-600" aria-hidden />
            بنرفع ملفاتك في الخلفية ({uploaded} من {total}) — كمّل عادي
          </p>
        )}
        <Button type="submit" size="lg" fullWidth loading={sending !== 'idle'} icon={Send}>
          {label}
        </Button>
      </div>
      <p className="mt-3 hidden items-center justify-center gap-1.5 text-xs text-ink-muted sm:flex">
        <LockKeyhole className="size-3.5" /> الوصل والصور والفويس بيشوفهم فريقنا بس، ومحدش غيرك يقدر يشوف طلبك.
      </p>
    </div>
  );
}

export default function NewOrderPage() {
  useDocumentTitle('تأكيد طلب جديد');
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { uploads, support } = useAppConfig();
  const owner = useSelector((state) => state.orderDraft.owner);
  const sending = useSelector((state) => state.orderDraft.sending);
  const sendError = useSelector((state) => state.orderDraft.sendError);
  const busy = useSelector((state) => {
    const draft = state.orderDraft;
    return draft.sending !== 'idle' || [draft.receipt, ...draft.images, draft.voice].some((item) => item?.status === 'uploading');
  });
  const [viewer, setViewer] = useState(null); // { images, index }
  const receiptRef = useRef(null);
  const requestRef = useRef(null);
  const textareaRef = useRef(null);
  const addressRef = useRef(null);
  const governorateRef = useRef(null);
  const errorRef = useRef(null);
  const savedAddress = user?.address ?? null;

  // this account's draft (the one in memory, or the one saved on this device) — before the first paint, so nothing jumps.
  // A new draft starts with the address of their last order.
  useLayoutEffect(() => {
    if (user?.id) dispatch(openDraft(user.id, savedAddress));
  }, [dispatch, user?.id, savedAddress]);

  // back online: the files that failed because of the network go again by themselves
  useEffect(() => {
    const onOnline = () => dispatch(retryFailed());
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [dispatch]);

  // closing the tab while a file is on its way would lose it
  useEffect(() => {
    if (!busy) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  // bring the explanation into view when sending fails
  useEffect(() => {
    if (sendError) reveal(errorRef.current);
  }, [sendError]);

  const submit = async (event) => {
    event?.preventDefault();
    const result = await dispatch(sendOrder());
    if (result.order) {
      toast.success('تم إرسال طلبك! جاري التحقق من عملية الدفع');
      navigate(`/orders/${result.order.id}`, { replace: true });
      return;
    }
    // show what stops it, where it applies (in the order of the page)
    const problems = result.problems;
    if (problems?.receipt) reveal(receiptRef.current);
    else if (problems?.details || problems?.files) {
      reveal(requestRef.current);
      if (problems.details) textareaRef.current?.focus({ preventScroll: true });
    } else if (problems?.address) {
      reveal(addressRef.current);
      const first = ['governorate', 'area', 'details'].find((field) => problems.address[field]);
      (first === 'governorate' ? governorateRef.current : document.getElementById(`address-${first}`))?.focus({ preventScroll: true });
    }
  };

  if (!user || owner !== user.id) return null; // for the one moment before this account's draft is open

  const sendingNow = sending === 'sending';

  return (
    <>
      <PageHeader
        backTo="/orders"
        backLabel="طلباتي"
        title="تأكيد طلب جديد"
        description="ارفع وصل الدفع، وابعتلنا لينك الباج أو المنتجات واكتب تحته اللي عايزه، وعنوان الشحن — وإحنا هنراجع ونأكد طلبك."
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

      <form onSubmit={submit} noValidate className="space-y-5">
        <Card ref={receiptRef}>
          <CardHeader step={1} title="صورة وصل الدفع" description="صورة واضحة لعملية التحويل (إنستاباي، فودافون كاش، …)." />
          <CardBody>
            <ReceiptPicker disabled={sendingNow} onView={(image) => setViewer({ images: [image], index: 0 })} />
          </CardBody>
        </Card>

        <Card ref={requestRef}>
          <CardHeader
            step={2}
            title="أضف لينك الباج أو لينكات المنتجات"
            description="ولو الباج فيها أكتر من منتج، اوصف لنا تحت اللينك اللي إنت عايزه — وتقدر تبعت صور أو فويس كمان."
          />
          <CardBody>
            <OrderRequestComposer disabled={sendingNow} textareaRef={textareaRef} onViewImages={(images, index) => setViewer({ images, index })} />
          </CardBody>
        </Card>

        <Card ref={addressRef}>
          <CardHeader step={3} title="عنوان الشحن" description="هنشحن طلبك على العنوان ده — المحافظة والمركز والعنوان بالتفصيل." />
          <CardBody>
            <AddressFields disabled={sendingNow} firstFieldRef={governorateRef} />
          </CardBody>
        </Card>

        {sendError && (
          <div ref={errorRef}>
            <ErrorAlert
              error={sendError}
              title="الطلب متبعتش"
              onRetry={submit}
              renderSupport={(details) => <ErrorSupportActions details={details} />}
            />
          </div>
        )}

        <SubmitBar />
      </form>

      <ImageViewer
        images={viewer?.images ?? []}
        index={viewer?.index ?? null}
        onIndexChange={(index) => setViewer((current) => ({ ...current, index }))}
        onClose={() => setViewer(null)}
      />
    </>
  );
}
