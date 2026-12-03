import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ChevronLeft, Pencil, Power, UserPlus } from 'lucide-react';
import { ROLE_META, formatNumber, formatRelative } from '@3allmoda/shared';
import { Avatar, Button, Card, Ltr, PageHeader, Skeleton, cn, notifyError, useDocumentTitle } from '@3allmoda/ui';
import { useGetTeamQuery, useUpdateMemberMutation } from '../teamApi';
import { MemberDialog } from '../components/MemberDialog';
import { useAuth } from '../../auth/useAuth';

export default function TeamPage() {
  useDocumentTitle('الفريق والصلاحيات');
  const { user } = useAuth();
  const { data: team, isLoading } = useGetTeamQuery();
  const [updateMember] = useUpdateMemberMutation();
  const [dialog, setDialog] = useState(null); // { member } | { member: null } for "add"

  const toggleActive = async (member) => {
    try {
      await updateMember({ id: member.id, isActive: !member.isActive }).unwrap();
      toast.success(member.isActive ? `تم إيقاف حساب ${member.name}` : `تم تفعيل حساب ${member.name}`);
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <>
      <PageHeader
        title="الفريق والصلاحيات"
        description="ضيف أعضاء الفريق وحدد دور كل واحد. دوس على أي عضو تشوف عمل إيه النهارده: كام عملية، على أنهي طلبات، وإمتى."
        actions={
          <Button icon={UserPlus} onClick={() => setDialog({ member: null })}>
            إضافة عضو
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-40 rounded-3xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {team.map((member) => {
            const isSelf = member.id === user.id;
            return (
              <Card key={member.id} className={cn('flex flex-col p-5', !member.isActive && 'opacity-70')}>
                <div className="flex items-start gap-3">
                  <Link to={`/team/${member.id}`} className="group flex min-w-0 flex-1 items-start gap-3">
                    <Avatar name={member.name} className="size-12" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold transition group-hover:text-blush-700">
                        {member.name} {isSelf && <span className="text-xs font-semibold text-blush-700">(أنت)</span>}
                      </p>
                      <p className="text-sm text-ink-muted">
                        <Ltr>@{member.username}</Ltr>
                      </p>
                    </div>
                  </Link>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-xs font-semibold',
                      member.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700',
                    )}
                  >
                    {member.isActive ? 'نشط' : 'موقوف'}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {member.roles.map((role) => (
                    <span key={role} className="rounded-full bg-gold-50 px-2.5 py-1 text-xs font-semibold text-gold-800 ring-1 ring-gold-200/70">
                      {ROLE_META[role]?.label}
                    </span>
                  ))}
                </div>

                {/* today's work — opens everything this member did */}
                <Link
                  to={`/team/${member.id}`}
                  className="group mt-4 flex items-center gap-3 rounded-2xl bg-cream-100/70 px-3.5 py-3 ring-1 ring-line transition hover:bg-blush-50/60 hover:ring-blush-200"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink-muted">النهارده</p>
                    <p className="mt-0.5 text-sm text-ink-soft">
                      <b className="text-lg text-ink">{formatNumber(member.today?.actions ?? 0)}</b> عملية · <b className="text-ink">{formatNumber(member.today?.orders ?? 0)}</b> طلب
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-blush-700">
                    التفاصيل
                    <ChevronLeft className="size-4 transition group-hover:-translate-x-0.5" aria-hidden />
                  </span>
                </Link>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-ink-muted">
                  <span>آخر دخول: {member.lastLoginAt ? formatRelative(member.lastLoginAt) : 'لسه مدخلش'}</span>
                  <span>
                    {member.actionsCount ? `${formatNumber(member.actionsCount)} عملية من الأول` : 'مفيش عمليات لسه'}
                    {member.lastActionAt && ` · آخرها ${formatRelative(member.lastActionAt)}`}
                  </span>
                </div>

                <div className="mt-4 flex gap-2 border-t border-line pt-4">
                  <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setDialog({ member })} className="flex-1">
                    تعديل
                  </Button>
                  {!isSelf && (
                    <Button
                      size="sm"
                      variant={member.isActive ? 'danger-soft' : 'success'}
                      icon={Power}
                      onClick={() => toggleActive(member)}
                      className="flex-1"
                    >
                      {member.isActive ? 'إيقاف' : 'تفعيل'}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <MemberDialog
        key={dialog?.member?.id ?? 'new'}
        member={dialog?.member ?? null}
        open={Boolean(dialog)}
        onClose={() => setDialog(null)}
        isSelf={dialog?.member?.id === user.id}
      />
    </>
  );
}
