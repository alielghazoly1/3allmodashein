import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ClipboardPaste, Link2, ScanSearch } from 'lucide-react';
import { extractLinks, normalizeProductLink, sheinLookupSchema } from '@3allmoda/shared';
import { Button, Card, CardBody, Field, Input } from '@3allmoda/ui';

/** The first SHEIN link of a pasted text (the SHEIN app shares a sentence + the link). */
const sheinLinkIn = (text) => extractLinks(text).map(normalizeProductLink).find(Boolean) ?? null;

/** What the form says to the team (the customers' tool passes its own words). */
const TEAM_WORDS = Object.freeze({
  label: 'لينك المنتج أو السلة من شي إن السعودية',
  hint: 'من تطبيق شي إن: افتح المنتج أو السلة ← مشاركة ← نسخ اللينك. ينفع تلصق الرسالة كلها.',
  submit: 'هات المنتجات',
});

/**
 * Paste a product or bag link from SHEIN (or the whole message the app shares): only the link is kept, and pasting
 * reads it right away.
 *   <LookupForm key={link} defaultLink={link} onLookup={(link) => …} loading={starting} />
 *   <LookupForm words={{ label, hint, submit }} … />   (the customers' tool)
 */
export function LookupForm({ defaultLink = '', onLookup, loading = false, disabled = false, words = TEAM_WORDS }) {
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({ resolver: zodResolver(sheinLookupSchema), defaultValues: { link: defaultLink } });

  const submit = handleSubmit(({ link }) => onLookup(link));

  const readPasted = (text) => {
    const link = sheinLinkIn(text);
    if (!link) return false;
    setValue('link', link, { shouldValidate: false });
    if (!disabled && !loading) submit();
    return true;
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!readPasted(text)) toast.error('مفيش لينك شي إن في اللي متنسخ — انسخ اللينك من زرار المشاركة في شي إن');
    } catch {
      toast.error('المتصفح مش سامح بالقراية من الحافظة — الصق اللينك بإيدك في الخانة');
    }
  };

  return (
    <Card>
      <CardBody>
        <form onSubmit={submit} noValidate className="space-y-3">
          <Field
            label={words.label}
            htmlFor="sheinLink"
            error={errors.link?.message}
            hint={words.hint}
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="min-w-0 flex-1">
                <Input
                  id="sheinLink"
                  dir="ltr"
                  icon={Link2}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="https://onelink.shein.com/…"
                  invalid={Boolean(errors.link)}
                  {...register('link')}
                  onPaste={(event) => {
                    if (readPasted(event.clipboardData.getData('text'))) event.preventDefault();
                  }}
                />
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="secondary" size="icon" className="size-12" icon={ClipboardPaste} onClick={pasteFromClipboard} aria-label="الصق من الحافظة" title="الصق من الحافظة" />
                <Button type="submit" size="lg" icon={ScanSearch} loading={loading} disabled={disabled} className="h-12 flex-1 sm:flex-none">
                  {words.submit}
                </Button>
              </div>
            </div>
          </Field>
        </form>
      </CardBody>
    </Card>
  );
}
