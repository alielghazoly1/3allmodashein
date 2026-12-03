import { Link } from 'react-router';
import { MessageCirclePlus, MessageSquareText } from 'lucide-react';
import { whatsappLink } from '@3allmoda/shared';
import { Button, Card, InstagramIcon, WhatsAppIcon, cn } from '@3allmoda/ui';
import { useAppConfig } from '../../config/configApi';
import { useAuth } from '../../auth/useAuth';

/** WhatsApp button to the customer-service number (hidden if no number is configured). */
export function WhatsAppSupportButton({ message, children = 'واتساب خدمة العملاء', ...props }) {
  const { support } = useAppConfig();
  if (!support.whatsapp) return null;
  return (
    <Button as="a" href={whatsappLink(support.whatsapp, message)} target="_blank" rel="noopener noreferrer" variant="whatsapp" icon={WhatsAppIcon} {...props}>
      {children}
    </Button>
  );
}

/** Buttons shown under an error: open a support conversation (with the reference) or WhatsApp. */
export function ErrorSupportActions({ details, orderId }) {
  const { isAuthenticated } = useAuth();
  const reference = details.requestId ? ` (رقم المرجع: ${details.requestId})` : '';
  const params = new URLSearchParams({ topic: 'website', ...(orderId && { order: orderId }), ...(details.requestId && { ref: details.requestId }) });

  return (
    <>
      {isAuthenticated && (
        <Button as={Link} to={`/support/new?${params}`} size="sm" variant="secondary" icon={MessageSquareText}>
          كلّم الدعم
        </Button>
      )}
      <WhatsAppSupportButton size="sm" message={`أهلاً، واجهتني مشكلة في الموقع: ${details.message}${reference}`} />
    </>
  );
}

/** Small "need help?" line for guests (login / register). */
export function GuestHelp({ className }) {
  const { support } = useAppConfig();
  return (
    <p className={cn('text-center text-xs leading-relaxed text-ink-muted', className)}>
      عندك مشكلة في الدخول أو التسجيل؟{' '}
      {support.whatsapp ? (
        <a href={whatsappLink(support.whatsapp, 'أهلاً، عندي مشكلة في الدخول/التسجيل في الموقع')} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-700 hover:underline">
          كلّمنا على واتساب
        </a>
      ) : (
        <a href={support.instagram} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink-soft hover:underline">
          ابعتلنا على إنستجرام
        </a>
      )}
    </p>
  );
}

/** The ways to reach the team, as cards. */
export function ContactOptions({ orderId }) {
  const { support } = useAppConfig();
  const newMessage = `/support/new${orderId ? `?order=${orderId}` : ''}`;

  const option = 'flex items-center gap-3 rounded-3xl border border-line/80 bg-white p-4 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift';
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Link to={newMessage} className={option}>
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-blush-50 text-blush-600 ring-1 ring-blush-100">
          <MessageCirclePlus className="size-5" />
        </span>
        <span>
          <span className="block font-bold">ابعت رسالة</span>
          <span className="block text-xs text-ink-muted">الرد بيوصلك هنا في الموقع</span>
        </span>
      </Link>
      {support.whatsapp && (
        <a href={whatsappLink(support.whatsapp, 'أهلاً، محتاج مساعدة')} target="_blank" rel="noopener noreferrer" className={option}>
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-[#25D366] ring-1 ring-emerald-100">
            <WhatsAppIcon className="size-5" />
          </span>
          <span>
            <span className="block font-bold">واتساب</span>
            <span className="block text-xs text-ink-muted">كلّم خدمة العملاء مباشرة</span>
          </span>
        </a>
      )}
      <a href={support.instagram} target="_blank" rel="noopener noreferrer" className={option}>
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gold-50 text-gold-700 ring-1 ring-gold-100">
          <InstagramIcon className="size-5" />
        </span>
        <span>
          <span className="block font-bold">إنستجرام</span>
          <span className="block text-xs text-ink-muted">ابعتلنا رسالة على الصفحة</span>
        </span>
      </a>
    </div>
  );
}

/** "Need help with this order?" card on the order page. */
export function OrderHelpCard({ order }) {
  return (
    <Card className="bg-ink p-5 text-cream-50">
      <p className="font-bold">محتاج مساعدة في الطلب ده؟</p>
      <p className="mt-1 text-sm text-cream-50/70">ابعتلنا وهنرد عليك بسرعة — رقم الطلب هيوصلنا تلقائياً.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button as={Link} to={`/support/new?topic=order&order=${order.id}`} size="sm" variant="secondary" icon={MessageSquareText}>
          ابعت رسالة
        </Button>
        <WhatsAppSupportButton size="sm" message={`أهلاً، بخصوص طلب رقم ${order.code}`}>
          واتساب
        </WhatsAppSupportButton>
      </div>
    </Card>
  );
}
