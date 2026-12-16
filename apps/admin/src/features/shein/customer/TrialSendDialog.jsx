import { useMemo } from 'react';
import { toast } from 'sonner';
import { Check, Copy, Send, Trash2 } from 'lucide-react';
import { Button, Modal, useClipboard } from '@3allmoda/ui';
import { picksSummary } from '../pricing';

/**
 * The dashboard's trial of «ابعت الطلب»: what the team will receive, ready to copy. On the customers' site the button
 * sends the order itself.
 *   <TrialSendDialog open picks={picks} rate={rate} plans={plans} onClose={…} onClear={…} />
 */
export function TrialSendDialog({ open, picks, rate, plans, onClose, onClear }) {
  const text = useMemo(() => picksSummary(picks, rate, plans), [picks, rate, plans]);
  const { copy, copied } = useClipboard();

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={Send}
      title="ده اللي هيوصلنا"
      description="تجربة: في موقع العملاء الزرار ده هيبعت الطلب للفريق على طول."
      footer={
        <>
          <Button variant="ghost" icon={Trash2} onClick={onClear}>
            امسح الطلب
          </Button>
          <Button
            variant={copied ? 'success' : 'dark'}
            icon={copied ? Check : Copy}
            onClick={async () => {
              if (await copy(text)) toast.success('اتنسخ الطلب');
              else toast.error('مقدرناش ننسخ — جرب تاني');
            }}
          >
            {copied ? 'اتنسخ' : 'نسخ'}
          </Button>
        </>
      }
    >
      <pre dir="auto" className="max-h-[55dvh] overflow-auto rounded-2xl bg-cream-50 p-4 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-ink ring-1 ring-line">
        {text}
      </pre>
    </Modal>
  );
}
