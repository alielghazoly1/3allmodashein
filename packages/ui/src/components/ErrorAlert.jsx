import { RefreshCw } from 'lucide-react';
import { getErrorDetails } from '../utils/errors.js';
import { Alert } from './feedback.jsx';
import { Button } from './Button.jsx';

/**
 * Explains a failure: what happened, what to do, and the reference number for support.
 *   <ErrorAlert error={error} onRetry={refetch} renderSupport={(details) => <ContactButton … />} />
 */
export function ErrorAlert({ error, title, onRetry, renderSupport, className }) {
  const details = getErrorDetails(error);
  if (!details) return null;

  const showRetry = onRetry && details.retryable;
  const support = details.needsSupport && renderSupport ? renderSupport(details) : null;

  return (
    <Alert
      tone={details.tone === 'danger' ? 'danger' : 'warning'}
      title={title ?? details.title}
      className={className}
      action={
        showRetry || support ? (
          <div className="flex flex-wrap gap-2">
            {showRetry && (
              <Button size="sm" variant="secondary" icon={RefreshCw} onClick={onRetry}>
                جرب تاني
              </Button>
            )}
            {support}
          </div>
        ) : null
      }
    >
      {details.message}
      {details.requestId && (
        <span className="mt-1 block text-xs opacity-80">
          رقم المرجع:{' '}
          <bdi dir="ltr" className="font-mono font-semibold tracking-wide">
            {details.requestId}
          </bdi>
        </span>
      )}
    </Alert>
  );
}
