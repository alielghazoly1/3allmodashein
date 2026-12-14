import { RefreshCw } from 'lucide-react';
import { Alert, Button, getErrorDetails } from '@3allmoda/ui';

/** Short titles for what can go wrong while reading SHEIN (the message under them says what to do). */
const TITLES = {
  SHEIN_WRONG_STORE: 'اللينك مش من شي إن السعودية',
  SHEIN_BAG_LINK: 'ده لينك سلة',
  SHEIN_NOT_FOUND: 'مش لاقيين المنتج في شي إن',
  SHEIN_QUOTA: 'خلص رصيد الشهر',
  SHEIN_NOT_CONFIGURED: 'الخدمة لسه مش متوصلة',
  SHEIN_KEY_INVALID: 'مفتاح الخدمة غلط',
  SHEIN_PLAN: 'اشتراك الخدمة واقف',
  SHEIN_UNAVAILABLE: 'شي إن مش بترد',
  SHEIN_BUSY: 'استنى ثانية',
  SHEIN_TIMEOUT: 'القراية وقفت في النص',
  SHEIN_JOB_GONE: 'القراية دي خلصت مدتها',
};

/** Reading again won't help: the link, the key or the plan must change first. */
const FINAL = new Set(['SHEIN_WRONG_STORE', 'SHEIN_BAG_LINK', 'SHEIN_NOT_CONFIGURED', 'SHEIN_KEY_INVALID', 'SHEIN_PLAN', 'SHEIN_QUOTA', 'VALIDATION_ERROR', 'FORBIDDEN']);

/**
 * Why a reading of SHEIN failed, and «جرب تاني» when trying again can help. `title`: for failures SHEIN didn't name.
 *   <ReadingError error={reading.error} onRetry={reading.retry} title="مقدرناش نجيب المقاسات" />
 */
export function ReadingError({ error, title, onRetry, className }) {
  const details = getErrorDetails(error);
  if (!details) return null;

  return (
    <Alert
      tone={details.tone === 'danger' ? 'danger' : 'warning'}
      title={TITLES[details.code] ?? title ?? details.title}
      className={className}
      action={
        onRetry && !FINAL.has(details.code) ? (
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={onRetry}>
            جرب تاني
          </Button>
        ) : null
      }
    >
      {details.message}
    </Alert>
  );
}
