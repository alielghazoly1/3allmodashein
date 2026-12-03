import { useState } from 'react';
import { toast } from 'sonner';
import { LogOut, Monitor, MonitorSmartphone, ShieldCheck, Smartphone, Tablet } from 'lucide-react';
import { formatDate, formatRelative } from '@3allmoda/shared';
import { Card, CardBody, CardHeader } from './Card.jsx';
import { Button } from './Button.jsx';
import { Modal } from './Modal.jsx';
import { Skeleton } from './feedback.jsx';
import { ErrorAlert } from './ErrorAlert.jsx';
import { Ltr } from './misc.jsx';
import { notifyError } from '../utils/errors.js';
import { cn } from '../utils/cn.js';

const DEVICE_ICONS = { mobile: Smartphone, tablet: Tablet, desktop: Monitor };
const ACTIVE_NOW_MS = 15 * 60 * 1000;
const regionNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['ar'], { type: 'region' }) : null;

const deviceName = ({ browser, os }) => [browser, os].filter(Boolean).join(' · ') || null;

function placeName({ city, country }) {
  let countryName = country;
  try {
    countryName = country ? regionNames?.of(country) ?? country : null;
  } catch {
    // unknown region code → keep the code
  }
  return [city, countryName].filter(Boolean).join('، ') || null;
}

function activity(session, now) {
  if (session.current) return 'إنت فاتح منه دلوقتي';
  return now - new Date(session.lastSeenAt).getTime() < ACTIVE_NOW_MS ? 'نشط دلوقتي' : `آخر نشاط ${formatRelative(session.lastSeenAt, now)}`;
}

function SessionRow({ session, now, busy, onRevoke }) {
  const Icon = DEVICE_ICONS[session.deviceType] ?? MonitorSmartphone;
  const name = deviceName(session);
  const place = placeName(session);

  return (
    <li className="flex items-start gap-3 py-3.5">
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-2xl ring-1',
          session.current ? 'bg-emerald-50 text-emerald-600 ring-emerald-100' : 'bg-cream-100 text-ink-soft ring-line',
        )}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-ink">
          {name ? <Ltr className="font-semibold">{name}</Ltr> : 'جهاز غير معروف'}
          {session.current && (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-100">الجهاز ده</span>
          )}
        </p>
        <p className="mt-0.5 text-sm text-ink-soft">{[place, activity(session, now)].filter(Boolean).join(' · ')}</p>
        <p className="mt-0.5 text-xs text-ink-muted">دخل من {formatDate(session.signedInAt)}</p>
      </div>
      {!session.current && (
        <Button variant="ghost" size="sm" icon={LogOut} loading={busy} onClick={() => onRevoke(session)} aria-label={`تسجيل خروج ${name ?? 'الجهاز'}`}>
          خروج
        </Button>
      )}
    </li>
  );
}

/**
 * «الأجهزة المسجّل منها» — every browser the account is signed in on, with sign-out buttons. Used by both apps.
 *   <SessionsCard sessions={data} isLoading error onRetry={refetch}
 *                 onRevoke={(id) => revoke(id).unwrap()} onRevokeOthers={() => revokeOthers().unwrap()} />
 */
export function SessionsCard({ sessions = [], isLoading, error, onRetry, onRevoke, onRevokeOthers, className }) {
  const [busyId, setBusyId] = useState(null);
  const [confirmOthers, setConfirmOthers] = useState(false);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [now] = useState(() => Date.now());
  const others = sessions.filter((session) => !session.current).length;

  const revoke = async (session) => {
    setBusyId(session.id);
    try {
      await onRevoke(session.id);
      toast.success(`تم تسجيل الخروج من ${deviceName(session) ?? 'الجهاز'}`);
    } catch (err) {
      notifyError(err);
    } finally {
      setBusyId(null);
    }
  };

  const revokeOthers = async () => {
    setRevokingOthers(true);
    try {
      await onRevokeOthers();
      toast.success('تم تسجيل الخروج من كل الأجهزة التانية');
      setConfirmOthers(false);
    } catch (err) {
      notifyError(err);
    } finally {
      setRevokingOthers(false);
    }
  };

  return (
    <Card className={className}>
      <CardHeader
        icon={MonitorSmartphone}
        title="الأجهزة المسجّل منها"
        description="حسابك مفتوح على الأجهزة دي. لو لقيت جهاز مش بتاعك اعمله «خروج» وغيّر كلمة المرور."
      />
      <CardBody className="pt-2 sm:pt-3">
        {isLoading ? (
          <div className="space-y-3 py-2" aria-busy>
            {[0, 1].map((key) => (
              <div key={key} className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-2xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-3 w-3/5" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorAlert error={error} onRetry={onRetry} />
        ) : (
          <ul className="divide-y divide-line">
            {sessions.map((session) => (
              <SessionRow key={session.id} session={session} now={now} busy={busyId === session.id} onRevoke={revoke} />
            ))}
          </ul>
        )}

        {others > 0 && !isLoading && !error && (
          <Button variant="danger-soft" icon={LogOut} fullWidth className="mt-4" onClick={() => setConfirmOthers(true)}>
            تسجيل الخروج من كل الأجهزة التانية
          </Button>
        )}

        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-cream-100/70 px-3.5 py-3 text-xs leading-relaxed text-ink-soft">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
          الدخول بيفضل محفوظ على كل جهاز لحد ما تعمل تسجيل خروج منه — ومفتاح الدخول متخزن بشكل آمن ومش ممكن أي موقع أو برنامج تاني يقراه.
        </p>
      </CardBody>

      <Modal
        open={confirmOthers}
        onClose={() => setConfirmOthers(false)}
        icon={LogOut}
        size="sm"
        title="تسجيل الخروج من الأجهزة التانية؟"
        description={`هيتم تسجيل الخروج من ${others === 1 ? 'جهاز واحد' : `${others} أجهزة`}، وهتفضل مسجّل على الجهاز ده.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOthers(false)}>
              رجوع
            </Button>
            <Button variant="danger" icon={LogOut} loading={revokingOthers} onClick={revokeOthers}>
              تسجيل الخروج منهم
            </Button>
          </>
        }
      />
    </Card>
  );
}
