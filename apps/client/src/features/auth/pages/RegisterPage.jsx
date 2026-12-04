import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { User, UserPlus } from 'lucide-react';
import { registerSchema } from '@3allmoda/shared';
import {
  Button,
  ErrorAlert,
  Field,
  Input,
  PasswordInput,
  PasswordStrength,
  PhoneInput,
  WhatsAppIcon,
  applyServerErrors,
  useDocumentTitle,
} from '@3allmoda/ui';
import { useRegisterMutation } from '../authApi';
import { StaySignedInNote } from '../components/StaySignedInNote';
import { firstSource } from '../../tracking/entry';
import { GuestHelp, WhatsAppSupportButton } from '../../support/components/ContactSupport';

/** Same rules as the API + a confirmation field that only exists in the form. */
const registerFormSchema = registerSchema
  .extend({ confirmPassword: z.string().min(1, 'أكّد كلمة المرور') })
  .refine((data) => data.password === data.confirmPassword, {
    error: 'كلمتين المرور مش زي بعض',
    path: ['confirmPassword'],
  });

export default function RegisterPage() {
  useDocumentTitle('حساب جديد');
  const location = useLocation();
  const [registerAccount, { error, isLoading }] = useRegisterMutation();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { name: '', phone: '', password: '', confirmPassword: '' },
  });
  const password = useWatch({ control, name: 'password' });

  const onSubmit = handleSubmit(async ({ confirmPassword: _confirm, ...values }) => {
    try {
      // + where they first came from (WhatsApp, Instagram…), kept by the browser since their first visit
      const user = await registerAccount({ ...values, source: firstSource() ?? undefined }).unwrap();
      toast.success(`أهلاً بيك يا ${user.name.split(' ')[0]}! حسابك جاهز 🎉`);
    } catch (err) {
      applyServerErrors(err, setError, ['name', 'phone', 'password']);
    }
  });

  const showAlert = error && !error.data?.errors;

  return (
    <div className="rounded-[28px] border border-line/80 bg-white/90 p-6 shadow-soft backdrop-blur sm:p-8">
      <h1 className="text-2xl font-extrabold">اعمل حسابك</h1>
      <p className="mt-1 text-ink-soft">خطوة واحدة وتقدر تأكد طلبك وتتابعه.</p>

      {showAlert && (
        <ErrorAlert
          error={error}
          title="الحساب متعملش"
          className="mt-5"
          renderSupport={(details) => <WhatsAppSupportButton size="sm" message={`أهلاً، مش قادر أعمل حساب: ${details.message}`} />}
        />
      )}

      <form onSubmit={onSubmit} noValidate className="mt-6 space-y-5">
        <Field label="الاسم بالكامل" htmlFor="name" error={errors.name?.message}>
          <Input id="name" icon={User} autoComplete="name" placeholder="مثال: منى أحمد" autoFocus invalid={Boolean(errors.name)} {...register('name')} />
        </Field>

        <Field
          label="رقم الموبايل"
          htmlFor="phone"
          error={errors.phone?.message}
          hint={
            <span className="flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800">
              <WhatsAppIcon className="mt-0.5 size-4 shrink-0 text-[#25D366]" />
              <span>
                لازم يكون <b>رقم واتساب</b> — هنتواصل معاك عليه لو حصلت أي مشكلة في طلبك.
              </span>
            </span>
          }
        >
          <PhoneInput id="phone" invalid={Boolean(errors.phone)} {...register('phone')} />
        </Field>

        <Field label="كلمة المرور" htmlFor="password" error={errors.password?.message} hint="8 حروف على الأقل، فيها حروف وأرقام.">
          <PasswordInput id="password" autoComplete="new-password" invalid={Boolean(errors.password)} {...register('password')} />
        </Field>
        <PasswordStrength password={password} />

        <Field label="تأكيد كلمة المرور" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            invalid={Boolean(errors.confirmPassword)}
            {...register('confirmPassword')}
          />
        </Field>

        <Button type="submit" size="lg" fullWidth loading={isLoading} icon={UserPlus}>
          إنشاء الحساب
        </Button>
        <StaySignedInNote />
      </form>

      <p className="mt-6 text-center text-sm text-ink-soft">
        عندك حساب بالفعل؟{' '}
        <Link to="/login" state={location.state} className="font-bold text-blush-700 hover:underline">
          سجّل دخول
        </Link>
      </p>
      <GuestHelp className="mt-3" />
    </div>
  );
}
