import { useReducer, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ChevronDown, ClipboardPaste, ExternalLink, ImagePlus, Images, MessageSquareText, PackageOpen, PackagePlus, RotateCcw, Save, Trash2, TriangleAlert, X } from 'lucide-react';
import { LINKS, ORDER_LIMITS, PHOTOS, PIECES, PRODUCTS, describeSheinLink, extractLinks, firstSheinLink, formatCount, normalizeProductLink } from '@3allmoda/shared';
import {
  Button,
  ImageViewer,
  LinkList,
  Modal,
  OrderRequestView,
  RemoteImage,
  UploadOverlay,
  cn,
  inputClass,
  notifyError,
  pastedImages,
  useFileDrop,
  useUploadProgressOf,
} from '@3allmoda/ui';
import { useUpdateProductsMutation } from '../ordersApi';
import { allImages, editorProblems, editorReducer, initialEditor, piecesOf, serverProblems, toPayload } from './productsEditor';
import { useProductPhotos } from './useProductPhotos';
import { CustomerPhotos } from './CustomerPhotos';
import { QtyStepper } from '../../../components/QtyStepper';

const IMAGE_ACCEPT = 'image/*,.heic,.heif';
const MAX = ORDER_LIMITS.maxProducts;

/** The SHEIN links in a pasted / typed text (one link alone, or a whole message with several). */
function linksIn(text) {
  const found = extractLinks(text);
  const candidates = found.length ? found : String(text ?? '').split(/\s+/).filter(Boolean);
  const links = [];
  let refused = 0;
  for (const raw of candidates) {
    const link = normalizeProductLink(raw);
    if (link) links.push(link);
    else refused += 1;
  }
  return { links, refused };
}

