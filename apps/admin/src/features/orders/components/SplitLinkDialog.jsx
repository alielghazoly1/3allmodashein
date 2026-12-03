import { useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ClipboardPaste, ExternalLink, Minus, PackageOpen, PackagePlus, Plus, Split, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import { ORDER_LIMITS, describeSheinLink, extractLinks, normalizeProductLink, splitLinkSchema, toLatinDigits } from '@3allmoda/shared';
import { Button, Modal, applyServerErrors, cn, inputClass, notifyError } from '@3allmoda/ui';
import { useSplitLinkMutation, useUnsplitLinkMutation } from '../ordersApi';
import { LinkKindBadge } from './LinkKindBadge';

const MAX = ORDER_LIMITS.maxSplitProducts;
const toRows = (split) => split?.products.map(({ link, qty, note }) => ({ link, qty, note })) ?? [];

function QtyStepper({ value, onChange, label }) {
  const qty = Number(value) || 1;
  const set = (next) => onChange(Math.min(ORDER_LIMITS.maxSplitQty, Math.max(1, next)));
  const step = 'grid h-full w-9 place-items-center text-ink-soft transition hover:bg-blush-50 hover:text-ink disabled:pointer-events-none disabled:opacity-35';

  return (
    <div dir="ltr" role="group" aria-label={label} className="inline-flex h-10 shrink-0 items-stretch overflow-hidden rounded-xl border border-line bg-white">
      <button type="button" onClick={() => set(qty - 1)} disabled={qty <= 1} className={step} aria-label="قلّل الكمية">
        <Minus className="size-4" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={qty}
        onChange={(event) => {
          const next = Number(toLatinDigits(event.target.value).replace(/\D/g, ''));
          if (next) set(next);
        }}
        aria-label="الكمية"
        className="w-10 border-x border-line text-center text-sm font-bold text-ink tabular-nums outline-none focus:bg-blush-50/60"
      />
      <button type="button" onClick={() => set(qty + 1)} disabled={qty >= ORDER_LIMITS.maxSplitQty} className={step} aria-label="زوّد الكمية">
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/** What happened to the last paste: added / already there / refused (not SHEIN). */
function PasteFeedback({ result }) {
  if (!result) return null;
  const lines = [];
  if (result.added) lines.push({ tone: 'text-emerald-700', text: `✓ اتضاف ${result.added} منتج` });
  if (result.duplicates) lines.push({ tone: 'text-amber-800', text: `${result.duplicates} لينك موجود قبل كده — لو المنتج متكرر زوّد الكمية بدل ما تكرره` });
  if (result.self) lines.push({ tone: 'text-amber-800', text: 'ده لينك الباج نفسه — حط لينكات المنتجات اللي جواه' });
  if (result.full) lines.push({ tone: 'text-amber-800', text: `وصلت لأقصى عدد (${MAX} منتج)` });
  if (result.refused.length) {
    lines.push({ tone: 'text-rose-700', text: `${result.refused.length} لينك اتشال لأنه مش من SHEIN: ${result.refused[0].slice(0, 60)}${result.refused[0].length > 60 ? '…' : ''}` });
  }
  if (!lines.length) return null;
  return (
    <ul className="mt-2 space-y-0.5 text-xs font-semibold" role="status" aria-live="polite">
      {lines.map((line) => (
        <li key={line.text} className={cn('wrap-anywhere', line.tone)}>
          {line.text}
        </li>
      ))}
    </ul>
  );
}

/**
 * Payment reviewer: break one customer link (usually a shared SHEIN bag) into the products inside it.
 * The customer's link stays exactly as they sent it — the breakdown is for the team only.
 */
export function SplitLinkDialog({ order, index, split, onClose }) {
  const source = order.links[index];
  const sourceInfo = describeSheinLink(source);
  const [saveSplit] = useSplitLinkMutation();
  const [removeSplit, { isLoading: removing }] = useUnsplitLinkMutation();
  const [pasteText, setPasteText] = useState('');
  const [pasteResult, setPasteResult] = useState(null);
  const [confirmUndo, setConfirmUndo] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(splitLinkSchema), defaultValues: { products: toRows(split) } });
  const { fields, append, remove } = useFieldArray({ control, name: 'products' });
  const rows = useWatch({ control, name: 'products' }) ?? [];
  const pieces = rows.reduce((sum, row) => sum + (Number(row?.qty) || 1), 0);

  /** Takes one link or a whole pasted text, keeps the real SHEIN links, skips duplicates. */
  const addLinks = (text) => {
    const found = extractLinks(text);
    const candidates = found.length ? found : String(text ?? '').split(/\s+/).filter(Boolean);
    const existing = new Set(getValues('products').map((row) => normalizeProductLink(row.link)).filter(Boolean));
    const result = { added: 0, duplicates: 0, self: false, full: false, refused: [] };
    const fresh = [];

    for (const raw of candidates) {
      const link = normalizeProductLink(raw);
      if (!link) result.refused.push(raw);
      else if (link === source) result.self = true;
      else if (existing.has(link)) result.duplicates += 1;
      else if (fields.length + fresh.length >= MAX) result.full = true;
      else {
        existing.add(link);
        fresh.push({ link, qty: 1, note: '' });
      }
    }

    if (fresh.length) append(fresh, { shouldFocus: false });
    result.added = fresh.length;
    setPasteResult(candidates.length ? result : null);
    return result.added > 0 || (!result.refused.length && candidates.length > 0);
  };

  const addTyped = () => {
    if (addLinks(pasteText)) setPasteText('');
  };

  const onSubmit = handleSubmit(async ({ products }) => {
    try {
      await saveSplit({ id: order.id, index, products }).unwrap();
      toast.success(`اتقسم اللينك لـ ${products.length} منتج — العميل مش هيشوف التقسيم`);
      onClose();
    } catch (err) {
      if (!applyServerErrors(err, setError)) notifyError(err);
    }
  });

  const undo = async () => {
    if (!confirmUndo) {
      setConfirmUndo(true);
      return;
    }
    try {
      await removeSplit({ id: order.id, index }).unwrap();
      toast.success('اللينك رجع زي ما العميل بعته');
      onClose();
    } catch (err) {
      notifyError(err);
    }
  };

  const listError = errors.products?.message ?? errors.products?.root?.message;

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      icon={Split}
      title={split ? 'تعديل تقسيم اللينك' : 'تقسيم اللينك لمنتجات'}
      description="افتح لينك العميل، وانسخ لينك كل منتج جواه والزقه هنا. التقسيم للفريق بس — العميل هيفضل شايف اللينك اللي بعته."
      footer={
        <>
          {split && (
            <Button variant="danger-soft" icon={Undo2} loading={removing} onClick={undo} className="sm:me-auto">
              {confirmUndo ? 'متأكد؟ اضغط تاني' : 'رجّع اللينك زي ما هو'}
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="split-link-form" icon={Split} loading={isSubmitting} disabled={!fields.length || removing}>
            حفظ التقسيم ({fields.length})
          </Button>
        </>
      }
    >
      <form id="split-link-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {/* the customer's link */}
        <div className="flex flex-col gap-3 rounded-2xl bg-cream-50 p-3.5 ring-1 ring-line sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="mb-1 flex flex-wrap items-center gap-2 text-xs font-bold text-ink-muted">
              لينك العميل رقم {index + 1}
              <LinkKindBadge kind={sourceInfo.kind} />
            </p>
            <p dir="ltr" title={source} className="truncate text-start text-sm font-semibold text-ink">
              {sourceInfo.title ?? source}
            </p>
          </div>
          <Button as="a" href={source} target="_blank" rel="noopener noreferrer nofollow" variant="dark" size="sm" iconEnd={ExternalLink}>
            افتح اللينك
          </Button>
        </div>

        {/* paste */}
        <div className="rounded-2xl border-2 border-dashed border-violet-200 bg-violet-50/40 p-3.5">
          <label htmlFor="split-paste" className="mb-2 flex items-center gap-2 text-sm font-bold text-violet-900">
            <ClipboardPaste className="size-4" aria-hidden /> الزق لينكات المنتجات هنا
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <textarea
              id="split-paste"
              rows={2}
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              onPaste={(event) => {
                const text = event.clipboardData?.getData('text') ?? '';
                if (!extractLinks(text).length && !normalizeProductLink(text.trim())) return;
                event.preventDefault();
                if (!addLinks(text)) setPasteText(text);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  addTyped();
                }
              }}
              placeholder="لينك واحد أو كذا لينك مرة واحدة — هنفصلهم ونضيفهم لوحدهم"
              disabled={fields.length >= MAX}
              className={cn(inputClass(false), 'h-auto min-h-12 flex-1 resize-none py-2.5 text-sm')}
            />
            <Button type="button" variant="dark" icon={PackagePlus} onClick={addTyped} disabled={!pasteText.trim() || fields.length >= MAX} className="sm:self-start">
              إضافة
            </Button>
          </div>
          <PasteFeedback result={pasteResult} />
        </div>

        {/* products */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-sm font-bold">
              المنتجات <span className="font-semibold text-ink-muted">({fields.length} / {MAX})</span>
            </p>
            {fields.length > 0 && (
              <p className="rounded-full bg-gold-50 px-2.5 py-1 text-xs font-bold text-gold-800 ring-1 ring-gold-200/70">
                {fields.length} منتج · {pieces} قطعة
              </p>
            )}
          </div>

          {listError && (
            <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-rose-600" role="alert">
              <TriangleAlert className="size-4" /> {listError}
            </p>
          )}

          {fields.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-ink-muted">
              <PackageOpen className="size-8 text-ink-muted/70" aria-hidden />
              لسه مفيش منتجات — الزق لينكات المنتجات اللي جوه الباج فوق.
            </div>
          ) : (
            <ol className="space-y-2">
              {fields.map((field, i) => {
                const link = rows[i]?.link ?? field.link;
                const info = describeSheinLink(link);
                const rowErrors = errors.products?.[i];
                return (
                  <li key={field.id} className={cn('rounded-2xl border bg-white p-3', rowErrors ? 'border-rose-300' : 'border-line')}>
                    <div className="flex items-start gap-2.5">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet-50 text-xs font-bold text-violet-700 tabular-nums">{i + 1}</span>
                      <div className="min-w-0 flex-1 space-y-2">
                        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <bdi className="truncate text-sm font-bold text-ink">{info.title ?? info.host ?? 'منتج'}</bdi>
                          {info.goodsId && (
                            <span dir="ltr" className="font-semibold text-ink-muted tabular-nums">
                              #{info.goodsId}
                            </span>
                          )}
                          {info.kind !== 'product' && <span className="font-semibold text-amber-700">مش لينك صفحة منتج — اتأكد منه</span>}
                        </p>
                        <input
                          dir="ltr"
                          aria-label={`لينك المنتج ${i + 1}`}
                          aria-invalid={Boolean(rowErrors?.link) || undefined}
                          className={cn(inputClass(Boolean(rowErrors?.link)), 'h-10 text-sm')}
                          {...register(`products.${i}.link`)}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-ink-muted">الكمية</span>
                          <Controller
                            control={control}
                            name={`products.${i}.qty`}
                            render={({ field: qty }) => <QtyStepper value={qty.value} onChange={qty.onChange} label={`كمية المنتج ${i + 1}`} />}
                          />
                          <input
                            aria-label={`تفاصيل المنتج ${i + 1}`}
                            placeholder="المقاس / اللون (اختياري)"
                            maxLength={ORDER_LIMITS.maxSplitNoteLength}
                            className={cn(inputClass(Boolean(rowErrors?.note)), 'h-10 min-w-40 flex-1 text-sm')}
                            {...register(`products.${i}.note`)}
                          />
                        </div>
                        {(rowErrors?.link || rowErrors?.qty || rowErrors?.note) && (
                          <p className="text-[13px] font-medium text-rose-600">{rowErrors.link?.message ?? rowErrors.qty?.message ?? rowErrors.note?.message}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <a
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="grid size-8 place-items-center rounded-lg text-ink-muted transition hover:bg-blush-50 hover:text-ink"
                          aria-label={`فتح المنتج ${i + 1}`}
                          title="فتح المنتج"
                        >
                          <ExternalLink className="size-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => remove(i)}
                          className="grid size-8 place-items-center rounded-lg text-ink-muted transition hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`حذف المنتج ${i + 1}`}
                          title="حذف"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </form>
    </Modal>
  );
}
