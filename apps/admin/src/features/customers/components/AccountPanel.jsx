import { useState } from 'react';
import { toast } from 'sonner';
import { Ban, KeyRound, UserCheck } from 'lucide-react';
import { PERMISSIONS as P, formatDateTime } from '@3allmoda/shared';
import { Button, InfoRow, notifyError } from '@3allmoda/ui';
import { Can } from '../../../components/RequirePermission';
import { useUpdateCustomerMutation } from '../customersApi';
import { ResetPasswordDialog } from './ResetPasswordDialog';

/** «الحساب» (opened on the customer's page): the account's state, and — for managers — a temporary password or disabling it. */
export function AccountPanel({ customer }) {
  const [updateCustomer, { isLoading: isUpdating }] = useUpdateCustomerMutation();
  const [resetOpen, setResetOpen] = useState(false);

  const toggleActive = async () => {
    try {
      await updateCustomer({ id: customer.id, isActive: !customer.isActive }).unwrap();
      toast.success(customer.isActive ? 'تم إيقاف الحساب وتسجيل خروجه من كل الأجهزة' : 'تم تفعيل الحساب');
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <div className="p-5 sm:p-6">
      <div className="divide-y divide-line">
        <InfoRow label="الحساب">{customer.isActive ? 'مفعّل' : <span className="text-rose-700">موقوف</span>}</InfoRow>
        <InfoRow label="عمل الحساب">{formatDateTime(customer.createdAt)}</InfoRow>
        <InfoRow label="آخر تسجيل دخول">{customer.lastLoginAt ? formatDateTime(customer.lastLoginAt) : '—'}</InfoRow>
      </div>

      <Can permission={P.CUSTOMERS_MANAGE}>
        <div className="mt-4 grid grid-cols-1 gap-2 border-t border-line pt-4 sm:grid-cols-2">
          <Button variant="secondary" icon={KeyRound} onClick={() => setResetOpen(true)}>
            كلمة مرور مؤقتة
          </Button>
          <Button variant={customer.isActive ? 'danger-soft' : 'success'} icon={customer.isActive ? Ban : UserCheck} loading={isUpdating} onClick={toggleActive}>
            {customer.isActive ? 'إيقاف الحساب' : 'تفعيل الحساب'}
          </Button>
        </div>
        <ResetPasswordDialog customer={customer} open={resetOpen} onClose={() => setResetOpen(false)} />
      </Can>
    </div>
  );
}
