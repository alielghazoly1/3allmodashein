import { useRef } from 'react';
import { Plus, X } from 'lucide-react';
import { GSH, normalizeGshNumber, splitGshNumbers } from '@3allmoda/shared';
import { cn, inputClass } from '@3allmoda/ui';

/**
 * The SHEIN order numbers of one GSH — SHEIN sometimes splits one purchase into several. One box per number:
 * Enter or a space opens the next box under it, «+» adds one, pasting several numbers fills a box each, Backspace in
 * an empty box goes back to the one before. A box with something that can't be a SHEIN number turns red.
 *   value — the boxes (strings; empty ones are skipped when saving) · onChange(boxes)
 */
export function GshNumbersField({ id, value, onChange, invalid = false, disabled = false }) {
  const boxes = value?.length ? value : [''];
  const inputs = useRef([]);
  const focus = (index) => requestAnimationFrame(() => inputs.current[index]?.focus());
  const full = boxes.length >= GSH.maxNumbers;

  const setBox = (index, text) => onChange(boxes.map((box, i) => (i === index ? text : box)));
  const insertAfter = (index, texts) => {
    const room = GSH.maxNumbers - boxes.length;
    const added = texts.slice(0, Math.max(0, room));
    onChange([...boxes.slice(0, index + 1), ...added, ...boxes.slice(index + 1)]);
    if (added.length) focus(index + added.length);
  };
  const remove = (index) => {
    onChange(boxes.filter((_, i) => i !== index));
    focus(Math.max(0, index - 1));
  };

  return (
    <div className="space-y-2">
      <ol className="space-y-2">
        {boxes.map((box, index) => {
          const bad = Boolean(box.trim()) && normalizeGshNumber(box) === null;
          return (
            <li key={index} className="flex items-center gap-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-fuchsia-50 text-xs font-bold text-fuchsia-700 tabular-nums">{index + 1}</span>
              <input
                ref={(element) => {
                  inputs.current[index] = element;
                }}
                id={index === 0 ? id : undefined}
                dir="ltr"
                value={box}
                disabled={disabled}
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="next"
                maxLength={GSH.numberMaxLength + 10}
                aria-label={index === 0 ? undefined : `رقم الـ GSH ${index + 1}`}
                aria-invalid={bad || (invalid && index === 0) || undefined}
                placeholder={index === 0 ? 'GSH5Y8K20000ABC' : 'رقم GSH تاني'}
                onChange={(event) => {
                  const raw = event.target.value;
                  const parts = splitGshNumbers(raw);
                  // phone keyboards don't always report the space key: a space after a number, or several numbers
                  // typed at once, still go one per box
                  const nextBox = parts.length > 1 || (parts.length === 1 && /\s$/.test(raw));
                  if (!nextBox) {
                    setBox(index, raw.replace(/\s+/g, ''));
                    return;
                  }
                  const extra = parts.length > 1 ? parts.slice(1) : [''];
                  const room = Math.max(0, GSH.maxNumbers - boxes.length);
                  const added = extra.slice(0, room);
                  onChange([...boxes.slice(0, index), parts[0], ...added, ...boxes.slice(index + 1)]);
                  focus(index + added.length);
                }}
                onKeyDown={(event) => {
                  if ((event.key === 'Enter' || event.key === ' ') && box.trim() && !full) {
                    event.preventDefault(); // never sends the form: the next number goes under it
                    insertAfter(index, ['']);
                  } else if (event.key === 'Enter') {
                    event.preventDefault();
                  } else if (event.key === 'Backspace' && !box && index > 0) {
                    event.preventDefault();
                    remove(index);
                  }
                }}
                onPaste={(event) => {
                  const pasted = splitGshNumbers(event.clipboardData?.getData('text'));
                  if (pasted.length < 2) return; // one number: pasted as usual
                  event.preventDefault();
                  const [first, ...rest] = pasted;
                  const next = boxes.map((current, i) => (i === index ? `${current}${first}` : current));
                  const room = GSH.maxNumbers - next.length;
                  onChange([...next.slice(0, index + 1), ...rest.slice(0, Math.max(0, room)), ...next.slice(index + 1)]);
                  focus(index + Math.min(rest.length, Math.max(0, room)));
                }}
                className={cn(inputClass(bad || (invalid && index === 0)), 'h-11 flex-1 font-mono uppercase')}
              />
              {index > 0 && (
                <button
                  type="button"
                  onClick={() => remove(index)}
                  disabled={disabled}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-muted transition hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`شيل رقم الـ GSH ${index + 1}`}
                >
                  <X className="size-4" />
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {!full && (
        <button
          type="button"
          onClick={() => insertAfter(boxes.length - 1, [''])}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-bold text-fuchsia-700 transition hover:bg-fuchsia-50"
        >
          <Plus className="size-4" aria-hidden /> رقم GSH تاني (لو شي إن قسمت الأوردر)
        </button>
      )}
    </div>
  );
}
