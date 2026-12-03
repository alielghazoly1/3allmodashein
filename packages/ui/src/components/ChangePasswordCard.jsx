import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { KeyRound } from 'lucide-react';
import { changePasswordSchema } from '@3allmoda/shared';
import { Card, CardBody, CardHeader } from './Card.jsx';
import { Field, PasswordInput } from './form.jsx';
import { Button } from './Button.jsx';
import { applyServerErrors, getErrorMessage } from '../utils/errors.js';

const formSchema = changePasswordSchema
  .extend({ confirmPassword: z.string().min(1, 'أكّد كلمة المرور الجديدة') })
  .refine((data) => data.newPassword === data.confirmPassword, { error: 'كلمتين المرور مش زي بعض', path: ['confirmPassword'] });

/**
 * Change-password form used by both apps.
 *   <ChangePasswordCard onSubmit={(values) => changePassword(values).unwrap()} />
 */
export function ChangePasswordCard({ onSubmit, className }) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const submit = handleSubmit(async ({ confirmPassword: _confirm, ...values }) => {
    try {
      await onSubmit(values);
      toast.success('تم تغيير كلمة المرور، وتم تسجيل الخروج من أي جهاز تاني');
      reset();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['currentPassword', 'newPassword'])) toast.error(getErrorMessage(err));
    }
  });

  return (
    <Card className={className}>
      <CardHeader icon={KeyRound} title="تغيير كلمة المرور" description="بعد التغيير هيتم تسجيل خروجك من أي جهاز تاني." />
      <CardBody>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="كلمة المرور الحالية" htmlFor="currentPassword" error={errors.currentPassword?.message}>
            <PasswordInput id="currentPassword" autoComplete="current-password" invalid={Boolean(errors.currentPassword)} {...register('currentPassword')} />
          </Field>
          <Field label="كلمة المرور الجديدة" htmlFor="newPassword" error={errors.newPassword?.message} hint="8 حروف على الأقل، فيها حروف وأرقام.">
            <PasswordInput id="newPassword" autoComplete="new-password" invalid={Boolean(errors.newPassword)} {...register('newPassword')} />
          </Field>
          <Field label="تأكيد كلمة المرور الجديدة" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
            <PasswordInput id="confirmPassword" autoComplete="new-password" invalid={Boolean(errors.confirmPassword)} {...register('confirmPassword')} />
          </Field>
          <Button type="submit" loading={isSubmitting} icon={KeyRound}>
            حفظ كلمة المرور
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
