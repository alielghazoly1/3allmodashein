import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button, useClipboard } from '@3allmoda/ui';

/**
 * Copies a ready-to-send summary (name, size, quantity, prices in pounds) to paste to the customer.
 *   <CopySummaryButton text={() => productSummary(…)} ready={!needsSize} onNotReady={() => showSizeHint()} />
 * `ready` false: nothing is copied, `onNotReady` says what is missing (the button stays clickable for that).
 */
export function CopySummaryButton({ text, ready = true, onNotReady, disabled = false, disabledHint, className }) {
  const { copy, copied } = useClipboard();

  const onClick = async () => {
    if (!ready) {
      onNotReady?.();
      return;
    }
    if (await copy(typeof text === 'function' ? text() : text)) toast.success('اتنسخ الملخص — الصقه للعميل');
    else toast.error('مقدرناش ننسخ — جرب تاني');
  };

  return (
    <Button
      type="button"
      variant={copied ? 'success' : 'dark'}
      icon={copied ? Check : Copy}
      onClick={onClick}
      disabled={disabled}
      title={disabled ? disabledHint : 'نسخ الملخص بالأسعار بالمصري'}
      className={className}
    >
      {copied ? 'اتنسخ' : 'نسخ الملخص'}
    </Button>
  );
}
