import { BadgeCheck, Check, Copy, ExternalLink, ImageIcon, Info, PackageOpen, Split, StickyNote, TriangleAlert, Undo2 } from 'lucide-react';
import { PIECES, PRODUCTS, describeSheinLink, formatCount, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Avatar, Button, Card, CardBody, CopyButton, RemoteImage, cn, useClipboard } from '@3allmoda/ui';
import { useCanSplitProducts } from './useCanSplitProducts';
import { useSplitConfirmation } from './useSplitConfirmation';
import { PricingForm } from '../payment/PricingForm';

const pieceCount = (products) => products.reduce((sum, product) => sum + (product.qty ?? 1), 0);

/** One product as a small card: its photo first (tap → all its photos), what it is, how many, the note. */
function ProductTile({ product, number, onViewImages }) {
  const info = product.link ? describeSheinLink(product.link) : null;
  // the customer's photo it was made from first, then the team's own photos
  const gallery = product.photo ? [product.photo, ...product.images] : product.images;
  const [cover, ...more] = gallery;
  const title = info ? (info.title ?? info.host) : gallery.length ? 'منتج بالصورة' : 'منتج بالوصف';

  return (
    <li className="flex min-w-0 gap-3 rounded-2xl border border-line/80 bg-white p-2.5">
      {cover ? (
        <button
          type="button"
          onClick={() => onViewImages(gallery, 0)}
          className="group relative size-[72px] shrink-0 overflow-hidden rounded-xl bg-cream-200 ring-1 ring-line"
          aria-label={`عرض صور المنتج ${number}`}
        >
          <RemoteImage src={cover.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
          {more.length > 0 && (
            <span className="absolute inset-x-1 bottom-1 rounded-md bg-ink/70 px-1 text-center text-[11px] font-bold text-white backdrop-blur" dir="ltr">
              +{more.length}
            </span>
          )}
        </button>
      ) : (
        <span className="grid size-[72px] shrink-0 place-items-center rounded-xl bg-cream-100 text-ink-muted ring-1 ring-line" aria-hidden>
          {info ? <PackageOpen className="size-6" /> : <StickyNote className="size-6" />}
        </span>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 grid h-5 min-w-5 shrink-0 place-items-center rounded-md bg-violet-50 px-1 text-[11px] font-bold text-violet-700 tabular-nums">{number}</span>
          {info ? (
            <a
              href={product.link}
              target="_blank"
              rel="noopener noreferrer nofollow"
              dir="ltr"
              title={product.link}
              className="min-w-0 flex-1 truncate text-start text-sm font-semibold text-ink hover:text-blush-700"
            >
              {title}
            </a>
          ) : (
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-soft">{title}</p>
          )}
          {product.qty > 1 && (
            <span dir="ltr" className="shrink-0 rounded-full bg-gold-50 px-1.5 text-xs font-extrabold text-gold-800 ring-1 ring-gold-200" title="الكمية">
              ×{product.qty}
            </span>
          )}
        </div>
        {product.note && <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed font-semibold whitespace-pre-line text-ink wrap-anywhere">{product.note}</p>}
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-muted">
          {info?.goodsId && (
            <span dir="ltr" className="tabular-nums">
              #{info.goodsId}
            </span>
          )}
          {gallery.length > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <ImageIcon className="size-3" aria-hidden /> {gallery.length}
            </span>
          )}
          {product.photo && <span className="font-semibold text-emerald-700">· من صور العميل</span>}
          {product.by && <span className="min-w-0 truncate">· {product.by}</span>}
          {info && (
            <span className="ms-auto flex shrink-0 items-center">
              <a
                href={product.link}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="grid size-7 place-items-center rounded-lg transition hover:bg-blush-50 hover:text-ink"
                aria-label={`فتح المنتج ${number}`}
                title="فتح المنتج"
              >
                <ExternalLink className="size-3.5" />
              </a>
              <CopyButton value={product.link} label={`نسخ لينك المنتج ${number}`} className="size-7" />
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * «تأكيد التقسيم» under the list — its own step, apart from confirming the money: who confirmed it and when, a
 * warning when the list was saved again after, or the button for whoever splits.
 */
function SplitConfirmation({ order }) {
  const split = useSplitConfirmation(order);
  const confirmed = order.split;
  if (!confirmed && !split.canConfirm) return null;

  if (confirmed && !confirmed.edited) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-emerald-50 px-3 py-2.5 text-sm ring-1 ring-emerald-200">
        <BadgeCheck className="size-4 shrink-0 text-emerald-600" aria-hidden />
        <span className="font-bold text-emerald-900" title={formatDateTime(confirmed.at)}>
          التقسيم متأكد · {confirmed.by ?? 'عضو اتشال'}
          <span className="font-normal text-emerald-800/70"> · {formatRelative(confirmed.at)}</span>
        </span>
        {split.canConfirm && (
          <Button size="sm" variant="ghost" icon={Undo2} loading={split.busy} onClick={split.undo} className="ms-auto">
            إلغاء التأكيد
          </Button>
        )}
      </div>
    );
  }

  if (!split.priced) {
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-cream-50 px-3 py-2.5 text-sm font-semibold text-ink-soft ring-1 ring-line">
        <Split className="size-4 shrink-0 text-ink-muted" aria-hidden /> اكتب سعر الأوردر وسعر الريال فوق واحفظ، وبعدين أكّد التقسيم.
      </p>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2.5 text-sm ring-1',
        confirmed ? 'bg-amber-50 ring-amber-200' : 'bg-cream-50 ring-line',
      )}
    >
      {confirmed ? <TriangleAlert className="size-4 shrink-0 text-amber-600" aria-hidden /> : <Split className="size-4 shrink-0 text-ink-muted" aria-hidden />}
      <span className={cn('min-w-0 flex-1 font-semibold', confirmed ? 'text-amber-900' : 'text-ink-soft')}>
        {confirmed ? `المنتجات اتعدّلت بعد ما ${confirmed.by ?? 'عضو'} أكّد التقسيم — راجعها وأكّد تاني` : 'راجعت المنتجات مع طلب العميل؟ أكّد التقسيم عشان تبقى جاهزة تتطلب.'}
      </span>
      <Button size="sm" variant="success" icon={BadgeCheck} loading={split.confirming} onClick={split.confirm}>
        تأكيد التقسيم
      </Button>
    </div>
  );
}

/**
 * What to buy for this order, as the team split it (team only — the customer keeps seeing what they sent): each
 * product a SHEIN link, photos and/or a note. Opened for editing from «تقسيم المنتجات» (`onEdit`).
 */
export function ProductsCard({ order, onViewImages, onEdit }) {
  const canSplit = useCanSplitProducts(order);
  const { copy, copied } = useClipboard();
  const { products } = order;
  const links = products.map((product) => product.link).filter(Boolean);

  return (
    <Card id="order-products" className="scroll-mt-28">
      <div className="flex items-center gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-blush-50 text-blush-600 ring-1 ring-blush-100" aria-hidden>
          <PackageOpen className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-ink sm:text-lg">منتجات الطلب</h2>
          <p className="text-xs text-ink-muted sm:text-sm">
            {products.length ? (
              <>
                <b className="text-ink-soft">{formatCount(products.length, PRODUCTS)}</b> · {formatCount(pieceCount(products), PIECES)} · للفريق بس
              </>
            ) : (
              'لسه الطلب متقسمش لمنتجات'
            )}
          </p>
        </div>
        {links.length > 0 && (
          <Button
            size="icon"
            variant="ghost"
            icon={copied ? Check : Copy}
            onClick={() => copy(links.join('\n'))}
            aria-label={copied ? 'اتنسخت اللينكات' : `نسخ لينكات المنتجات (${links.length})`}
            title={`نسخ لينكات المنتجات (${links.length})`}
          />
        )}
        {canSplit && products.length > 0 && (
          <Button size="sm" variant="dark" icon={Split} onClick={onEdit}>
            <span className="hidden sm:inline">تعديل التقسيم</span>
            <span className="sm:hidden">تعديل</span>
          </Button>
        )}
      </div>

      <CardBody className="space-y-3 pt-4">
        {order.productsLegacy && (
          <p className="flex gap-2 rounded-2xl bg-violet-50 px-3 py-2.5 text-xs leading-relaxed text-violet-900 ring-1 ring-violet-200/70">
            <Info className="mt-0.5 size-4 shrink-0 text-violet-600" aria-hidden />
            <span>دي المنتجات من التقسيم القديم للينكات — أول ما تعدّل وتحفظ هتتسجل كمنتجات عادية.</span>
          </p>
        )}

        {products.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-4 py-7 text-center">
            <p className="max-w-md text-sm text-ink-muted">
              قسّم طلب العميل لمنتجات: كل منتج لينكه من SHEIN وصوره وملاحظة زي المقاس — أي حاجة فيهم كفاية. ده بيسهّل الطلب من شين والفرز لما الباج توصل.
            </p>
            {canSplit && (
              <Button icon={Split} onClick={onEdit}>
                تقسيم المنتجات
              </Button>
            )}
          </div>
        ) : (
          <ol className={cn('grid grid-cols-1 gap-2', products.length > 1 && 'lg:grid-cols-2')}>
            {products.map((product, index) => (
              <ProductTile key={product.id ?? `legacy-${index}`} product={product} number={index + 1} onViewImages={onViewImages} />
            ))}
          </ol>
        )}

        {order.productsBy && (
          <p className="flex items-center gap-1.5 text-xs text-ink-muted" title={order.productsAt ? formatDateTime(order.productsAt) : undefined}>
            <Avatar name={order.productsBy} className="size-5 text-[9px] ring-0" />
            آخر تعديل بواسطة {order.productsBy}
            {order.productsAt && ` · ${formatRelative(order.productsAt)}`}
          </p>
        )}

        {/* the splitter's job, after the list: price the order, then confirm the split */}
        {canSplit && order.payment && products.length > 0 && <PricingForm order={order} />}
        {products.length > 0 && !order.productsLegacy && <SplitConfirmation order={order} />}
      </CardBody>
    </Card>
  );
}
