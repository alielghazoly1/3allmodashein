import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation } from 'react-router';
import { toast } from 'sonner';
import { LogIn } from 'lucide-react';
import { BRAND, loginSchema } from '@3allmoda/shared';
import { Button, ErrorAlert, Field, PasswordInput, PhoneInput, applyServerErrors, useDocumentTitle } from '@3allmoda/ui';
import { useLoginMutation } from '../authApi';
import { StaySignedInNote } from '../components/StaySignedInNote';
import { GuestHelp, WhatsAppSupportButton } from '../../support/components/ContactSupport';

export default function LoginPage() {
  useDocumentTitle('تسجيل الدخول');
  const location = useLocation();
  const [login, { error, isLoading }] = useLoginMutation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { phone: '', password: '' } });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const user = await login(values).unwrap();
      toast.success(`أهلاً بيك يا ${user.name.split(' ')[0]} 👋`);
    } catch (err) {
      applyServerErrors(err, setError, ['phone', 'password']);
    }
  });

  const showAlert = error && !error.data?.errors;

  return (
    <div className="rounded-[28px] border border-line/80 bg-white/90 p-6 shadow-soft backdrop-blur sm:p-8">
      <h1 className="text-2xl font-extrabold">أهلاً بيك تاني</h1>
      <p className="mt-1 text-ink-soft">سجّل دخول عشان تتابع طلباتك.</p>

      {showAlert && (
        <ErrorAlert
          error={error}
          className="mt-5"
          renderSupport={(details) => <WhatsAppSupportButton size="sm" message={`أهلاً، مش قادر أسجل دخول: ${details.message}`} />}
        />
      )}

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
        <Field label="رقم الموبايل" htmlFor="phone" error={errors.phone?.message}>
          <PhoneInput id="phone" autoFocus invalid={Boolean(errors.phone)} {...register('phone')} />
        </Field>

        <Field label="كلمة المرور" htmlFor="password" error={errors.password?.message}>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="••••••••"
            invalid={Boolean(errors.password)}
            {...register('password')}
          />
        </Field>

        <Button type="submit" size="lg" fullWidth loading={isLoading} icon={LogIn}>
          تسجيل الدخول
        </Button>
        <StaySignedInNote />
      </form>

      <p className="mt-6 text-center text-sm text-ink-soft">
        معندكش حساب؟{' '}
        <Link to="/register" state={location.state} className="font-bold text-blush-700 hover:underline">
          اعمل حساب جديد
        </Link>
      </p>
      <p className="mt-3 text-center text-xs leading-relaxed text-ink-muted">
        نسيت كلمة المرور؟ فريق خدمة العملاء يقدر يعملك كلمة مرور جديدة.{' '}
        <a href={BRAND.instagram} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink-soft underline-offset-2 hover:underline" dir="ltr">
          @{BRAND.name}
        </a>
      </p>
      <GuestHelp className="mt-2" />
    </div>
  );
}
