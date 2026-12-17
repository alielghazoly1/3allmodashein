import { useState } from 'react';
import { MessageSquareText, PencilLine } from 'lucide-react';
import { LINKS, PERMISSIONS as P, canTeamEditRequest, formatCount, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader, CopyButton, OrderRequestView, RemoteImage } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { EditRequestDialog } from '../request/EditRequestDialog';
import { RequestEdits } from '../request/RequestEdits';
import { OrderLinks } from './OrderLinks';

/** The customer's photos, numbered — a tap opens them. */
function RequestPhotos({ images, onViewImages }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-ink-soft">صور العميل ({images.length})</p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5" aria-label="الصور المرفقة">
        {images.map((image, index) => (
          <li key={image.thumbUrl} className="min-w-0">
            <button
              type="button"
              onClick={() => onViewImages(images, index)}
              className="group relative block aspect-square w-full overflow-hidden rounded-2xl bg-cream-200 ring-1 ring-line"
              aria-label={`عرض الصورة ${index + 1}`}
            >
              <RemoteImage src={image.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
              <span className="absolute start-1 top-1 grid h-5 min-w-5 place-items-center rounded-md bg-ink/65 px-1 text-[11px] font-bold text-white tabular-nums backdrop-blur">
                {index + 1}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * What the customer asked for, in the order it is worked on: their SHEIN links on top — the bag first, to open in
 * SHEIN or copy — then their photos, then what they wrote (only SHEIN links clickable) and their voice note.
 * The same in the order's page and in «عرض» (picking orders for a GSH). Orders sent before the free text box: links, notes.
 */
export function RequestContent({ order, onViewImages, hidePhotos = false }) {
  const { request } = order;
  if (!request) {
    return (
      <div className="space-y-4">
        <OrderLinks links={order.links} />
        {order.note && <p className="leading-relaxed whitespace-pre-line wrap-anywhere text-ink-soft">{order.note}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <OrderLinks links={order.links} />
      {!hidePhotos && request.images.length > 0 && <RequestPhotos images={request.images} onViewImages={onViewImages} />}
      <OrderRequestView request={{ ...request, images: [] }} />
    </div>
  );
}

/**
 * What the customer wrote and sent with the order — their links, photos, text and voice note (RequestContent).
 * The whole team sees it; the receipt stays with finance. «مسؤول التسعير» prices the order from it. Whoever was given
 * orders:edit changes it until the order is sorted; what was changed is shown on top.
 */
export function RequestCard({ order, onViewImages, hidePhotos }) {
  const { request } = order;
  const { can } = usePermissions();
  const [editing, setEditing] = useState(false);
  const canEdit = can(P.ORDERS_EDIT) && canTeamEditRequest(order.status);
  const description =
    order.links.length > 0
      ? `فيه ${formatCount(order.links.length, LINKS)} من شي إن — للفتح والنسخ.`
      : 'مفيش لينكات شي إن في الطلب ده — المطلوب في الكلام والصور والفويس.';

  return (
    <Card>
      <CardHeader
        icon={MessageSquareText}
        title="طلب العميل"
        description={description}
        action={
          <div className="flex items-center gap-2">
            {request?.text && <CopyButton value={request.text} label="نسخ كلام العميل" className="size-10 bg-white ring-1 ring-line" />}
            {canEdit && (
              <Button size="sm" variant="secondary" icon={PencilLine} onClick={() => setEditing(true)}>
                تعديل
              </Button>
            )}
          </div>
        }
      />
      <CardBody className="space-y-4">
        {order.requestEditedAt && (
          <p
            className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200"
            title={formatDateTime(order.requestEditedAt)}
          >
            <PencilLine className="size-3.5" aria-hidden /> العميل عدّل الطلب {formatRelative(order.requestEditedAt)}
          </p>
        )}
        <RequestEdits order={order} onViewImages={onViewImages} />
        <RequestContent order={order} onViewImages={onViewImages} hidePhotos={hidePhotos} />
      </CardBody>
      {editing && <EditRequestDialog order={order} onClose={() => setEditing(false)} />}
    </Card>
  );
}
