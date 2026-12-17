import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ExternalLink, MessageSquareText, Save, Sparkles } from 'lucide-react';
import {
  PERMISSIONS as P,
  SUPPORT_LIMITS,
  formatPhone,
  formatRelative,
  isValidEgyptianPhone,
  normalizeEgyptianPhone,
  settingsSchema,
  toLocalPhone,
  whatsappLink,
} from '@3allmoda/shared';
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  CharCount,
  ErrorAlert,
  Field,
  Input,
  InstagramIcon,
  PageHeader,
  PhoneInput,
  Skeleton,
  TextArea,
  WhatsAppIcon,
  applyServerErrors,
  cn,
  useDocumentTitle,
} from '@3allmoda/ui';
import { usePermissions } from '../auth/useAuth';
import { DataResetCard } from '../data-reset/DataResetCard';
import { useGetSettingsQuery, useUpdateSettingsMutation } from './settingsApi';

const FIELDS = ['supportWhatsapp', 'supportInstagram', 'autoReplyEnabled', 'autoReplyMessage'];

const toForm = (settings) => ({
  supportWhatsapp: toLocalPhone(settings.supportWhatsapp ?? ''),
  supportInstagram: settings.supportInstagram ?? '',
  autoReplyEnabled: settings.autoReplyEnabled,
  autoReplyMessage: settings.autoReplyMessage ?? '',
});

function Switch({ checked, onChange, label, id }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:ring-4 focus-visible:ring-blush-100 focus-visible:outline-none',
        checked ? 'bg-emerald-500' : 'bg-stone-300',
      )}
    >
      <span className={cn('absolute size-5 rounded-full bg-white shadow transition-[inset-inline-start]', checked ? 'start-6' : 'start-1')} />
    </button>
  );
}

/** How the automatic reply looks to the customer, live while typing. */
function AutoReplyPreview({ message, enabled, hasWhatsapp }) {
  return (
    <div className="rounded-3xl bg-cream-50 p-4 ring-1 ring-line">
      <p className="mb-3 text-xs font-bold text-ink-muted">كده العميل هيشوفها:</p>
      <div className="space-y-3">
        <div className="flex justify-end">
          <div className="max-w-[80%] rounded-3xl rounded-se-md bg-blush-600 px-3.5 py-2.5 text-sm text-white">السلام عليكم، عايز أسأل عن طلبي</div>
        </div>
        {enabled ? (
          <div className="mx-auto max-w-md rounded-3xl border border-gold-200/80 bg-gold-50/80 px-4 py-3 text-center text-sm leading-relaxed text-ink-soft">
            <p className="mb-1.5 flex items-center justify-center gap-1.5 text-xs font-bold text-gold-800">
              <Sparkles className="size-3.5" /> رد تلقائي
            </p>
            <p className="whitespace-pre-line wrap-anywhere">{message || '—'}</p>
            {hasWhatsapp && (
              <span className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 text-sm font-semibold text-white">
                <WhatsAppIcon className="size-4" /> كلّمنا على واتساب
              </span>
            )}
          </div>
        ) : (
          <p className="text-center text-xs text-ink-muted">الرد التلقائي مقفول — العميل هيستنى رد الفريق.</p>
        )}
      </div>
    </div>
  );
}

