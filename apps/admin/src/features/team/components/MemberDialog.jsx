import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { z } from 'zod';
import { AtSign, Check, User, UserPlus } from 'lucide-react';
import { ROLE_LIST, ROLE_META, nameSchema, passwordSchema, rolesSchema, usernameSchema } from '@3allmoda/shared';
import { Button, Field, Input, Modal, PasswordInput, applyServerErrors, cn, notifyError } from '@3allmoda/ui';
import { useCreateMemberMutation, useUpdateMemberMutation } from '../teamApi';

const createSchema = z.object({ name: nameSchema, username: usernameSchema, password: passwordSchema, roles: rolesSchema });
const editSchema = z.object({
  name: nameSchema,
  roles: rolesSchema,
  password: z.union([z.literal(''), passwordSchema]),
});

/** Add a team member, or edit one (name, roles, new password). */
export function MemberDialog({ member, open, onClose, isSelf = false }) {
  const editing = Boolean(member);
  const [createMember] = useCreateMemberMutation();
  const [updateMember] = useUpdateMemberMutation();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(editing ? editSchema : createSchema),
    // the parent remounts this dialog per member (key), so defaults are enough
    defaultValues: editing
      ? { name: member.name, roles: member.roles, password: '' }
      : { name: '', username: '', password: '', roles: [] },
  });

  const close = () => {
    reset();
    onClose();
  };

  const onSubmit = handleSubmit(async ({ password, roles, ...values }) => {
    try {
      if (editing) {
        await updateMember({
          id: member.id,
          name: values.name,
          ...(!isSelf && { roles }),
          ...(password && { password }),
        }).unwrap();
        toast.success('تم حفظ التعديلات');
      } else {
        await createMember({ ...values, password, roles }).unwrap();
        toast.success('تمت إضافة العضو — ابعتله اسم المستخدم وكلمة المرور');
      }
      close();
    } catch (err) {
      if (!applyServerErrors(err, setError, ['name', 'username', 'password', 'roles'])) notifyError(err);
    }
  });

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      icon={UserPlus}
      title={editing ? `تعديل بيانات ${member.name}` : 'إضافة عضو للفريق'}
      description="كل عضو بيشوف ويعمل اللي يخص دوره بس."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            إلغاء
          </Button>
          <Button type="submit" form="member-form" icon={Check} loading={isSubmitting}>
            {editing ? 'حفظ' : 'إضافة'}
          </Button>
        </>
      }
    >
      <form id="member-form" onSubmit={onSubmit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="الاسم" htmlFor="memberName" error={errors.name?.message}>
            <Input id="memberName" icon={User} invalid={Boolean(errors.name)} {...register('name')} />
          </Field>
          {!editing && (
            <Field label="اسم المستخدم" htmlFor="memberUsername" error={errors.username?.message} hint="بالإنجليزي — بيستخدمه في الدخول">
              <Input
                id="memberUsername"
                dir="ltr"
                icon={AtSign}
                autoCapitalize="none"
                spellCheck={false}
                className="text-start"
                invalid={Boolean(errors.username)}
                {...register('username')}
              />
            </Field>
          )}
        </div>

        <Field
          label={editing ? 'كلمة مرور جديدة' : 'كلمة المرور'}
          htmlFor="memberPassword"
          optional={editing}
          error={errors.password?.message}
          hint={editing ? 'سيبها فاضية لو مش عايز تغيّرها. التغيير بيعمل تسجيل خروج للعضو.' : '8 حروف على الأقل، فيها حروف وأرقام.'}
        >
          <PasswordInput id="memberPassword" autoComplete="new-password" invalid={Boolean(errors.password)} {...register('password')} />
        </Field>

        <fieldset disabled={isSelf}>
          <legend className="mb-2 text-sm font-semibold">
            الصلاحيات {isSelf && <span className="font-normal text-ink-muted">(مينفعش تغيّر صلاحياتك بنفسك)</span>}
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ROLE_LIST.map((role) => (
              <label
                key={role}
                className="flex cursor-pointer gap-3 rounded-2xl border border-line bg-white p-3.5 transition has-checked:border-blush-400 has-checked:bg-blush-50/60 has-disabled:cursor-not-allowed has-disabled:opacity-60"
              >
                <input type="checkbox" value={role} className="mt-1 size-4 accent-blush-600" {...register('roles')} />
                <span>
                  <span className="block text-sm font-bold">{ROLE_META[role].label}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">{ROLE_META[role].description}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.roles?.message && <p className={cn('mt-2 text-[13px] font-medium text-rose-600')}>{errors.roles.message}</p>}
        </fieldset>
      </form>
    </Modal>
  );
}
