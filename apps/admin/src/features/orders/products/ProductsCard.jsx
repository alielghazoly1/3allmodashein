import { useState } from 'react';
import { Check, Copy, ExternalLink, Info, Link2, PackageOpen, PencilLine, Sparkles } from 'lucide-react';
import { ORDER_STATUS, canEditProducts, describeSheinLink, formatDateTime, formatRelative } from '@3allmoda/shared';
import { Avatar, Button, Card, CardBody, CardHeader, CopyButton, RemoteImage, useClipboard } from '@3allmoda/ui';
import { usePermissions } from '../../auth/useAuth';
import { ProductsEditorDialog } from './ProductsEditorDialog';

/** One product as the team prepared it: its link, how many, the note, the photos. */
function ProductRow({ product, number, onViewImages }) {
  const info = product.link ? describeSheinLink(product.link) : null;
  return (
    <li className="rounded-2xl border border-line bg-cream-50/50 p-3">
      <div className="flex items-start gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet-50 text-xs font-bold text-violet-700 tabular-nums">{number}</span>
        <div className="min-w-0 flex-1">
          {info ? (
            <a
              href={product.link}
              target="_blank"
              rel="noopener noreferrer nofollow"
              dir="ltr"
              title={product.link}
              className="block truncate text-start text-sm font-semibold text-ink hover:text-blush-700"
            >
              {info.title ?? info.host}
            </a>
          ) : (
            <p className="text-sm font-semibold text-ink-soft">{product.images.length ? 'منتج بالصورة' : 'منتج بالوصف'}</p>
          )}
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
            {info?.goodsId && (
              <span dir="ltr" className="tabular-nums">
                #{info.goodsId}
              </span>
            )}
            {product.by && (
              <span title={product.at ? formatDateTime(product.at) : undefined}>
                ضافه {product.by}
                {product.at && ` · ${formatRelative(product.at)}`}
              </span>
            )}
          </p>
          {product.note && <p className="mt-1.5 text-sm leading-relaxed font-semibold whitespace-pre-line text-ink wrap-anywhere">{product.note}</p>}
          {product.images.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-2" aria-label={`صور المنتج ${number}`}>
              {product.images.map((image, index) => (
                <li key={image.id ?? image.thumbUrl}>
                  <button
                    type="button"
                    onClick={() => onViewImages(product.images, index)}
                    className="group block size-16 overflow-hidden rounded-xl bg-cream-200 ring-1 ring-line sm:size-20"
                    aria-label={`عرض صورة ${index + 1} للمنتج ${number}`}
                  >
                    <RemoteImage src={image.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {product.qty > 1 && (
            <span dir="ltr" className="rounded-full bg-gold-50 px-2 py-0.5 text-xs font-extrabold text-gold-800 ring-1 ring-gold-200" title="الكمية">
              ×{product.qty}
            </span>
          )}
          {info && (
            <>
              <a
                href={product.link}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="grid size-8 place-items-center rounded-lg text-ink-muted transition hover:bg-blush-50 hover:text-ink"
                aria-label={`فتح المنتج ${number}`}
                title="فتح المنتج"
              >
                <ExternalLink className="size-4" />
              </a>
              <CopyButton value={product.link} label="نسخ لينك المنتج" />
            </>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * What to buy for this order, as the team prepared it (team only — the customer keeps seeing what they sent):
 * each product a SHEIN link, photos and/or a note. The payment reviewer and the GSH team prepare it.
 */
export function ProductsCard({ order, onViewImages }) {
  const { permissions } = usePermissions();
  const { copy, copied } = useClipboard();
  const [editor, setEditor] = useState(null); // { fromLinks }
  const { products } = order;
  const canEdit = canEditProducts(permissions) && order.status !== ORDER_STATUS.DELIVERED;
  const pieces = products.reduce((sum, product) => sum + (product.qty ?? 1), 0);
  const links = products.map((product) => product.link).filter(Boolean);

  return (
    <Card id="order-products" className="scroll-mt-28">
      <CardHeader
        icon={PackageOpen}
        title="منتجات الطلب"
        description={products.length ? `${products.length} منتج · ${pieces} قطعة — للفريق بس، والعميل مش بيشوفها` : 'لسه محدش جهّز المنتجات اللي هتتطلب للطلب ده.'}
        action={
          <div className="flex flex-wrap justify-end gap-2">
            {links.length > 0 && (
              <Button size="sm" variant="secondary" icon={copied ? Check : Copy} onClick={() => copy(links.join('\n'))}>
                {copied ? 'اتنسخت' : `نسخ اللينكات (${links.length})`}
              </Button>
            )}
            {canEdit && products.length > 0 && (
              <Button size="sm" variant="dark" icon={PencilLine} onClick={() => setEditor({ fromLinks: false })}>
                تعديل
              </Button>
            )}
          </div>
        }
      />
      <CardBody className="space-y-3">
        {order.productsLegacy && (
          <p className="flex gap-2.5 rounded-2xl bg-violet-50 px-4 py-3 text-sm leading-relaxed text-violet-900 ring-1 ring-violet-200/70">
            <Info className="mt-0.5 size-[18px] shrink-0 text-violet-600" aria-hidden />
            <span>دي المنتجات من التقسيم القديم للينكات — أول ما تعدّل وتحفظ هتتسجل كمنتجات عادية (وتقدر تضيف لها صور وملاحظات).</span>
          </p>
        )}

        {products.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-4 py-8 text-center">
            <PackageOpen className="size-8 text-ink-muted/70" aria-hidden />
            <p className="max-w-md text-sm text-ink-muted">
              اكتب كل منتج هيتطلب: لينكه من SHEIN، صوره، وملاحظة زي المقاس واللون — أي حاجة فيهم كفاية. ده بيسهّل الطلب من شين والفرز لما الباج توصل.
            </p>
            {canEdit && (
              <div className="flex flex-wrap justify-center gap-2">
                {order.links.length > 0 && (
                  <Button icon={Sparkles} onClick={() => setEditor({ fromLinks: true })}>
                    ابدأ من لينكات العميل ({order.links.length})
                  </Button>
                )}
                <Button variant={order.links.length ? 'secondary' : 'primary'} icon={Link2} onClick={() => setEditor({ fromLinks: false })}>
                  جهّز المنتجات
                </Button>
              </div>
            )}
          </div>
        ) : (
          <ol className="space-y-2">
            {products.map((product, index) => (
              <ProductRow key={product.id ?? `legacy-${index}`} product={product} number={index + 1} onViewImages={onViewImages} />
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
      </CardBody>

      {editor && <ProductsEditorDialog order={order} fromLinks={editor.fromLinks} onClose={() => setEditor(null)} />}
    </Card>
  );
}
