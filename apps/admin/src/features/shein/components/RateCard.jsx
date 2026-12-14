import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Coins, Pencil, Save } from 'lucide-react';
import { formatNumber, sarRateSchema } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader, ErrorAlert, Field, applyServerErrors } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { useSetSarRateMutation } from '../sheinApi';

const rateText = (rate) => formatNumber(rate);

/** Owner: one riyal in pounds — every price on the page follows it right away. */
function RateForm({ rate, onDone }) {
  const [setSarRate] = useSetSarRateMutation();
  const [submitError, setSubmitError] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(sarRateSchema), defaultValues: { sarRate: rate == null ? '' : String(rate) } });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const saved = await setSarRate(values).unwrap();
      toast.success(`اتحفظ: الريال بـ ${rateText(saved.rate)} جنيه — كل الأسعار اتحسبت بيه`);
      onDone();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['sarRate'])) setSubmitError(err);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <Field label="الريال السعودي الواحد بكام جنيه؟" htmlFor="sarRate" error={errors.sarRate?.message} hint="مثال: 13.25 — ده اللي بنضرب فيه سعر شي إن.">
        <MoneyInput id="sarRate" autoFocus invalid={Boolean(errors.sarRate)} {...register('sarRate')} />
      </Field>
      {submitError && <ErrorAlert error={submitError} title="السعر متحفظش" />}
      <div className="flex gap-2">
        <Button type="submit" size="sm" icon={Save} loading={isSubmitting}>
          حفظ
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone} disabled={isSubmitting}>
          إلغاء
        </Button>
      </div>
    </form>
  );
}

/**
 * The riyal rate everything is priced with (the owner changes it here) and the SHEIN calls left this month.
 *   <RateCard rate={status.rate} canEdit={can(SETTINGS_MANAGE)} />
 */
export function RateCard({ rate, canEdit }) {
  const [editing, setEditing] = useState(false);

  return (
    <Card>
      <CardHeader
        icon={Coins}
        title="سعر الريال"
        description="أسعار شي إن بالريال بتتضرب فيه وتظهر بالمصري."
        action={
          canEdit &&
          !editing && (
            <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>
              تعديل
            </Button>
          )
        }
      />
      <CardBody className="space-y-4">
        {editing ? (
          <RateForm rate={rate} onDone={() => setEditing(false)} />
        ) : rate != null ? (
          <p className="flex flex-wrap items-baseline gap-x-2 text-ink">
            <span className="text-sm font-semibold text-ink-soft">1 ريال =</span>
            <span className="text-3xl font-extrabold tabular-nums">{rateText(rate)}</span>
            <span className="text-sm font-semibold text-ink-soft">جنيه</span>
          </p>
        ) : (
          <p className="rounded-2xl bg-amber-50 px-3.5 py-3 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200">
            لسه محددناش سعر الريال — الأسعار هتظهر بالريال بس{canEdit ? '. دوس "تعديل" وحدده.' : '. المالك يحدده من هنا.'}
          </p>
        )}
      </CardBody>
    </Card>
  );
}