/** One photo of a product: its upload, a retry when it failed, ✕ to take it off, a tap to see it big. */
function PhotoTile({ image, preview, index, productNumber, onOpen, onRetry, onRemove }) {
  const progress = useUploadProgressOf(image.status === 'uploading' ? image.key : null);
  const src = image.thumbUrl ?? preview;

  return (
    <li className="relative size-16 shrink-0 sm:size-20">
      <button
        type="button"
        onClick={image.status === 'failed' ? onRetry : onOpen}
        className="group block size-full overflow-hidden rounded-xl bg-cream-200 ring-1 ring-line"
        aria-label={image.status === 'failed' ? `الصورة ${index + 1} مترفعتش — حاول تاني` : `عرض صورة ${index + 1} للمنتج ${productNumber}`}
        title={image.status === 'failed' ? image.error : undefined}
      >
        {src ? (
          image.thumbUrl ? (
            <RemoteImage src={image.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
          ) : (
            <img src={preview} alt="" className="size-full object-cover" />
          )
        ) : (
          <span className="grid size-full place-items-center text-ink-muted">
            <Images className="size-5" aria-hidden />
          </span>
        )}
        {image.status === 'uploading' && <UploadOverlay progress={progress} compact />}
        {image.status === 'failed' && (
          <span className="absolute inset-0 grid place-items-center bg-rose-900/60 text-white">
            <RotateCcw className="size-5" aria-hidden />
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={onRemove}
        className="absolute -end-1.5 -top-1.5 z-20 grid size-6 place-items-center rounded-full bg-ink text-white shadow ring-2 ring-white transition hover:bg-rose-600"
        aria-label={`شيل الصورة ${index + 1} من المنتج ${productNumber}`}
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}

/** One product: a link, photos and a note — each optional, never all empty. Photos drop or paste right on it. */
function ProductCard({ product, number, problem, photos, customerPhoto, onChange, onRemove, onOpenImages, onNotice, onMoreLinks }) {
  const input = useRef(null);
  const drop = useFileDrop({ onFiles: (files) => onNotice(photos.add(product.key, files)) });
  // the link alone, even when it was pasted with words around it (the SHEIN app's share message)
  const clean = product.link.trim() ? firstSheinLink(product.link) : null;
  const info = clean ? describeSheinLink(clean) : null;
  const linkIsShein = !product.link.trim() || clean !== null;
  const roomForPhotos = product.images.length < ORDER_LIMITS.maxProductImages;
  const viewable = product.images.filter((image) => image.thumbUrl || photos.previewOf(image.key));

  return (
    <li
      data-product-key={product.key}
      {...drop.props}
      className={cn(
        'relative rounded-2xl border bg-white p-3 transition sm:p-3.5',
        problem ? 'border-rose-300' : 'border-line',
        drop.isOver && 'border-blush-400 ring-4 ring-blush-100',
      )}
    >
      <div className="flex items-start gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet-50 text-xs font-bold text-violet-700 tabular-nums">{number}</span>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              dir="ltr"
              value={product.link}
              onChange={(event) => onChange('link', event.target.value)}
              onPaste={(event) => {
                const text = event.clipboardData?.getData('text') ?? '';
                const { links } = linksIn(text);
                if (!links.length || (links.length === 1 && links[0] === text.trim())) return; // one clean link: pasted as usual
                event.preventDefault(); // the link(s) out of the words around them
                onChange('link', links[0]);
                if (links.length > 1) onMoreLinks(links.slice(1));
              }}
              onBlur={() => {
                if (clean && clean !== product.link) onChange('link', clean);
              }}
              placeholder="لينك المنتج من SHEIN (اختياري)"
              aria-label={`لينك المنتج ${number}`}
              aria-invalid={!linkIsShein || undefined}
              className={cn(inputClass(!linkIsShein), 'h-10 min-w-48 flex-1 text-sm')}
            />
            <QtyStepper value={product.qty} onChange={(qty) => onChange('qty', qty)} label={`كمية المنتج ${number}`} />
          </div>
          {info && linkIsShein && (
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <bdi className="truncate font-bold text-ink">{info.title ?? info.host}</bdi>
              {info.goodsId && (
                <span dir="ltr" className="font-semibold text-ink-muted tabular-nums">
                  #{info.goodsId}
                </span>
              )}
              {info.kind !== 'product' && <span className="font-semibold text-amber-700">مش لينك صفحة منتج — اتأكد منه</span>}
            </p>
          )}

          <ul className="flex flex-wrap gap-2.5 pt-1" aria-label={`صور المنتج ${number}`}>
            {customerPhoto && (
              <li className="relative size-16 shrink-0 sm:size-20">
                <button
                  type="button"
                  onClick={() => onOpenImages([customerPhoto, ...viewable], 0)}
                  className="group block size-full overflow-hidden rounded-xl bg-cream-200 ring-2 ring-emerald-400"
                  aria-label={`عرض صورة العميل للمنتج ${number}`}
                >
                  <RemoteImage src={customerPhoto.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
                  <span className="absolute inset-x-1 bottom-1 rounded-md bg-emerald-600/90 text-center text-[10px] font-bold text-white">صورة العميل</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChange('photo', null)}
                  className="absolute -end-1.5 -top-1.5 z-20 grid size-6 place-items-center rounded-full bg-ink text-white shadow ring-2 ring-white transition hover:bg-rose-600"
                  aria-label={`فك صورة العميل من المنتج ${number}`}
                  title="فك صورة العميل من المنتج"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            )}
            {product.images.map((image, index) => (
              <PhotoTile
                key={image.key}
                image={image}
                preview={photos.previewOf(image.key)}
                index={index}
                productNumber={number}
                onOpen={() => onOpenImages(viewable, Math.max(0, viewable.indexOf(image)))}
                onRetry={() => photos.retry(image.key)}
                onRemove={() => photos.remove(image)}
              />
            ))}
            {roomForPhotos && (
              <li>
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  className="flex size-16 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-blush-200 bg-cream-50 text-center text-[11px] font-semibold text-ink-soft transition hover:border-blush-300 hover:bg-blush-50/50 sm:size-20"
                  aria-label={`إضافة صور للمنتج ${number}`}
                >
                  <ImagePlus className="size-5 text-blush-600" aria-hidden />
                  صور
                </button>
                <input
                  ref={input}
                  type="file"
                  accept={IMAGE_ACCEPT}
                  multiple
                  hidden
                  onChange={(event) => {
                    onNotice(photos.add(product.key, event.target.files));
                    event.target.value = '';
                  }}
                />
              </li>
            )}
          </ul>

          <textarea
            value={product.note}
            onChange={(event) => onChange('note', event.target.value)}
            rows={2}
            maxLength={ORDER_LIMITS.maxProductNoteLength}
            placeholder="ملاحظة: المقاس، اللون، أي تفاصيل (اختياري)"
            aria-label={`ملاحظة المنتج ${number}`}
            className={cn(inputClass(false), 'h-auto min-h-16 resize-y py-2 text-sm leading-relaxed')}
          />
          {problem && (
            <p className="flex items-start gap-1.5 text-[13px] font-medium text-rose-600" role="alert">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {problem}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-1">
          {info && linkIsShein && (
            <a
              href={clean}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="grid size-8 place-items-center rounded-lg text-ink-muted transition hover:bg-blush-50 hover:text-ink"
              aria-label={`فتح المنتج ${number}`}
              title="فتح المنتج"
            >
              <ExternalLink className="size-4" />
            </a>
          )}
          <button
            type="button"
            onClick={onRemove}
            className="grid size-8 place-items-center rounded-lg text-ink-muted transition hover:bg-rose-50 hover:text-rose-600"
            aria-label={`حذف المنتج ${number}`}
            title="حذف المنتج"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>
      {drop.isOver && (
        <span className="pointer-events-none absolute inset-0 grid place-items-center rounded-2xl bg-blush-50/80 text-sm font-bold text-blush-800">
          سيب الصور هنا — هتتضاف للمنتج {number}
        </span>
      )}
    </li>
  );
}

/**
 * The customer's own request, on top of the editor: what the team splits into products (the customer's bag link is
 * the reference — never one of the products).
 */
function CustomerRequest({ order, products, dispatch, onOpenImages, onNotice }) {
  const images = order.request?.images ?? [];
  const photos = images.filter((image) => image.ref);
  return (
    <details open className="group rounded-2xl border border-line bg-cream-50/70">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-3 text-sm font-bold text-ink [&::-webkit-details-marker]:hidden">
        <MessageSquareText className="size-4 text-blush-600" aria-hidden />
        طلب العميل الأساسي
        <span className="font-normal text-ink-muted">— اللي هتقسّمه لمنتجات</span>
        <ChevronDown className="ms-auto size-4 text-ink-muted transition group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t border-line/70 px-3.5 py-3">
        {order.request ? (
          <div className="space-y-3">
            <OrderRequestView request={{ ...order.request, images: [] }} />
            {photos.length > 0 && (
              <CustomerPhotos
                photos={photos}
                products={products}
                onOpen={(index) => onOpenImages(photos, index)}
                onLink={(ref, link) => {
                  dispatch({ type: 'photoLinked', ref, link });
                  onNotice(`✓ صورة العميل ${photos.findIndex((photo) => photo.ref === ref) + 1} بقت منتج في القايمة تحت — احفظ المنتجات لما تخلص`);
                }}
                onUnlink={(ref) => dispatch({ type: 'photoUnlinked', ref })}
              />
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <LinkList links={order.links} />
            {order.note && <p className="text-sm whitespace-pre-line text-ink-soft wrap-anywhere">{order.note}</p>}
          </div>
        )}
      </div>
    </details>
  );
}

/**
 * The team prepares what to buy for an order: each product a SHEIN link, photos and/or a note (size, color…) —
 * any of them can be left out (a product can be only a photo), never all three. Team only: the customer keeps seeing
 * what they sent. Photos upload as they are added; the list is saved at once, from the version the editor opened.
 *   paste (Ctrl+V) photos on a product → its photos · anywhere else → one product per photo
 *   paste a message with links → one product per link
 * The customer's request stays on top as the reference: their bag link is never one of the products.
 * Mounted when it opens: `{open && <ProductsEditorDialog … />}`.
 */
export function ProductsEditorDialog({ order, onClose }) {
  const [state, dispatch] = useReducer(editorReducer, order, initialEditor);
  const photos = useProductPhotos(dispatch, state);
  const [updateProducts, { isLoading: saving }] = useUpdateProductsMutation();
  const [problems, setProblems] = useState({ byKey: {}, general: null });
  const [notice, setNotice] = useState(null);
  const [pasteText, setPasteText] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [viewer, setViewer] = useState(null); // { images, index }
  const listEnd = useRef(null);
  const newPhotos = useRef(null);

  const images = allImages(state);
  const customerPhotos = new Map((order.request?.images ?? []).filter((image) => image.ref).map((image) => [image.ref, image]));
  const uploading = images.filter(({ image }) => image.status === 'uploading').length;
  const pieces = piecesOf(state);

  const showNotice = (message) => setNotice(message);
  const reveal = () => requestAnimationFrame(() => listEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));

  const addLinks = (links) => {
    if (!links.length) return;
    const room = MAX - state.products.length;
    dispatch({ type: 'productsAdded', products: links.slice(0, room).map((link) => ({ link })) });
    if (links.length > room) showNotice(`أقصى عدد ${formatCount(MAX, PRODUCTS)} في الطلب.`);
    reveal();
  };

  const addFromText = (text) => {
    const { links, refused } = linksIn(text);
    addLinks(links);
    if (refused && !links.length) showNotice('ده مش لينك SHEIN — حط لينك المنتج من موقع أو تطبيق SHEIN.');
    else if (refused) showNotice(`اتضاف ${formatCount(links.length, PRODUCTS)} — و${formatCount(refused, LINKS)} ${refused === 1 ? 'اتشال لأنه' : 'اتشالوا لأنهم'} مش من SHEIN.`);
    else if (links.length) showNotice(`✓ اتضاف ${formatCount(links.length, PRODUCTS)}`);
    return links.length > 0;
  };

  const addPhotosAsProducts = (files) => {
    showNotice(photos.add(null, files));
    reveal();
  };
  const drop = useFileDrop({ onFiles: addPhotosAsProducts, disabled: saving });

  // Ctrl+V of photos: on a product → its photos; anywhere else → a product each. Links pasted outside the inputs → products.
  const onPaste = (event) => {
    const pictures = pastedImages(event);
    const target = event.target instanceof Element ? event.target : null;
    if (pictures.length) {
      event.preventDefault();
      const productKey = target?.closest('[data-product-key]')?.getAttribute('data-product-key');
      if (productKey) showNotice(photos.add(productKey, pictures));
      else addPhotosAsProducts(pictures);
      return;
    }
    if (target?.closest('input, textarea')) return; // text goes where it is pasted
    const text = event.clipboardData?.getData('text') ?? '';
    if (extractLinks(text).length) {
      event.preventDefault();
      addFromText(text);
    }
  };

  const close = () => {
    if (state.dirty && !confirmLeave) {
      setConfirmLeave(true);
      return;
    }
    photos.abandon();
    onClose();
  };

  const save = async () => {
    setNotice(null);
    const found = editorProblems(state);
    setProblems(found);
    if (found.general || Object.keys(found.byKey).length) return;
    try {
      await updateProducts({ id: order.id, ...toPayload(state) }).unwrap();
      toast.success(state.products.length ? `اتحفظت منتجات الطلب (${formatCount(state.products.length, PRODUCTS)})` : 'اتمسحت منتجات الطلب');
      onClose();
    } catch (err) {
      const errors = Array.isArray(err?.data?.errors) ? err.data.errors : [];
      if (err?.status === 422 && errors.length) setProblems(serverProblems(state, errors));
      else if (err?.data?.code === 'PRODUCTS_CHANGED') setProblems({ byKey: {}, general: err.data.message });
      else notifyError(err);
    }
  };

  const generalProblem = problems.general;
  const problemCount = Object.keys(problems.byKey).length;

  return (
    <Modal
      open
      onClose={close}
      size="xl"
      icon={PackageOpen}
      title="تقسيم المنتجات"
      description={`طلب ${order.code} — قسّم طلب العميل لمنتجات: لكل منتج لينك وصور وملاحظة (أي حاجة فيهم اختيارية). للفريق بس، والعميل مش هيشوفها.`}
      footer={
        confirmLeave ? (
          <>
            <p className="me-auto text-sm font-semibold text-amber-800">في تعديلات مش متحفظة — تخرج من غير ما تحفظ؟</p>
            <Button variant="secondary" onClick={() => setConfirmLeave(false)}>
              رجوع للتعديل
            </Button>
            <Button variant="danger-soft" onClick={close}>
              خروج من غير حفظ
            </Button>
          </>
        ) : (
          <>
            <p className="me-auto text-xs font-semibold text-ink-muted">
              {[formatCount(state.products.length, PRODUCTS), state.products.length > 0 && formatCount(pieces, PIECES), images.length > 0 && formatCount(images.length, PHOTOS)]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <Button variant="secondary" onClick={close}>
              إلغاء
            </Button>
            <Button icon={Save} loading={saving} disabled={uploading > 0} onClick={save}>
              {uploading > 0 ? `استنى الصور تترفع (${uploading})` : 'حفظ المنتجات'}
            </Button>
          </>
        )
      }
    >
      <div onPaste={onPaste} className="space-y-4">
        <CustomerRequest
          order={order}
          products={state.products}
          dispatch={dispatch}
          onOpenImages={(list, index) => setViewer({ images: list, index })}
          onNotice={showNotice}
        />

        {/* add: links (one or a whole message), photos (one product each), or drop photos here */}
        <div
          {...drop.props}
          className={cn('rounded-2xl border-2 border-dashed p-3.5 transition', drop.isOver ? 'border-blush-400 bg-blush-50' : 'border-violet-200 bg-violet-50/40')}
        >
          <label htmlFor="products-paste" className="mb-2 flex items-center gap-2 text-sm font-bold text-violet-900">
            <ClipboardPaste className="size-4" aria-hidden /> الزق لينكات المنتجات أو صورها هنا
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <textarea
              id="products-paste"
              rows={2}
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              onPaste={(event) => {
                if (pastedImages(event).length) return; // photos: handled by the editor
                const text = event.clipboardData?.getData('text') ?? '';
                if (!extractLinks(text).length && !normalizeProductLink(text.trim())) return;
                event.preventDefault();
                event.stopPropagation();
                if (!addFromText(text)) setPasteText(text);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  if (addFromText(pasteText)) setPasteText('');
                }
              }}
              placeholder="لينك واحد أو رسالة فيها كذا لينك — كل لينك هيبقى منتج. ولصق الصور (Ctrl+V) بيعمل منتج لكل صورة."
              disabled={state.products.length >= MAX}
              className={cn(inputClass(false), 'h-auto min-h-12 flex-1 resize-none py-2.5 text-sm')}
            />
            <div className="flex gap-2 sm:flex-col">
              <Button
                variant="dark"
                icon={PackagePlus}
                disabled={!pasteText.trim() || state.products.length >= MAX}
                onClick={() => addFromText(pasteText) && setPasteText('')}
                className="flex-1"
              >
                إضافة
              </Button>
              <Button variant="secondary" icon={ImagePlus} disabled={state.products.length >= MAX} onClick={() => newPhotos.current?.click()} className="flex-1">
                منتجات من صور
              </Button>
              <input
                ref={newPhotos}
                type="file"
                accept={IMAGE_ACCEPT}
                multiple
                hidden
                onChange={(event) => {
                  addPhotosAsProducts(event.target.files);
                  event.target.value = '';
                }}
              />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              icon={PackagePlus}
              disabled={state.products.length >= MAX}
              onClick={() => {
                dispatch({ type: 'productsAdded', products: [{}] });
                reveal();
              }}
            >
              منتج فاضي
            </Button>
          </div>
          {notice && (
            <p className="mt-2 text-xs font-semibold text-ink-soft" role="status" aria-live="polite">
              {notice}
            </p>
          )}
        </div>

        {generalProblem && (
          <p className="flex items-start gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 ring-1 ring-rose-200" role="alert">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {generalProblem}
          </p>
        )}
        {problemCount > 0 && !generalProblem && (
          <p className="text-sm font-semibold text-rose-700" role="alert">
            في {problemCount === 1 ? 'منتج محتاج' : `${problemCount} منتجات محتاجة`} تتصلح قبل الحفظ — متعلّم عليها بالأحمر.
          </p>
        )}

        {state.products.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-ink-muted">
            <PackageOpen className="size-8 text-ink-muted/70" aria-hidden />
            لسه مفيش منتجات — الزق لينكات، أو صور، أو اسحب صور المنتجات هنا.
          </div>
        ) : (
          <ol className="space-y-2.5">
            {state.products.map((product, index) => (
              <ProductCard
                key={product.key}
                product={product}
                number={index + 1}
                problem={problems.byKey[product.key]}
                photos={photos}
                customerPhoto={product.photo ? customerPhotos.get(product.photo) : null}
                onChange={(field, value) => dispatch({ type: 'productChanged', key: product.key, field, value })}
                onRemove={() => {
                  photos.removeAll(product.images);
                  dispatch({ type: 'productRemoved', key: product.key });
                }}
                onOpenImages={(list, at) =>
                  setViewer({ images: list.map((image) => ({ url: image.url ?? photos.previewOf(image.key), thumbUrl: image.thumbUrl ?? photos.previewOf(image.key) })), index: at })
                }
                onNotice={showNotice}
                onMoreLinks={addLinks}
              />
            ))}
          </ol>
        )}
        <div ref={listEnd} />
      </div>

      <ImageViewer
        images={viewer?.images ?? []}
        index={viewer?.index ?? null}
        onIndexChange={(index) => setViewer((current) => ({ ...current, index }))}
        onClose={() => setViewer(null)}
      />
    </Modal>
  );
}
