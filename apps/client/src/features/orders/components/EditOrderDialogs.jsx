import { useState } from 'react';
import { toast } from 'sonner';
import { Check, MapPin, PencilLine, TriangleAlert } from 'lucide-react';
import { LINKS, ORDER_LIMITS, addressSchema, findGovernorate, findOrderLinks, formatCount, orderRequestProblem } from '@3allmoda/shared';
import { Button, CharCount, Field, Modal, TextArea, notifyError } from '@3allmoda/ui';
import { useEditOrderAddressMutation, useEditOrderRequestMutation } from '../ordersApi';
import { AddressInputs } from './AddressFields';

/* Both dialogs are mounted when they open (`{open && <… />}`): they start from the order as it is at that moment. */

const fieldErrors = (issues) => Object.fromEntries(issues.map((issue) => [issue.path.at(-1), issue.message]).reverse());

/** Where to ship it — until the order reaches the warehouse. */
export function EditAddressDialog({ order, onClose }) {
  const [address, setAddress] = useState(() => ({ governorate: '', area: '', details: '', ...order.address }));
  const [errors, setErrors] = useState({});
  const [editAddress, { isLoading }] = useEditOrderAddressMutation();

  const onFieldChange = (field, value) => {
    setAddress((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const save = async (event) => {
    event.preventDefault();
    const typed = { ...address, governorate: findGovernorate(address.governorate) ?? address.governorate };
    const parsed = addressSchema.safeParse(typed);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    try {
      await editAddress({ id: order.id, address: parsed.data }).unwrap();
      toast.success('اتغيّر عنوان الشحن — هنشحن طلبك على العنوان الجديد');
      onClose();
    } catch (err) {
      const details = Array.isArray(err?.data?.errors) ? err.data.errors : [];
      if (err?.status === 422 && details.length) setErrors(Object.fromEntries(details.map(({ field, message }) => [field.split('.').at(-1), message])));
      else notifyError(err);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      icon={MapPin}
      title={order.address ? 'تعديل عنوان الشحن' : 'عنوان الشحن'}
      description="تقدر تغيّر العنوان لحد ما طلبك يوصل مخازننا."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="edit-address-form" icon={Check} loading={isLoading}>
            حفظ العنوان
          </Button>
        </>
      }
    >
      <form id="edit-address-form" onSubmit={save} noValidate>
        <AddressInputs address={address} errors={errors} onFieldChange={onFieldChange} disabled={isLoading} idPrefix="edit-address" />
      </form>
    </Modal>
  );
}

/** What they asked for (the links and what they want under them) — until the payment is confirmed. */
export function EditRequestDialog({ order, onClose }) {
  const initial = order.request?.text ?? [...order.links, order.note].filter(Boolean).join('\n');
  const [details, setDetails] = useState(initial);
  const [rev] = useState(order.requestRev); // saved only over what was on the screen when this opened
  const [error, setError] = useState(null);
  const [editRequest, { isLoading }] = useEditOrderRequestMutation();
  const images = order.request?.images.length ?? 0;
  const voice = Boolean(order.request?.voice);
  const { shein, other } = findOrderLinks(details);

  const save = async (event) => {
    event.preventDefault();
    const problem = orderRequestProblem({ details, images, voice });
    if (problem) {
      setError(problem);
      return;
    }
    try {
      await editRequest({ id: order.id, details, rev }).unwrap();
      toast.success('اتعدّل طلبك — فريقنا هيشوف التعديل');
      onClose();
    } catch (err) {
      const message = err?.data?.errors?.find((item) => item.field === 'details')?.message;
      if (err?.status === 422 && message) setError(message);
      else notifyError(err);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={PencilLine}
      title="تعديل طلبك"
      description="عدّل لينك الباج أو المنتجات واللي عايزه تحته — تقدر تعدّل لحد ما نأكد الدفع. صورك والفويس زي ما هم."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="edit-request-form" icon={Check} loading={isLoading}>
            حفظ التعديل
          </Button>
        </>
      }
    >
      <form id="edit-request-form" onSubmit={save} noValidate className="space-y-2">
        <Field label="لينك الباج أو المنتجات واللي عايزه" htmlFor="edit-details" error={error} action={<CharCount value={details} max={ORDER_LIMITS.maxDetailsLength} />}>
          <TextArea
            id="edit-details"
            rows={7}
            value={details}
            maxLength={ORDER_LIMITS.maxDetailsLength}
            onChange={(event) => {
              setDetails(event.target.value);
              setError(null);
            }}
            disabled={isLoading}
            invalid={Boolean(error)}
            className="min-h-40"
          />
        </Field>
        {shein.length > 0 && (
          <p className="text-xs font-semibold text-emerald-700">✓ لقينا {formatCount(shein.length, LINKS)} من SHEIN</p>
        )}
        {other.length > 0 && (
          <p className="flex items-start gap-1.5 text-xs font-semibold text-amber-800">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> في لينك مش من SHEIN — مش هنطلب منه
          </p>
        )}
      </form>
    </Modal>
  );
}
