import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { AtSign, LogIn, ShieldCheck } from 'lucide-react';
import { adminLoginSchema } from '@3allmoda/shared';
import { BrandName, Button, ErrorAlert, Field, Input, LogoMark, PasswordInput, applyServerErrors, useDocumentTitle } from '@3allmoda/ui';
import { useLoginMutation } from './authApi';
import { LOGO_URL } from '../../config';

export default function LoginPage() {
  useDocumentTitle('دخول لوحة التحكم');
  const [login, { error, isLoading }] = useLoginMutation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(adminLoginSchema), defaultValues: { username: '', password: '' } });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const user = await login(values).unwrap();
      toast.success(`أهلاً ${user.name.split(' ')[0]} 👋`);
    } catch (err) {
      applyServerErrors(err, setError, ['username', 'password']);
    }
  });

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-ink px-5 py-10">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(40rem 28rem at 85% 0%, rgb(194 78 114 / 0.4), transparent 60%), radial-gradient(34rem 24rem at 10% 100%, rgb(201 160 85 / 0.25), transparent 60%)',
        }}
        aria-hidden
      />
      <div className="relative w-full max-w-md animate-fade-up">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <LogoMark src={LOGO_URL} className="size-16 shadow-lift" />
          <BrandName className="text-2xl text-cream-50" />
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-xs font-semibold text-gold-200 ring-1 ring-white/10">
            <ShieldCheck className="size-3.5" /> لوحة التحكم — للفريق فقط
          </p>
        </div>

        <div className="rounded-[28px] bg-white p-6 shadow-2xl sm:p-8">
          <h1 className="text-xl font-extrabold">تسجيل دخول الفريق</h1>
          <p className="mt-1 text-sm text-ink-soft">ادخل باسم المستخدم وكلمة المرور اللي اداهملك المالك.</p>

          {error && !error.data?.errors && <ErrorAlert error={error} className="mt-5" />}

          <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
            <Field label="اسم المستخدم" htmlFor="username" error={errors.username?.message}>
              <Input
                id="username"
                dir="ltr"
                icon={AtSign}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                className="text-start"
                invalid={Boolean(errors.username)}
                {...register('username')}
              />
            </Field>
            <Field label="كلمة المرور" htmlFor="password" error={errors.password?.message}>
              <PasswordInput id="password" autoComplete="current-password" invalid={Boolean(errors.password)} {...register('password')} />
            </Field>
            <Button type="submit" size="lg" fullWidth loading={isLoading} icon={LogIn}>
              دخول
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
