import { LogOut, UserRound } from 'lucide-react';
import { ROLE_META, formatDateTime } from '@3allmoda/shared';
import { Avatar, Button, Card, CardBody, CardHeader, ChangePasswordCard, InfoRow, Ltr, PageHeader, useDocumentTitle } from '@3allmoda/ui';
import { useAuth, useLogout } from '../auth/useAuth';
import { useChangePasswordMutation } from '../auth/authApi';

export default function AccountPage() {
  useDocumentTitle('حسابي');
  const { user } = useAuth();
  const { logout, isLoggingOut } = useLogout();
  const [changePassword] = useChangePasswordMutation();

  return (
    <>
      <PageHeader title="حسابي" description="بيانات حسابك في لوحة التحكم." />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card>
          <CardHeader icon={UserRound} title="بياناتي" />
          <CardBody>
            <div className="mb-4 flex items-center gap-3">
              <Avatar name={user.name} className="size-14 text-lg" />
              <div>
                <p className="text-lg font-bold">{user.name}</p>
                <p className="text-sm text-ink-muted">
                  <Ltr>@{user.username}</Ltr>
                </p>
              </div>
            </div>
            <div className="divide-y divide-line">
              <InfoRow label="الدور">{user.roles.map((role) => ROLE_META[role]?.label).join('، ')}</InfoRow>
              <InfoRow label="آخر دخول">{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : '—'}</InfoRow>
            </div>
            <Button variant="danger-soft" icon={LogOut} fullWidth className="mt-5" loading={isLoggingOut} onClick={logout}>
              تسجيل الخروج
            </Button>
          </CardBody>
        </Card>

        <ChangePasswordCard onSubmit={(values) => changePassword(values).unwrap()} />
      </div>
    </>
  );
}
