import { useFieldArray } from 'react-hook-form';
import { toast } from 'sonner';
import { CircleAlert, Link2, Plus, Trash2 } from 'lucide-react';
import { ORDER_LIMITS, extractLinks } from '@3allmoda/shared';
import { Button, Input } from '@3allmoda/ui';

/**
 * Dynamic list of SHEIN links (react-hook-form field array).
 * Pasting a whole share message (text + one or more links) extracts the links automatically.
 */
export function LinksField({ control, register, setValue, errors }) {
  const { fields, append, remove } = useFieldArray({ control, name: 'links' });
  const canAdd = fields.length < ORDER_LIMITS.maxLinks;
  const listError = errors?.message ?? errors?.root?.message;

  const handlePaste = (index) => (event) => {
    const found = extractLinks(event.clipboardData.getData('text'));
    if (found.length === 0) return; // normal paste

    event.preventDefault();
    const [first, ...rest] = found;
    setValue(`links.${index}.value`, first, { shouldValidate: true, shouldDirty: true });

    const room = ORDER_LIMITS.maxLinks - fields.length;
    const extra = rest.slice(0, room);
    if (extra.length) {
      append(extra.map((value) => ({ value })), { shouldFocus: false });
      toast.success(`تم إضافة ${extra.length + 1} لينكات من النص اللي نسخته`);
    }
  };

  return (
    <div className="space-y-3">
      {fields.map((field, index) => {
        const error = errors?.[index]?.value?.message;
        return (
          <div key={field.id} className="animate-fade-up">
            <div className="flex items-center gap-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-cream-200 text-xs font-bold text-ink-soft tabular-nums">
                {index + 1}
              </span>
              <Input
                type="url"
                inputMode="url"
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                icon={Link2}
                placeholder="https://ar.shein.com/..."
                invalid={Boolean(error)}
                onPaste={handlePaste(index)}
                aria-label={`لينك رقم ${index + 1}`}
                className="text-start"
                {...register(`links.${index}.value`)}
              />
              {fields.length > 1 && (
                <Button variant="ghost" size="icon" onClick={() => remove(index)} aria-label="حذف اللينك" className="text-ink-muted hover:text-rose-600">
                  <Trash2 className="size-[18px]" />
                </Button>
              )}
            </div>
            {error && (
              <p role="alert" className="ms-11 mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-rose-600">
                <CircleAlert className="size-3.5 shrink-0" />
                {error}
              </p>
            )}
          </div>
        );
      })}

      {listError && <p className="text-[13px] font-medium text-rose-600">{listError}</p>}

      <div className="flex items-center justify-between gap-3 pt-1">
        <Button variant="secondary" size="sm" icon={Plus} disabled={!canAdd} onClick={() => append({ value: '' })}>
          إضافة لينك تاني
        </Button>
        <span dir="ltr" className="text-xs text-ink-muted tabular-nums">
          {fields.length} / {ORDER_LIMITS.maxLinks}
        </span>
      </div>
    </div>
  );
}