function SettingsForm({ settings }) {
  const [updateSettings] = useUpdateSettingsMutation();
  const [submitError, setSubmitError] = useState(null);
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, dirtyFields, isDirty, isSubmitting },
  } = useForm({ resolver: zodResolver(settingsSchema), defaultValues: toForm(settings) });
  const [phone, autoReplyEnabled, autoReplyMessage] = useWatch({ control, name: ['supportWhatsapp', 'autoReplyEnabled', 'autoReplyMessage'] });
  const phoneOk = isValidEgyptianPhone(phone);

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    const changes = Object.fromEntries(FIELDS.filter((key) => dirtyFields[key]).map((key) => [key, values[key]]));
    if (!Object.keys(changes).length) return;
    try {
      const saved = await updateSettings(changes).unwrap();
      reset(toForm(saved));
      toast.success('اتحفظت الإعدادات — العملاء هيشوفوها على طول');
    } catch (err) {
      if (!applyServerErrors(err, setError, FIELDS)) setSubmitError(err);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader icon={WhatsAppIcon} title="التواصل مع العملاء" description="الرقم ده بيظهر للعملاء في زرار واتساب في كل صفحات المساعدة والدعم." />
          <CardBody className="space-y-5">
            <Field
              label="رقم واتساب خدمة العملاء"
              htmlFor="supportWhatsapp"
              error={errors.supportWhatsapp?.message}
              hint={
                !phone && settings.defaults.supportWhatsapp
                  ? `لو سبته فاضي هيتستخدم الرقم ${formatPhone(settings.defaults.supportWhatsapp)} من إعدادات السيرفر.`
                  : 'رقم مصري عليه واتساب — بصفر أو من غير.'
              }
            >
              <PhoneInput id="supportWhatsapp" invalid={Boolean(errors.supportWhatsapp)} {...register('supportWhatsapp')} />
            </Field>
            {phoneOk && (
              <a
                href={whatsappLink(normalizeEgyptianPhone(phone), 'تجربة من لوحة التحكم ✅')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:underline"
              >
                <ExternalLink className="size-4" /> جرّب الرقم على واتساب
              </a>
            )}

            <Field label="لينك إنستجرام" htmlFor="supportInstagram" optional error={errors.supportInstagram?.message}>
              <Input
                id="supportInstagram"
                dir="ltr"
                icon={InstagramIcon}
                placeholder="https://www.instagram.com/…"
                invalid={Boolean(errors.supportInstagram)}
                {...register('supportInstagram')}
              />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon={MessageSquareText}
            title="الرد التلقائي على أول رسالة"
            description="بيتبعت مرة واحدة بس — أول ما العميل يبدأ محادثة جديدة، مش مع كل رسالة."
          />
          <CardBody className="space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-cream-50 px-4 py-3 ring-1 ring-line">
              <label htmlFor="autoReplyEnabled" className="text-sm font-semibold">
                {autoReplyEnabled ? 'الرد التلقائي شغال' : 'الرد التلقائي مقفول'}
              </label>
              <Controller
                control={control}
                name="autoReplyEnabled"
                render={({ field }) => <Switch id="autoReplyEnabled" checked={field.value} onChange={field.onChange} label="تشغيل الرد التلقائي" />}
              />
            </div>

            <Field
              label="نص الرسالة"
              htmlFor="autoReplyMessage"
              error={errors.autoReplyMessage?.message}
              action={<CharCount value={autoReplyMessage} max={SUPPORT_LIMITS.maxAutoReplyLength} />}
              hint="لو سبتها فاضية هتتبعت الرسالة الافتراضية."
            >
              <TextArea
                id="autoReplyMessage"
                rows={4}
                className={cn(!autoReplyEnabled && 'opacity-60')}
                invalid={Boolean(errors.autoReplyMessage)}
                {...register('autoReplyMessage')}
              />
            </Field>

            <AutoReplyPreview message={autoReplyMessage || settings.defaults.autoReplyMessage} enabled={autoReplyEnabled} hasWhatsapp={phoneOk || Boolean(settings.defaults.supportWhatsapp)} />
          </CardBody>
        </Card>
      </div>

      {submitError && <ErrorAlert error={submitError} title="الإعدادات متحفظتش" onRetry={onSubmit} />}

      <div className="flex flex-col-reverse items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-ink-muted">
          {settings.updatedAt ? `آخر تعديل ${formatRelative(settings.updatedAt)}${settings.updatedBy ? ` — بواسطة ${settings.updatedBy}` : ''}` : 'لسه متعدلتش من لوحة التحكم.'}
        </p>
        <Button type="submit" size="lg" icon={Save} loading={isSubmitting} disabled={!isDirty}>
          حفظ التعديلات
        </Button>
      </div>
    </form>
  );
}

/** Owner: support contacts + the automatic reply — changes apply right away, no server restart. */
export default function SettingsPage() {
  useDocumentTitle('إعدادات الموقع');
  const { can } = usePermissions();
  const { data: settings, isLoading, isError, error, refetch } = useGetSettingsQuery();

  return (
    <>
      <PageHeader title="إعدادات الموقع" description="رقم واتساب خدمة العملاء والرد التلقائي — أي تعديل بيظهر للعملاء على طول." />
      {isLoading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Skeleton className="h-80 rounded-3xl" />
          <Skeleton className="h-96 rounded-3xl" />
        </div>
      ) : isError ? (
        <ErrorAlert error={error} onRetry={refetch} />
      ) : (
        <SettingsForm key={settings.updatedAt ?? 'initial'} settings={settings} />
      )}
      {can(P.DATA_RESET) && <DataResetCard />}
    </>
  );
}
