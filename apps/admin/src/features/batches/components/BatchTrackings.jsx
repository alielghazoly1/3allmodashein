import { PencilLine, Plus, Radar, Trash2 } from 'lucide-react';
import { BATCH_STAGE, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader, CopyButton, cn } from '@3allmoda/ui';
import { TrackingDueBadge } from './BatchBadges';

/**
 * The bag's tracking numbers — one or several (a box each, or per leg of the way), each with who added it and when.
 * The tracking team adds, corrects or takes one off until the bag reaches our warehouse.
 *   canTrack — the member holds tracking:manage · onAdd() · onEdit(tracking) · onRemove(tracking)
 */
export function BatchTrackingsCard({ batch, canTrack, onAdd, onEdit, onRemove }) {
  const arrived = batch.stage === BATCH_STAGE.ARRIVED;
  const editable = canTrack && !arrived;
  const { trackings } = batch;

  return (
    <Card className={cn(!trackings.length && !arrived && 'border-sky-200')}>
      <CardHeader
        icon={Radar}
        title={trackings.length > 1 ? `التراك (${trackings.length})` : 'التراك'}
        action={
          editable ? (
            <Button size="sm" variant={trackings.length ? 'secondary' : 'dark'} icon={trackings.length ? Plus : Radar} onClick={onAdd}>
              {trackings.length ? 'رقم تراك تاني' : 'إضافة تراك'}
            </Button>
          ) : null
        }
      />
      <CardBody className="space-y-2 pt-4">
        {trackings.length ? (
          <ul className="space-y-2">
            {trackings.map((tracking) => (
              <li key={tracking.id ?? tracking.number} className="rounded-2xl bg-sky-50 px-3 py-2.5 ring-1 ring-sky-200/70">
                <div className="flex items-center gap-1">
                  <bdi dir="ltr" className="min-w-0 flex-1 truncate font-mono text-base font-extrabold text-sky-950">
                    {tracking.number}
                  </bdi>
                  <CopyButton value={tracking.number} label={`نسخ رقم التراك ${tracking.number}`} />
                  {editable && tracking.id && (
                    <>
                      <button
                        type="button"
                        onClick={() => onEdit(tracking)}
                        className="grid size-8 place-items-center rounded-lg text-ink-muted transition hover:bg-white hover:text-ink"
                        aria-label={`تعديل رقم التراك ${tracking.number}`}
                      >
                        <PencilLine className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemove(tracking)}
                        className="grid size-8 place-items-center rounded-lg text-ink-muted transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label={`شيل رقم التراك ${tracking.number}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </>
                  )}
                </div>
                {tracking.note && <p className="mt-1 text-sm whitespace-pre-line text-ink-soft wrap-anywhere">{tracking.note}</p>}
                <p className="mt-1 text-xs text-ink-muted" title={formatDateTime(tracking.at)}>
                  ضافه {tracking.by ?? 'عضو اتمسح'} · {formatRelative(tracking.at)}
                  {tracking.editedAt && (
                    <span title={formatDateTime(tracking.editedAt)}>
                      {' '}
                      · عدّله {tracking.editedBy ?? 'عضو اتمسح'} {formatRelative(tracking.editedAt)}
                    </span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-ink-muted">{arrived ? 'الباج وصلت من غير تراك متسجل.' : 'لسه مالهاش رقم تراك.'}</p>
            <TrackingDueBadge batch={batch} />
          </div>
        )}
      </CardBody>
    </Card>
  );
}
