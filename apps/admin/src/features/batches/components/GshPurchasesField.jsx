import { useRef } from 'react';
import { useFieldArray, useWatch } from 'react-hook-form';
import { CreditCard, Plus, RotateCcw, X } from 'lucide-react';
import { GSH, normalizeGshNumber, splitGshNumbers } from '@3allmoda/shared';
import { cn, inputClass } from '@3allmoda/ui';
import { MoneyInput } from '../../../components/MoneyInput';
import { emptyPurchase } from '../purchases';

const errorOf = (error) => error?.message ?? null;

/**
 * The card of a saved row: its last 4 while it stays as it is (`card` undefined), «هتتشال» once taken off (null), or
 * a box for another one (a text, even empty: an empty box keeps the saved card).
 */
function SavedCard({ hint, value, onKeep, onChange, onRemove, children }) {
  if (value === undefined) {
    return (
      <div className="flex h-12 items-center gap-2 rounded-xl bg-cream-50 px-3 ring-1 ring-line">
        <CreditCard className="size-4 shrink-0 text-ink-muted" aria-hidden />
        <bdi dir="ltr" className="min-w-0 flex-1 truncate font-mono font-bold tabular-nums">
          {hint}
        </bdi>
        <button type="button" onClick={onChange} className="rounded-lg px-2 py-1 text-xs font-bold text-blush-700 transition hover:bg-blush-50">
          تغيير
        </button>
        <button type="button" onClick={onRemove} className="rounded-lg px-2 py-1 text-xs font-bold text-rose-700 transition hover:bg-rose-50">
          شيل
        </button>
      </div>
    );
  }
  if (value === null) {
    return (
      <div className="flex h-12 items-center gap-2 rounded-xl bg-rose-50/70 px-3 text-sm text-rose-800 ring-1 ring-rose-200">
        <span className="min-w-0 flex-1 truncate">
          البطاقة <bdi dir="ltr">{hint}</bdi> هتتشال مع الحفظ
        </span>
        <button type="button" onClick={onKeep} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold transition hover:bg-rose-100">
          <RotateCcw className="size-3.5" aria-hidden /> تراجع
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      {children}
      <button type="button" onClick={onKeep} className="text-xs font-bold text-ink-muted hover:text-ink hover:underline">
        سيب البطاقة القديمة <bdi dir="ltr">{hint}</bdi>
      </button>
    </div>
  );
}

/**
 * The SHEIN numbers of a GSH, a row each (SHEIN sometimes splits one purchase): the number, what it cost in riyals and
 * the gift card it was paid with. «+» adds a row; several numbers pasted in a number box fill a row each; Enter moves
 * on instead of sending the form. A saved row shows its card's last 4 only.
 *   control, register, setValue — the form's · errors — formState.errors.purchases
 *   savedCards — { [rowId]: '••••1234' } of the GSH being edited
 */
export function GshPurchasesField({ control, register, setValue, errors, savedCards = {} }) {
  const { fields, append, insert, remove } = useFieldArray({ control, name: 'purchases' });
  const rows = useWatch({ control, name: 'purchases' }) ?? [];
  const boxes = useRef({});
  const focus = (name) => requestAnimationFrame(() => boxes.current[name]?.focus());
  const full = fields.length >= GSH.maxNumbers;

  /** Several numbers pasted at once: this row takes the first, a new row each for the others. */
  const pasteNumbers = (index, event) => {
    const pasted = splitGshNumbers(event.clipboardData?.getData('text'));
    if (pasted.length < 2) return;
    event.preventDefault();
    const [first, ...rest] = pasted;
    setValue(`purchases.${index}.number`, first, { shouldDirty: true, shouldValidate: true });
    const room = Math.max(0, GSH.maxNumbers - fields.length);
    const added = rest.slice(0, room).map((number) => ({ ...emptyPurchase(), number }));
    if (added.length) insert(index + 1, added, { shouldFocus: false });
    focus(`purchases.${index}.amountSar`);
  };

  /** Enter: the next box of the row, then the next row — never the form. */
  const onEnter = (event, next) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    focus(next);
  };

  return (
    <div className="space-y-2.5">
      <ol className="space-y-2.5">
        {fields.map((field, index) => {
          const row = rows[index] ?? {};
          const rowErrors = errors?.[index];
          const hint = row.id ? savedCards[row.id] : null;
          const typed = String(row.number ?? '').trim();
          const badNumber = Boolean(typed) && normalizeGshNumber(typed) === null;
          const numberError = errorOf(rowErrors?.number) ?? (badNumber ? 'رقم الـ GSH غير صحيح — حروف إنجليزي وأرقام بس' : null);
          const { ref: numberRef, ...numberField } = register(`purchases.${index}.number`);
          const { ref: amountRef, ...amountField } = register(`purchases.${index}.amountSar`);
          const { ref: cardRef, ...cardField } = register(`purchases.${index}.card`);
          const cardBox = (
            <input
              {...cardField}
              ref={(element) => {
                cardRef(element);
                boxes.current[`purchases.${index}.card`] = element;
              }}
              id={`gshCard-${index}`}
              dir="ltr"
              inputMode="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={GSH.giftCardMaxLength + 20}
              placeholder="رقم البطاقة"
              aria-invalid={Boolean(rowErrors?.card) || undefined}
              onKeyDown={(event) => onEnter(event, `purchases.${index + 1}.number`)}
              className={cn(inputClass(Boolean(rowErrors?.card)), 'h-12 font-mono tracking-wide uppercase')}
            />
          );

          return (
            <li key={field.id} className="rounded-2xl border border-line bg-white p-3 shadow-xs">
              <div className="flex items-start gap-2">
                <span className="mt-2.5 grid size-7 shrink-0 place-items-center rounded-lg bg-fuchsia-50 text-xs font-bold text-fuchsia-700 tabular-nums">{index + 1}</span>
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div>
                    <label htmlFor={`gshNumber-${index}`} className="mb-1 block text-xs font-bold text-ink-soft">
                      رقم الـ GSH (رقم الأوردر من شي إن)
                    </label>
                    <input
                      {...numberField}
                      ref={(element) => {
                        numberRef(element);
                        boxes.current[`purchases.${index}.number`] = element;
                      }}
                      id={`gshNumber-${index}`}
                      dir="ltr"
                      autoComplete="off"
                      spellCheck={false}
                      enterKeyHint="next"
                      maxLength={GSH.numberMaxLength + 20}
                      placeholder="GSH5Y8K20000ABC"
                      aria-invalid={Boolean(numberError) || undefined}
                      aria-describedby={numberError ? `gshNumber-${index}-error` : undefined}
                      onPaste={(event) => pasteNumbers(index, event)}
                      onKeyDown={(event) => onEnter(event, `purchases.${index}.amountSar`)}
                      className={cn(inputClass(Boolean(numberError)), 'h-12 font-mono font-bold tracking-wide uppercase')}
                    />
                    {numberError && (
                      <p id={`gshNumber-${index}-error`} className="mt-1 text-xs font-semibold text-rose-600">
                        {numberError}
                      </p>
                    )}
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`gshAmount-${index}`} className="mb-1 block text-xs font-bold text-ink-soft">
                        المبلغ بالريال
                      </label>
                      <MoneyInput
                        {...amountField}
                        ref={(element) => {
                          amountRef(element);
                          boxes.current[`purchases.${index}.amountSar`] = element;
                        }}
                        id={`gshAmount-${index}`}
                        currency="SAR"
                        enterKeyHint="next"
                        invalid={Boolean(rowErrors?.amountSar)}
                        onKeyDown={(event) => onEnter(event, `purchases.${index}.card`)}
                        className="h-12"
                      />
                      {rowErrors?.amountSar && <p className="mt-1 text-xs font-semibold text-rose-600">{rowErrors.amountSar.message}</p>}
                    </div>
                    <div>
                      <label htmlFor={`gshCard-${index}`} className="mb-1 block text-xs font-bold text-ink-soft">
                        بطاقة الهدية <span className="font-normal text-ink-muted">(اختياري)</span>
                      </label>
                      {hint ? (
                        <SavedCard
                          hint={hint}
                          value={row.card}
                          onKeep={() => setValue(`purchases.${index}.card`, undefined, { shouldDirty: true })}
                          onChange={() => {
                            setValue(`purchases.${index}.card`, '', { shouldDirty: true });
                            focus(`purchases.${index}.card`);
                          }}
                          onRemove={() => setValue(`purchases.${index}.card`, null, { shouldDirty: true })}
                        >
                          {cardBox}
                        </SavedCard>
                      ) : (
                        cardBox
                      )}
                      {rowErrors?.card && <p className="mt-1 text-xs font-semibold text-rose-600">{rowErrors.card.message}</p>}
                    </div>
                  </div>
                  {(rowErrors?.message || rowErrors?.id) && <p className="text-xs font-semibold text-rose-600">{rowErrors.message ?? rowErrors.id.message}</p>}
                </div>
                {fields.length > 1 && (
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-muted transition hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`شيل رقم الـ GSH ${index + 1}`}
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {!full && (
        <button
          type="button"
          onClick={() => {
            append(emptyPurchase(), { shouldFocus: false });
            focus(`purchases.${fields.length}.number`);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-bold text-fuchsia-700 transition hover:bg-fuchsia-50"
        >
          <Plus className="size-4" aria-hidden /> رقم GSH تاني (لو شي إن قسمت الأوردر)
        </button>
      )}
    </div>
  );
}
