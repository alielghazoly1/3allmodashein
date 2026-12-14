import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ExternalLink, KeyRound, Pencil, Save, Trash2 } from 'lucide-react';
import { formatRelative, sheinApiKeySchema } from '@3allmoda/shared';
import { Alert, Button, Card, CardBody, CardHeader, ErrorAlert, Field, PasswordInput, applyServerErrors } from '@3allmoda/ui';
import { useRemoveSheinKeyMutation, useSetSheinKeyMutation } from '../sheinApi';

const OMKAR_KEYS = 'https://www.omkar.cloud/api-key';

/** Paste the key: saved encrypted on the server, never shown again (only its last 4 characters). */
function KeyForm({ onDone }) {
  const [setKey] = useSetSheinKeyMutation();
  const [submitError, setSubmitError] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(sheinApiKeySchema), defaultValues: { apiKey: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const status = await setKey(values).unwrap();
      toast.success(`اتحفظ المفتاح ${status.key?.hint ?? ''} — جرّب لينك دلوقتي`);
      onDone();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['apiKey'])) setSubmitError(err);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <Field label="API Key من omkar.cloud" htmlFor="sheinApiKey" error={errors.apiKey?.message} hint="بيتحفظ متشفر، ومحدش يقدر يشوفه تاني — ولا حتى من هنا.">
        <PasswordInput id="sheinApiKey" dir="ltr" autoFocus autoComplete="off" spellCheck={false} placeholder="ok_…" invalid={Boolean(errors.apiKey)} {...register('apiKey')} />
      </Field>
      {submitError && <ErrorAlert error={submitError} title="المفتاح متحفظش" />}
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
 * Owner: the SHEIN provider's key — pasted here while it is tried, instead of the server's settings. Where the key in
 * use comes from and its last characters; change it or remove it.
 *   <ApiKeyCard keyInfo={status.key} />
 */
export function ApiKeyCard({ keyInfo }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removeKey, removing] = useRemoveSheinKeyMutation();
  const source = keyInfo?.source ?? null;

  const remove = async () => {
    if (!confirming) return setConfirming(true);
    try {
      const status = await removeKey().unwrap();
      toast.success(status.connected ? 'اتمسح — رجعنا لمفتاح السيرفر' : 'اتمسح المفتاح — الخدمة وقفت لحد ما تحط مفتاح');
    } catch {
      toast.error('مقدرناش نمسحه — جرب تاني');
    }
    setConfirming(false);
  };

  return (
    <Card>
      <CardHeader
        icon={KeyRound}
        title="مفتاح خدمة شي إن"
        description="اللي بنقرا بيه المنتجات من شي إن (omkar.cloud)."
        action={
          !editing && (
            <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>
              {source ? 'تغيير' : 'حط المفتاح'}
            </Button>
          )
        }
      />
      <CardBody className="space-y-3">
        {keyInfo?.unreadable && (
          <Alert tone="warning" title="المفتاح المحفوظ مبقاش ينفع">
            إعدادات الأمان في السيرفر اتغيرت — حط المفتاح تاني.
          </Alert>
        )}

        {editing ? (
          <KeyForm onDone={() => setEditing(false)} />
        ) : source ? (
          <div className="space-y-2.5">
            <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold text-ink-soft">{source === 'dashboard' ? 'متحط من هنا' : 'من إعدادات السيرفر'}</span>
              <bdi dir="ltr" className="font-mono font-bold text-ink">
                {keyInfo.hint}
              </bdi>
            </p>
            {source === 'dashboard' && keyInfo.updatedAt && <p className="text-xs text-ink-muted">اتحط {formatRelative(keyInfo.updatedAt)}</p>}
            {source === 'dashboard' && (
              <Button size="sm" variant={confirming ? 'danger' : 'ghost'} icon={Trash2} onClick={remove} loading={removing.isLoading} onBlur={() => setConfirming(false)}>
                {confirming ? 'متأكد؟ دوس تاني للمسح' : 'مسح المفتاح'}
              </Button>
            )}
          </div>
        ) : (
          <p className="rounded-2xl bg-amber-50 px-3.5 py-3 text-sm leading-relaxed text-amber-900 ring-1 ring-amber-200">
            لسه مفيش مفتاح — من غيره مش هنقدر نقرا لينكات شي إن.
          </p>
        )}

        <a href={OMKAR_KEYS} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-blush-700 hover:underline">
          <ExternalLink className="size-3.5" aria-hidden /> هات المفتاح من omkar.cloud
        </a>
      </CardBody>
    </Card>
  );
}
