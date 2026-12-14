import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Coins, Gauge, Pencil, Save } from 'lucide-react';
import { formatDate, formatNumber, sarRateSchema } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader, ErrorAlert, Field, applyServerErrors, cn } from '@3allmoda/ui';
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

/** The plan's SHEIN calls this month (each new link read costs one; the same link again is free for a while). */
function QuotaMeter({ quota }) {
  const used = Math.max(0, quota.limit - quota.remaining);
  const percent = quota.limit ? Math.min(100, Math.round((used / quota.limit) * 100)) : 100;
  const low = quota.remaining <= Math.max(5, quota.limit * 0.1);

  return (
    <div className="space-y-2 rounded-2xl bg-cream-50 p-3.5 ring-1 ring-line">
      <p className="flex items-center justify-between gap-2 text-xs font-bold text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <Gauge className="size-4" aria-hidden /> طلبات شي إن الشهر ده
        </span>
        <span className={cn('tabular-nums', low ? 'text-rose-700' : 'text-ink')}>
          باقي {formatNumber(quota.remaining)} من {formatNumber(quota.limit)}
        </span>
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-cream-200" role="progressbar" aria-valuemin={0} aria-valuemax={quota.limit} aria-valuenow={used}>
        <div className={cn('h-full rounded-full transition-[width]', low ? 'bg-rose-500' : 'bg-emerald-500')} style={{ width: `${percent}%` }} />
      </div>
      {quota.resetsAt && <p className="text-[11px] text-ink-muted">بيتجدد {formatDate(quota.resetsAt)} — نفس المنتج تاني ببلاش لمدة 12 ساعة.</p>}
    </div>
  );
}

/**
 * The riyal rate everything is priced with (the owner changes it here) and the SHEIN calls left this month.
 *   <RateCard rate={status.rate} quota={status.quota} canEdit={can(SETTINGS_MANAGE)} />
 */
export function RateCard({ rate, quota, canEdit }) {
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
        {quota && <QuotaMeter quota={quota} />}
      </CardBody>
    </Card>
  );
}
