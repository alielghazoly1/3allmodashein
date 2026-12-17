import { useId } from 'react';
import { X } from 'lucide-react';
import { cn } from '../utils/cn.js';
import { useNativeDialog } from '../hooks/useNativeDialog.js';

const SIZES = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

/**
 * Accessible dialog built on the native <dialog> element.
 *   <Modal open={isOpen} onClose={close} title="…" footer={<Button>…</Button>}>…</Modal>
 */
export function Modal({ open, onClose, title, description, icon: Icon, size = 'md', footer, className, children }) {
  const ref = useNativeDialog(open);
  const titleId = useId();

  return (
    <dialog
      ref={ref}
      aria-labelledby={title ? titleId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
      className={cn(
        'm-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] overflow-visible bg-transparent p-0 text-ink backdrop:bg-ink/45 backdrop:backdrop-blur-[2px]',
        SIZES[size],
      )}
    >
      {open && (
        <div className={cn('flex max-h-[calc(100dvh-1.5rem)] animate-pop flex-col overflow-hidden rounded-3xl bg-white shadow-2xl', className)}>
          <div className="flex items-start gap-3 px-5 pt-5 pb-4 sm:px-6">
            {Icon && (
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-blush-50 text-blush-600 ring-1 ring-blush-100">
                <Icon className="size-5" aria-hidden />
              </span>
            )}
            <div className="min-w-0 flex-1 pt-0.5">
              <h2 id={titleId} className="text-lg font-bold">{title}</h2>
              {description && <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid size-9 shrink-0 place-items-center rounded-xl text-ink-muted transition hover:bg-cream-200 hover:text-ink"
              aria-label="إغلاق"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 pb-5 sm:px-6">{children}</div>
          {footer && (
            <div className="flex flex-wrap-reverse items-center justify-end gap-2 border-t border-line bg-cream-50 px-5 py-4 sm:px-6">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
