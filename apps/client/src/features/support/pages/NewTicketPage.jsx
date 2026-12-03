import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { SUPPORT_TOPICS, SUPPORT_TOPIC_LIST } from '@3allmoda/shared';
import {
  Card,
  CardBody,
  ErrorAlert,
  Field,
  MessageComposer,
  PageHeader,
  cn,
  inputClass,
  toMessageBody,
  useDocumentTitle,
  useUploadProgress,
} from '@3allmoda/ui';
import { useCreateTicketMutation } from '../supportApi';
import { useGetMyOrdersQuery } from '../../orders/ordersApi';
import { WhatsAppSupportButton } from '../components/ContactSupport';

export default function NewTicketPage() {
  useDocumentTitle('رسالة جديدة للدعم');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [createTicket] = useCreateTicketMutation();
  const [submitError, setSubmitError] = useState(null);
  const { data: orders } = useGetMyOrdersQuery({ limit: 50 }); // the latest 50 — enough to pick the order the message is about
  const { uploadId, progress } = useUploadProgress();

  const reference = params.get('ref');
  const topicParam = params.get('topic');
  const { register, control, getValues } = useForm({
    defaultValues: {
      topic: SUPPORT_TOPIC_LIST.includes(topicParam) ? topicParam : 'order',
      orderId: params.get('order') ?? '',
    },
  });
  const [topic, orderId] = useWatch({ control, name: ['topic', 'orderId'] });
  const orderCode = orders?.items.find((order) => order.id === orderId)?.code;

  // the message box sends; topic + order come from the form above it
  const send = async (payload) => {
    setSubmitError(null);
    const { topic: chosenTopic, orderId: chosenOrder } = getValues();
    try {
      const ticket = await createTicket({ body: toMessageBody(payload, { topic: chosenTopic, orderId: chosenOrder }), uploadId }).unwrap();
      toast.success('وصلت رسالتك — هنرد عليك في أسرع وقت');
      navigate(`/support/${ticket.id}`, { replace: true });
    } catch (err) {
      setSubmitError(err);
      throw err;
    }
  };

  const whatsappText = [`أهلاً، عندي ${SUPPORT_TOPICS[topic]?.label ?? 'سؤال'}`, orderCode && `بخصوص طلب رقم ${orderCode}`, reference && `(رقم المرجع: ${reference})`]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <PageHeader backTo="/support" backLabel="الدعم" title="رسالة جديدة" description="اكتبلنا، أو ابعت صورة أو فويس — والرد هيوصلك هنا." />

      <Card>
        <CardBody className="space-y-5">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">الموضوع</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SUPPORT_TOPIC_LIST.map((key) => (
                <label
                  key={key}
                  className={cn(
                    'flex cursor-pointer flex-col rounded-2xl border p-3.5 transition',
                    topic === key ? 'border-blush-400 bg-blush-50/60 ring-2 ring-blush-100' : 'border-line bg-white hover:border-blush-200',
                  )}
                >
                  <input type="radio" value={key} className="sr-only" {...register('topic')} />
                  <span className="text-sm font-bold">{SUPPORT_TOPICS[key].label}</span>
                  <span className="mt-0.5 text-xs text-ink-muted">{SUPPORT_TOPICS[key].hint}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <Field label="الطلب" htmlFor="orderId" optional hint="لو الرسالة عن طلب معيّن اختاره هنا عشان نوصله أسرع.">
            {/* controlled: keeps the pre-selected order even though the list loads afterwards */}
            <Controller
              control={control}
              name="orderId"
              render={({ field }) => (
                <select id="orderId" className={cn(inputClass(false), 'pe-3')} {...field}>
                  <option value="">— مش عن طلب معيّن —</option>
                  {orders?.items.map((order) => (
                    <option key={order.id} value={order.id}>
                      {order.code}
                    </option>
                  ))}
                </select>
              )}
            />
          </Field>

          <div>
            <p className="mb-2 text-sm font-semibold">رسالتك</p>
            <MessageComposer
              onSend={send}
              progress={progress}
              initialText={reference ? `واجهتني مشكلة في الموقع (رقم المرجع: ${reference}).\n` : ''}
              placeholder="اكتب هنا… أو دوس على المايك وسجّل فويس 🎤"
            />
          </div>

          {submitError && (
            <ErrorAlert
              error={submitError}
              title="الرسالة متبعتتش"
              renderSupport={() => <WhatsAppSupportButton size="sm" message={whatsappText} />}
            />
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4 text-sm text-ink-muted">
            <span>بتفضّل واتساب؟</span>
            <WhatsAppSupportButton variant="secondary" size="sm" message={whatsappText}>
              ابعتها على واتساب
            </WhatsAppSupportButton>
          </div>
        </CardBody>
      </Card>
    </>
  );
}
