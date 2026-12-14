import { RefreshCw } from 'lucide-react';
import { Alert, Button, getErrorDetails } from '@3allmoda/ui';

/** What the customer reads (the team's words — a monthly plan, a key — are not theirs). null text: the server's message. */
const CUSTOMER = {
  SHEIN_BAG_LINK: { title: 'ده لينك سلة', text: 'ابعت لينك كل منتج لوحده: افتح المنتج نفسه في تطبيق شي إن ← مشاركة ← نسخ اللينك.' },
  SHEIN_WRONG_STORE: { title: 'اللينك مش من شي إن السعودية', text: null },
  SHEIN_NOT_FOUND: { title: 'مش لاقيين المنتج ده', text: 'ممكن يكون اتشال من شي إن أو اللينك ناقص — افتح المنتج في التطبيق وانسخ اللينك تاني.' },
  VALIDATION_ERROR: { title: 'اللينك مش مظبوط', text: null },
};
const SERVICE_DOWN = { title: 'الخدمة مش متاحة دلوقتي', text: 'ابعت لنا لينك المنتج على واتساب وهنرد عليك بالسعر والمقاسات.' };
const SHEIN_SLOW = { title: 'شي إن مش بترد دلوقتي', text: 'جرب تاني كمان شوية.' };

/** Problems of ours, not the customer's: they only read that the service is down. */
const OURS = new Set(['SHEIN_QUOTA', 'SHEIN_NOT_CONFIGURED', 'SHEIN_KEY_INVALID', 'SHEIN_PLAN', 'FORBIDDEN']);
/** Trying the same link again won't help. */
const FINAL = new Set([...OURS, 'SHEIN_BAG_LINK', 'SHEIN_WRONG_STORE', 'SHEIN_NOT_FOUND', 'VALIDATION_ERROR']);

/**
 * Why a product couldn't be read, in the customer's words, and «جرب تاني» when trying again can help.
 * `teamNote`: the dashboard's trial adds the real reason under it (a customer never sees it).
 *   <CustomerReadingError error={reading.error} onRetry={reading.retry} teamNote />
 */
export function CustomerReadingError({ error, onRetry, teamNote = false, className }) {
  const details = getErrorDetails(error);
  if (!details) return null;
  const code = details.code;
  // SHEIN's own failures in our words; the rest (no internet, too many tries…) already speak to customers
  const words = CUSTOMER[code] ?? (OURS.has(code) ? SERVICE_DOWN : code.startsWith('SHEIN_') ? SHEIN_SLOW : { title: details.title, text: details.message });

  return (
    <Alert
      tone="warning"
      title={words.title}
      className={className}
      action={
        onRetry && !FINAL.has(code) ? (
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={onRetry}>
            جرب تاني
          </Button>
        ) : null
      }
    >
      {words.text ?? details.message}
      {teamNote && OURS.has(code) && <span className="mt-1.5 block text-xs opacity-75">للفريق بس: {details.message}</span>}
    </Alert>
  );
}
