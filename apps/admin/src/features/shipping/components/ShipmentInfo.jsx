import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Hash, PencilLine, StickyNote, X } from 'lucide-react';
import { Button, CopyButton, cn, inputClass, notifyError } from '@3allmoda/ui';
import { useUpdateShipmentMutation } from '../../orders/ordersApi';

/**
 * The shipping team's own reference of one shipment — the courier's number, a note to come back to (team only, the
 * customer never sees it). Shown as text, edited in place.
 *   canEdit — the shipping team
 */
export function ShipmentInfo({ order, canEdit, className }) {
  const { reference = '', note = '' } = order.shipment ?? {};
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ reference, note });
  const [updateShipment, { isLoading }] = useUpdateShipmentMutation();

  const open = () => {
    setDraft({ reference, note });
    setEditing(true);
  };

  const save = async (event) => {
    event.preventDefault();
    try {
      await updateShipment({ id: order.id, reference: draft.reference.trim(), note: draft.note.trim() }).unwrap();
      toast.success(`اتحفظ رقم شحنة طلب ${order.code}`);
      setEditing(false);
    } catch (err) {
      notifyError(err);
    }
  };

  if (editing) {
    return (
      <form onSubmit={save} className={cn('space-y-2 rounded-2xl bg-cream-50 p-2.5 ring-1 ring-line', className)}>
        <input
          dir="ltr"
          value={draft.reference}
          onChange={(event) => setDraft((current) => ({ ...current, reference: event.target.value }))}
          maxLength={100}
          placeholder="رقم الشحنة من شركة الشحن (اختياري)"
          aria-label={`رقم شحنة طلب ${order.code}`}
          autoFocus
          className={cn(inputClass(false), 'h-10 text-start text-sm')}
        />
        <input
          value={draft.note}
          onChange={(event) => setDraft((current) => ({ ...current, note: event.target.value }))}
          maxLength={300}
          placeholder="ملاحظة للفريق (اختياري)"
          aria-label={`ملاحظة شحن طلب ${order.code}`}
          className={cn(inputClass(false), 'h-10 text-sm')}
        />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" icon={X} onClick={() => setEditing(false)}>
            إلغاء
          </Button>
          <Button size="sm" type="submit" icon={Check} loading={isLoading}>
            حفظ
          </Button>
        </div>
      </form>
    );
  }

  if (!reference && !note) {
    return canEdit ? (
      <button
        type="button"
        onClick={open}
        className={cn('inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold text-sky-700 transition hover:bg-sky-50', className)}
      >
        <Hash className="size-3.5" aria-hidden /> رقم شحنة أو ملاحظة
      </button>
    ) : null;
  }

  return (
    <div className={cn('flex items-start gap-2 rounded-2xl bg-sky-50/50 px-3 py-2 text-sm ring-1 ring-sky-100', className)}>
      <div className="min-w-0 flex-1 space-y-0.5">
        {reference && (
          <p className="flex items-center gap-1.5">
            <Hash className="size-3.5 shrink-0 text-sky-600" aria-hidden />
            <bdi dir="ltr" className="truncate font-mono font-bold">
              {reference}
            </bdi>
            <CopyButton value={reference} label="نسخ رقم الشحنة" className="size-7" />
          </p>
        )}
        {note && (
          <p className="flex items-start gap-1.5 text-ink-soft">
            <StickyNote className="mt-0.5 size-3.5 shrink-0 text-sky-600" aria-hidden />
            <span className="wrap-anywhere">{note}</span>
          </p>
        )}
      </div>
      {canEdit && (
        <Button size="icon-sm" variant="ghost" icon={PencilLine} onClick={open} aria-label={`تعديل رقم شحنة طلب ${order.code}`} title="تعديل" />
      )}
    </div>
  );
}
