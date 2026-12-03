import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { BRAND, whatsappLink } from '@3allmoda/shared';
import { Alert, Button, CopyButton, Modal, WhatsAppIcon, notifyError } from '@3allmoda/ui';
import { useResetCustomerPasswordMutation } from '../customersApi';

/** Generates a temporary password the team sends to the customer on WhatsApp. */
export function ResetPasswordDialog({ customer, open, onClose }) {
  const [resetPassword, { isLoading }] = useResetCustomerPasswordMutation();
  const [password, setPassword] = useState('');

  const close = () => {
    setPassword('');
    onClose();
  };

  const generate = async () => {
    try {
      const { temporaryPassword } = await resetPassword(customer.id).unwrap();
      setPassword(temporaryPassword);
    } catch (err) {
      notifyError(err);
    }
  };

  const message = `أهلاً ${customer.name.split(' ')[0]} 👋\nكلمة المرور الجديدة لحسابك في ${BRAND.name} هي:\n${password}\nننصحك تغيّرها من صفحة «حسابي» بعد الدخول.`;

  return (
    <Modal
      open={open}
      onClose={close}
      icon={KeyRound}
      title="إعادة تعيين كلمة مرور العميل"
      description={customer.name}
      footer={
        password ? (
          <>
            <Button variant="secondary" onClick={close}>
              تم
            </Button>
            <Button as="a" href={whatsappLink(customer.phone, message)} target="_blank" rel="noopener noreferrer" variant="whatsapp" icon={WhatsAppIcon}>
              ابعتها على واتساب
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={close}>
              إلغاء
            </Button>
            <Button onClick={generate} loading={isLoading} icon={KeyRound}>
              إنشاء كلمة مرور مؤقتة
            </Button>
          </>
        )
      }
    >
      {password ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-cream-100 px-4 py-3 ring-1 ring-line">
            <code dir="ltr" className="text-xl font-bold tracking-widest">
              {password}
            </code>
            <CopyButton value={password} label="نسخ كلمة المرور" />
          </div>
          <Alert tone="warning">الكلمة دي بتظهر مرة واحدة بس. ابعتها للعميل دلوقتي، وكل أجهزته القديمة اتعمل لها تسجيل خروج.</Alert>
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-ink-soft">
          هيتم إنشاء كلمة مرور مؤقتة جديدة، وكلمة المرور القديمة هتتلغي فوراً. استخدمها لما العميل ينسى كلمة المرور ويطلب المساعدة.
        </p>
      )}
    </Modal>
  );
}
