import { Compass } from 'lucide-react';
import { CHANNEL_META, SOURCE_EVIDENCE, UNKNOWN_CHANNEL, formatCount, formatDateTime, formatTimeSpent, mediumLabel } from '@3allmoda/shared';
import { Card, CardBody, CardHeader, InfoRow, Ltr, Skeleton } from '@3allmoda/ui';
import { ChannelIcon } from './ChannelIcon';
import { sourceName } from './display';

/** Pages of the customer site, by the name the team knows them. */
const PAGES = { '/': 'الصفحة الرئيسية', '/register': 'إنشاء حساب', '/login': 'تسجيل الدخول', '/orders/new': 'طلب جديد', '/orders': 'طلباتي' };
const DAYS = { one: 'يوم', two: 'يومين', few: 'أيام', many: 'يوم' };

/** How long after their first visit the customer signed up: "في نفس الزيارة", "بعدها بـ 3 أيام". */
function signupDelay(firstSeenAt, createdAt) {
  const gap = Date.parse(createdAt) - Date.parse(firstSeenAt);
  if (!(gap > 30 * 60_000)) return 'في نفس الزيارة';
  const days = Math.floor(gap / 86_400_000);
  return `بعدها بـ ${days < 1 ? formatTimeSpent(gap / 1000) : formatCount(days, DAYS)}`;
}

/** «جه منين» — the first place the customer found the site, kept from before they signed up. */
export function AcquisitionCard({ acquisition, createdAt, isLoading }) {
  const channel = acquisition?.channel ?? UNKNOWN_CHANNEL;
  const medium = mediumLabel(acquisition?.medium);

  return (
    <Card>
      <CardHeader icon={Compass} title="جه منين" description="أول مكان عرف منه الموقع، قبل ما يعمل الحساب." />
      <CardBody className="pt-4">
        {isLoading ? (
          <Skeleton className="h-28" />
        ) : (
          <>
            <div className="flex items-center gap-3.5">
              <ChannelIcon channel={channel} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-lg font-bold text-ink">
                  <bdi>{sourceName(acquisition)}</bdi>
                </p>
                <p className="text-sm text-ink-soft">{medium ?? (acquisition ? 'من غير تفاصيل أكتر' : CHANNEL_META[channel].hint)}</p>
              </div>
            </div>
            {acquisition && CHANNEL_META[channel].hint && (
              <p className="mt-3 rounded-xl bg-cream-100 px-3 py-2 text-xs leading-relaxed text-ink-soft">{CHANNEL_META[channel].hint}</p>
            )}
            {acquisition && (
              <div className="mt-3 divide-y divide-line">
                {acquisition.via && <InfoRow label="عرفنا إزاي">{SOURCE_EVIDENCE[acquisition.via]}</InfoRow>}
                {acquisition.campaign && (
                  <InfoRow label="الحملة">
                    <bdi>{acquisition.campaign}</bdi>
                  </InfoRow>
                )}
                {acquisition.referrer && channel !== 'referral' && (
                  <InfoRow label="الصفحة اللي جه منها">
                    <Ltr>{acquisition.referrer}</Ltr>
                  </InfoRow>
                )}
                {acquisition.landing && (
                  <InfoRow label="أول صفحة فتحها">{PAGES[acquisition.landing] ?? <Ltr>{acquisition.landing}</Ltr>}</InfoRow>
                )}
                <InfoRow label="أول مرة فتح الموقع">{formatDateTime(acquisition.firstSeenAt)}</InfoRow>
                <InfoRow label="عمل الحساب">{signupDelay(acquisition.firstSeenAt, createdAt)}</InfoRow>
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
