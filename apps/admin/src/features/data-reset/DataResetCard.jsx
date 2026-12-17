import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import { RESET_PHRASE, authenticatorCodeSchema, dataResetSchema, linkAuthenticatorSchema } from '@3allmoda/shared';
import { Alert, Button, Card, CardBody, CardHeader, CopyButton, ErrorAlert, Field, Input, Modal, Skeleton, applyServerErrors, notifyError } from '@3allmoda/ui';
import {
  useConfirmAuthenticatorMutation,
  useGetDataResetQuery,
  useLinkAuthenticatorMutation,
  useUnlinkAuthenticatorMutation,
  useWipeDataMutation,
} from './dataResetApi';

/** The server's answer on the field it is about, else as a message. */
const showError = (err, setError, fields) => {
  if (!applyServerErrors(err, setError, fields)) notifyError(err);
};

function CodeField({ id, register, error }) {
  return (
    <Field label="الكود من Google Authenticator" htmlFor={id} error={error?.message}>
      <Input id={id} dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" invalid={Boolean(error)} {...register('code')} />
    </Field>
  );
}

/** The QR code of the link, drawn here: the secret never goes to another site. */
function QrCode({ text }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let current = true;
    import('qrcode')
      .then(({ default: QR }) => QR.toDataURL(text, { width: 440, margin: 2 }))
      .then((url) => current && setSrc(url))
      .catch(() => {}); // the key under it can be typed instead
    return () => {
      current = false;
    };
  }, [text]);
  if (!src) return <Skeleton className="mx-auto size-52 rounded-2xl" />;
  return <img src={src} alt="كود الربط مع Google Authenticator" className="mx-auto size-52 rounded-2xl ring-1 ring-line" />;
}

/** Step 1: the password. Step 2: scan, then the first code. */
function LinkDialog({ onClose }) {
  const [link, setLink] = useState(null); // { secret, uri }
  const [start] = useLinkAuthenticatorMutation();
  const [confirm] = useConfirmAuthenticatorMutation();
  const password = useForm({ resolver: zodResolver(linkAuthenticatorSchema), defaultValues: { password: '' } });
  const code = useForm({ resolver: zodResolver(authenticatorCodeSchema), defaultValues: { code: '' } });

  const onPassword = password.handleSubmit(async (values) => {
    try {
      setLink(await start(values).unwrap());
    } catch (err) {
      showError(err, password.setError, ['password']);
    }
  });
  const onCode = code.handleSubmit(async (values) => {
    try {
      await confirm(values).unwrap();
      toast.success('اتربط Google Authenticator');
      onClose();
    } catch (err) {
      showError(err, code.setError, ['code']);
    }
  });
  const { isSubmitting } = (link ? code : password).formState;
  const passwordError = password.formState.errors.password;

  return (
    <Modal
      open
      onClose={onClose}
      icon={ShieldCheck}
      title="ربط Google Authenticator"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="authenticator-link" loading={isSubmitting}>
            {link ? 'تأكيد الربط' : 'التالي'}
          </Button>
        </>
      }
    >
      <form id="authenticator-link" onSubmit={link ? onCode : onPassword} noValidate className="space-y-4">
        {link ? (
          <>
            <p className="text-sm text-ink-soft">افتح Google Authenticator على موبايلك، دوس +، وصوّر الكود ده:</p>
            <QrCode text={link.uri} />
            <div className="text-center text-xs text-ink-muted">
              أو اكتب المفتاح بإيدك:
              <p className="flex items-center justify-center gap-1">
                <bdi dir="ltr" className="font-mono font-bold break-all text-ink" data-testid="authenticator-secret">
                  {link.secret}
                </bdi>
                <CopyButton value={link.secret} label="نسخ المفتاح" />
              </p>
            </div>
            <CodeField id="link-code" register={code.register} error={code.formState.errors.code} />
          </>
        ) : (
          <Field label="كلمة مرور حسابك" htmlFor="link-password" error={passwordError?.message}>
            <Input id="link-password" type="password" dir="ltr" autoComplete="current-password" invalid={Boolean(passwordError)} {...password.register('password')} />
          </Field>
        )}
      </form>
    </Modal>
  );
}

