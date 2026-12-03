import { ShieldCheck } from 'lucide-react';

/** Under the sign-up / login button: the customer won't have to log in again on this phone. */
export function StaySignedInNote() {
  return (
    <p className="flex items-center justify-center gap-1.5 text-center text-xs text-ink-muted">
      <ShieldCheck className="size-4 shrink-0 text-emerald-600" aria-hidden />
      هتفضل مسجّل دخول على الجهاز ده على طول
    </p>
  );
}
