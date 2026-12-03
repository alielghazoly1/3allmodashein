import { DatabaseZap, ImageOff } from 'lucide-react';
import { Alert } from '@3allmoda/ui';
import { useGetSystemStatusQuery } from './systemApi';

/**
 * Red banner at the top of the dashboard when something the platform depends on is down
 * (database, image uploads). Owners also see the exact technical reason.
 */
export function SystemBanner() {
  const { data } = useGetSystemStatusQuery(undefined, { pollingInterval: 120_000, skipPollingIfUnfocused: true });
  if (!data) return null;

  const problems = [];
  if (data.db.state !== 'up') {
    problems.push({
      icon: DatabaseZap,
      title: 'قاعدة البيانات مش متاحة',
      text: 'السيستم مش قادر يوصل لقاعدة البيانات — راجع MONGODB_URI أو اتصال السيرفر.',
    });
  }
  if (!['ok', 'unknown'].includes(data.uploads.state)) {
    problems.push({
      icon: ImageOff,
      title: data.uploads.message,
      text: data.uploads.hint ?? (data.uploads.detail ? null : 'بلّغ المالك عشان يراجع إعدادات رفع الصور.'),
      detail: data.uploads.detail,
    });
  }
  if (problems.length === 0) return null;

  return (
    <div className="mb-6 space-y-2">
      {problems.map(({ icon, title, text, detail }) => (
        <Alert key={title} tone="danger" icon={icon} title={title}>
          {text && <span className="block">{text}</span>}
          {detail && (
            <code dir="ltr" className="mt-1.5 block rounded-lg bg-white/70 px-2.5 py-1.5 text-start font-mono text-xs break-words text-rose-900">
              {detail}
            </code>
          )}
          <span className="mt-1.5 block text-xs opacity-80">العملاء بيشوفوا رسالة واضحة باللي حاصل، ويقدروا يكلموا خدمة العملاء.</span>
        </Alert>
      ))}
    </div>
  );
}
