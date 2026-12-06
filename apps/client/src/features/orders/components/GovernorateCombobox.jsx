import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, MapPin } from 'lucide-react';
import { EG_GOVERNORATES, findGovernorate, matchGovernorates } from '@3allmoda/shared';
import { cn, inputClass } from '@3allmoda/ui';

/**
 * The governorate, typed: the customer writes a letter or two and picks it from the suggestions under the box
 * ("م" → المنوفية، المنيا، مطروح). Keyboard: ↑ ↓ to move, Enter to pick, Esc to close. A name typed in full is
 * matched however it was spelled (منوفية → المنوفية); anything else stays as typed and the form asks for one from
 * the list.
 *   value / onChange(text) — what is in the box (the governorate's name once picked)
 */
export function GovernorateCombobox({ id, value, onChange, invalid = false, disabled = false, inputRef }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [typing, setTyping] = useState(false); // typed since the box got focus: the list follows what is typed
  const [active, setActive] = useState(0);
  const list = useRef(null);
  const options = typing ? matchGovernorates(value) : EG_GOVERNORATES;
  const activeIndex = Math.min(active, Math.max(0, options.length - 1));
  const showList = open && !disabled;

  // the option picked with the keyboard stays in view
  useEffect(() => {
    if (!showList) return;
    list.current?.querySelector(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [showList, activeIndex]);

  const choose = (name) => {
    onChange(name);
    setOpen(false);
    setTyping(false);
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive(open ? Math.min(options.length - 1, activeIndex + 1) : Math.max(0, options.indexOf(value)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(Math.max(0, activeIndex - 1));
    } else if (event.key === 'Enter' && showList && options[activeIndex]) {
      event.preventDefault(); // picks the governorate — never sends the form
      choose(options[activeIndex]);
    } else if (event.key === 'Escape' && showList) {
      event.preventDefault();
      setOpen(false);
    }
  };

  const onBlur = () => {
    setOpen(false);
    setTyping(false);
    const exact = findGovernorate(value);
    if (exact && exact !== value) onChange(exact); // «منوفية» → «المنوفية»
  };

  return (
    <div className="relative">
      <MapPin className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted" aria-hidden />
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && options[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        enterKeyHint="next"
        value={value}
        disabled={disabled}
        placeholder="اكتب أول حرف من المحافظة، مثلاً: م"
        onChange={(event) => {
          onChange(event.target.value);
          setTyping(true);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        className={cn(inputClass(invalid), 'ps-10 pe-10')}
      />
      <ChevronDown
        className={cn('pointer-events-none absolute end-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted transition', showList && 'rotate-180')}
        aria-hidden
      />

      {showList && (
        <div className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
          {options.length ? (
            <ul ref={list} id={listId} role="listbox" aria-label="المحافظات" className="max-h-64 overflow-y-auto overscroll-contain p-1.5">
              {options.map((name, index) => (
                <li
                  key={name}
                  id={`${listId}-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={index === activeIndex}
                  onMouseDown={(event) => event.preventDefault()} // keeps the focus in the box
                  onClick={() => choose(name)}
                  onMouseMove={() => index !== activeIndex && setActive(index)}
                  className={cn(
                    'flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-[15px] transition-colors',
                    index === activeIndex ? 'bg-blush-50 text-ink' : 'text-ink-soft',
                    name === value && 'font-bold text-ink',
                  )}
                >
                  {name}
                  {name === value && <Check className="size-4 shrink-0 text-blush-600" aria-hidden />}
                </li>
              ))}
            </ul>
          ) : (
            <p id={listId} role="status" className="px-4 py-3 text-sm text-ink-muted">
              مفيش محافظة بالاسم ده — اكتب أول حروف اسم المحافظة
            </p>
          )}
        </div>
      )}
    </div>
  );
}
