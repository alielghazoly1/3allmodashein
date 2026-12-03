import { Link } from 'react-router';
import { ArrowLeft, UserRound } from 'lucide-react';
import { BRAND, PERMISSIONS as P, formatPhone, toLocalPhone, whatsappLink } from '@3allmoda/shared';
import { Avatar, Button, Card, CardBody, CardHeader, CopyButton, Ltr, WhatsAppIcon } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';

export function CustomerCard({ customer, orderCode }) {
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
            <p className="truncate font-bold">{customer.name}</p>
            <p className="text-sm text-ink-soft">
              <Ltr>{formatPhone(customer.phone)}</Ltr>
            </p>
          </div>
          <CopyButton value={toLocalPhone(customer.phone)} label="نسخ الرقم" />
        </div>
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
