import { Link } from 'react-router';
import { ArrowLeft, Check, ClipboardCopy, MapPin, PencilLine, UserRound } from 'lucide-react';
import { BRAND, PERMISSIONS as P, addressPlace, formatDateTime, formatPhone, formatRelative, toLocalPhone, whatsappLink } from '@3allmoda/shared';
import { Avatar, Button, Card, CardBody, CardHeader, CopyButton, Ltr, WhatsAppIcon, useClipboard } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { shippingText } from '../../shipping/shippingText';

/** Where the order goes — each part copied on its own, or everything at once for the courier. */
function ShippingAddress({ order }) {
  const { copy, copied } = useClipboard();
  const { address } = order;
  if (!address) return <p className="mt-4 rounded-2xl bg-cream-100 px-3 py-2.5 text-sm text-ink-muted">الطلب ده اتبعت قبل ما نطلب عنوان الشحن.</p>;

  return (
    <div className="mt-4 rounded-2xl border border-line bg-cream-50/60 p-3">
      <p className="mb-2 flex flex-wrap items-center gap-1.5 text-xs font-bold text-ink-muted">
        <MapPin className="size-3.5" aria-hidden /> عنوان الشحن
        {order.addressEditedAt && (
          <span
            className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800 ring-1 ring-amber-200"
            title={formatDateTime(order.addressEditedAt)}
          >
            <PencilLine className="size-3" aria-hidden /> العميل غيّره {formatRelative(order.addressEditedAt)}
          </span>
        )}
      </p>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-bold text-ink">{addressPlace(address)}</p>
          <p className="text-sm leading-relaxed whitespace-pre-line text-ink-soft wrap-anywhere">{address.details}</p>
        </div>
        <CopyButton value={`${addressPlace(address)}\n${address.details}`} label="نسخ العنوان" />
      </div>
      <Button size="sm" variant="secondary" icon={copied ? Check : ClipboardCopy} onClick={() => copy(shippingText(order))} className="mt-3" fullWidth>
        {copied ? 'اتنسخت بيانات الشحن' : 'نسخ بيانات الشحن كلها (الاسم، الرقم، العنوان)'}
      </Button>
    </div>
  );
}

/** The customer of an order (with where it ships), or of a conversation (`customer` + the code of its order). */
export function CustomerCard({ order, customer = order?.customer, orderCode = order?.code }) {
  const { can } = usePermissions();
  const about = orderCode ? ` بخصوص طلبك رقم ${orderCode}` : '';
  const message = `أهلاً ${customer.name.split(' ')[0]} 👋\nمعاك فريق ${BRAND.name}${about}.`;

  return (
    <Card>
      <CardHeader
        icon={UserRound}
        title="العميل"
        action={
          can(P.CUSTOMERS_READ) && (
            <Button as={Link} to={`/customers/${customer.id}`} size="sm" variant="ghost" iconEnd={ArrowLeft}>
              الملف
            </Button>
          )
        }
      />
      <CardBody>
        <div className="flex items-center gap-3">
          <Avatar name={customer.name} className="size-12" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 font-bold">
              <span className="truncate">{customer.name}</span>
              <CopyButton value={customer.name} label="نسخ الاسم" />
            </p>
            <p className="text-sm text-ink-soft">
              <Ltr>{formatPhone(customer.phone)}</Ltr>
            </p>
          </div>
          <CopyButton value={toLocalPhone(customer.phone)} label="نسخ الرقم" />
        </div>
        {order && <ShippingAddress order={order} />}
        <Button
          as="a"
          href={whatsappLink(customer.phone, message)}
          target="_blank"
          rel="noopener noreferrer"
          variant="whatsapp"
          icon={WhatsAppIcon}
          fullWidth
          className="mt-4"
        >
          كلّم العميل على واتساب
        </Button>
      </CardBody>
    </Card>
  );
}