function UnlinkDialog({ onClose }) {
  const [unlink] = useUnlinkAuthenticatorMutation();
  const { register, handleSubmit, setError, formState } = useForm({ resolver: zodResolver(authenticatorCodeSchema), defaultValues: { code: '' } });
  const onSubmit = handleSubmit(async (values) => {
    try {
      await unlink(values).unwrap();
      toast.success('اتفك الربط');
      onClose();
    } catch (err) {
      showError(err, setError, ['code']);
    }
  });
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      icon={ShieldOff}
      title="فك ربط Google Authenticator"
      footer={
        <Button type="submit" form="authenticator-unlink" variant="danger" loading={formState.isSubmitting}>
          فك الربط
        </Button>
      }
    >
      <form id="authenticator-unlink" onSubmit={onSubmit} noValidate>
        <CodeField id="unlink-code" register={register} error={formState.errors.code} />
      </form>
    </Modal>
  );
}

function WipeDialog({ counts, onClose }) {
  const [wipe] = useWipeDataMutation();
  const [done, setDone] = useState(false);
  const { register, handleSubmit, setError, formState } = useForm({ resolver: zodResolver(dataResetSchema), defaultValues: { code: '', phrase: '' } });
  const { errors, isSubmitting } = formState;
  const busy = isSubmitting || done;
  const onSubmit = handleSubmit(async (values) => {
    try {
      const { deleted } = await wipe(values).unwrap();
      setDone(true);
      toast.success(`اتمسحت بيانات التجربة: ${deleted.orders} طلب و${deleted.customers} عميل`);
      setTimeout(() => window.location.assign(import.meta.env.BASE_URL), 1500); // everything on screen is gone: start clean
    } catch (err) {
      showError(err, setError, ['code', 'phrase']);
    }
  });
  return (
    <Modal
      open
      onClose={busy ? undefined : onClose}
      icon={Trash2}
      title="تصفير بيانات التجربة"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button type="submit" form="data-reset" variant="danger" icon={Trash2} loading={busy}>
            امسح كله نهائي
          </Button>
        </>
      }
    >
      <form id="data-reset" onSubmit={onSubmit} noValidate className="space-y-4">
        <Alert tone="danger" title="الخطوة دي مفيهاش رجوع">
          هيتمسح {counts.orders} طلب و{counts.customers} عميل و{counts.batches} GSH و{counts.tickets} محادثة دعم، ومعاهم كل الصور والوصولات وسجل العمليات. العملاء هيحتاجوا يعملوا حساب من جديد.
        </Alert>
        <p className="text-sm text-ink-soft">حسابات الفريق وإعدادات الموقع وخطط الديبوزيت هتفضل زي ما هي.</p>
        <Field label={`اكتب «${RESET_PHRASE}»`} htmlFor="reset-phrase" error={errors.phrase?.message}>
          <Input id="reset-phrase" autoComplete="off" invalid={Boolean(errors.phrase)} {...register('phrase')} />
        </Field>
        <CodeField id="reset-code" register={register} error={errors.code} />
      </form>
    </Modal>
  );
}

/** «تصفير بيانات التجربة» — TEMPORARY (how to remove it: packages/shared/src/dataReset.js). The owner only. */
export function DataResetCard() {
  const { data, isError, error, refetch } = useGetDataResetQuery();
  const [dialog, setDialog] = useState(null); // 'link' | 'unlink' | 'wipe'
  const close = () => setDialog(null);
  if (isError) return <ErrorAlert error={error} onRetry={refetch} />;
  return (
    <Card className="mt-8 ring-1 ring-rose-200">
      <CardHeader icon={Trash2} title="تصفير بيانات التجربة" description="بيمسح كل الطلبات والعملاء والـ GSH — مؤقت لحد ما نخلص تجربة، ومحمي بـ Google Authenticator." />
      <CardBody className="flex flex-wrap items-center gap-3">
        {!data && <Skeleton className="h-11 w-48" />}
        {data?.linked && (
          <>
            <Button variant="danger" icon={Trash2} onClick={() => setDialog('wipe')}>
              تصفير البيانات
            </Button>
            <Button variant="ghost" icon={ShieldOff} onClick={() => setDialog('unlink')}>
              فك ربط Google Authenticator
            </Button>
          </>
        )}
        {data && !data.linked && (
          <Button icon={ShieldCheck} onClick={() => setDialog('link')}>
            اربط Google Authenticator الأول
          </Button>
        )}
      </CardBody>
      {dialog === 'link' && <LinkDialog onClose={close} />}
      {dialog === 'unlink' && <UnlinkDialog onClose={close} />}
      {dialog === 'wipe' && data && <WipeDialog counts={data.counts} onClose={close} />}
    </Card>
  );
}
