import { clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const twMerge = extendTailwindMerge({
  extend: { theme: { shadow: ['soft', 'lift'] } },
});

/** Joins class names and resolves Tailwind conflicts: cn('px-2', cond && 'px-4') → 'px-4' */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
