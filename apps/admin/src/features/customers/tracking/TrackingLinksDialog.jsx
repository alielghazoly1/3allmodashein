import { useId, useState } from 'react';
import { Link2 } from 'lucide-react';
import { CHANNEL_META, MEDIUM_LABELS, TRACKING_LINKS, trackingLink } from '@3allmoda/shared';
import { CopyButton, Field, Input, Modal, inputClass } from '@3allmoda/ui';
import { ChannelIcon } from './ChannelIcon';

/** The customer site (the dashboard lives on the same domain under /admin). */
const SITE_URL = import.meta.env.VITE_CLIENT_URL || (import.meta.env.DEV ? 'http://localhost:5173' : window.location.origin);

const SOURCES = ['whatsapp', 'instagram', 'facebook', 'tiktok', 'snapchat', 'telegram', 'youtube', 'messenger', 'x', 'threads', 'google', 'email'];
const OTHER = 'other';
const PLACES = ['bio', 'story', 'post', 'reel', 'status', 'chat', 'group', 'dm', 'live', 'comment', 'qr', 'ad'];

function LinkRow({ channel, title, url }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-line/80 bg-white p-3">
      <ChannelIcon channel={channel} size="md" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">{title}</p>
        <p className="truncate text-xs text-ink-muted" dir="ltr">
          {url}
        </p>
      </div>
      <CopyButton value={url} label={`نسخ لينك ${title}`} />
    </li>
  );
}

/** Your own link: any app or a name (an influencer, a page…), where exactly, and a campaign name. */
function CustomLink() {
  const id = useId();
  const [link, setLink] = useState({ source: 'instagram', name: '', medium: '', campaign: '' });
  const set = (patch) => setLink((current) => ({ ...current, ...patch }));
  const source = link.source === OTHER ? link.name.trim().slice(0, 40) : link.source;
  const url = source ? trackingLink(SITE_URL, { channel: source, medium: link.medium, campaign: link.campaign }) : null;

  return (
    <div className="space-y-3 rounded-2xl bg-cream-100 p-4">
      <p className="text-sm font-bold text-ink">اعمل لينك مخصوص</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="المصدر" htmlFor={`${id}-source`}>
          <select id={`${id}-source`} value={link.source} onChange={(event) => set({ source: event.target.value })} className={inputClass(false)}>
            {SOURCES.map((channel) => (
              <option key={channel} value={channel}>
                {CHANNEL_META[channel].label}
              </option>
            ))}
            <option value={OTHER}>اسم تاني (إنفلونسر، صفحة…)</option>
          </select>
        </Field>
        <Field label="فين بالظبط" htmlFor={`${id}-medium`} optional>
          <select id={`${id}-medium`} value={link.medium} onChange={(event) => set({ medium: event.target.value })} className={inputClass(false)}>
            <option value="">—</option>
            {PLACES.map((medium) => (
              <option key={medium} value={medium}>
                {MEDIUM_LABELS[medium]}
              </option>
            ))}
          </select>
        </Field>
        {link.source === OTHER && (
          <Field label="الاسم" htmlFor={`${id}-name`} hint="بالإنجليزي أحسن، زي mona_style">
            <Input id={`${id}-name`} value={link.name} onChange={(event) => set({ name: event.target.value })} maxLength={40} dir="ltr" />
          </Field>
        )}
        <Field label="اسم الحملة" htmlFor={`${id}-campaign`} optional>
          <Input
            id={`${id}-campaign`}
            value={link.campaign}
            onChange={(event) => set({ campaign: event.target.value })}
            maxLength={80}
            placeholder="عرض العيد"
          />
        </Field>
      </div>
      {url && (
        <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-2.5 ps-3.5">
          <p className="min-w-0 flex-1 truncate text-sm font-medium text-ink" dir="ltr">
            {url}
          </p>
          <CopyButton value={url} label="نسخ اللينك" />
        </div>
      )}
    </div>
  );
}

/**
 * «لينكات التتبع»: a link per place the shop is shared. Whoever opens the site from one of them and signs up shows
 * up as coming from exactly there — even from WhatsApp, which usually doesn't say where a visitor came from.
 */
export function TrackingLinksDialog({ open, onClose }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={Link2}
      size="lg"
      title="لينكات التتبع"
      description="حط كل لينك في مكانه (البايو، الستوري، الحالة…). أي حد يفتح الموقع منه ويعمل حساب هيظهر عندك إنه جه من المكان ده بالظبط."
    >
      <ul className="space-y-2">
        {TRACKING_LINKS.map((preset) => (
          <LinkRow key={`${preset.channel}-${preset.medium}`} channel={preset.channel} title={preset.title} url={trackingLink(SITE_URL, preset)} />
        ))}
      </ul>
      <div className="mt-4">
        <CustomLink />
      </div>
    </Modal>
  );
}
