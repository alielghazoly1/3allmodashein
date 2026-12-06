import { useMemo } from 'react';
import { splitTextByLinks } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';

/**
 * What a customer wrote, as they wrote it (lines kept), with their SHEIN links clickable. Any other address stays plain
 * text: nobody — customer or team — is ever sent somewhere else by a click.
 */
export function LinkifiedText({ text, className }) {
  const parts = useMemo(() => splitTextByLinks(text), [text]);
  return (
    <p className={cn('leading-relaxed whitespace-pre-line wrap-anywhere', className)}>
      {parts.map((part, index) => {
        if (part.href === undefined) return part.text;
        if (!part.href) {
          return (
            <bdi key={index} dir="ltr" className="break-all text-ink-muted" title="لينك مش من SHEIN">
              {part.text}
            </bdi>
          );
        }
        return (
          <a
            key={index}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            dir="ltr"
            className="break-all font-semibold text-blush-700 underline decoration-blush-300 underline-offset-2 hover:text-blush-800 hover:decoration-blush-500"
          >
            {part.text}
          </a>
        );
      })}
    </p>
  );
}
