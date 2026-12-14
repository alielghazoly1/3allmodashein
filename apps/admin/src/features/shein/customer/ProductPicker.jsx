import { useRef } from 'react';
import { toast } from 'sonner';
import { ClipboardCopy, Link2, MousePointerClick, Plus, Share2, ShoppingBag } from 'lucide-react';
import { formatNumber } from '@3allmoda/shared';
import { Alert, Button, Card } from '@3allmoda/ui';
import { useLinkParam } from '../hooks/useLinkParam';
import { useSheinReading } from '../hooks/useSheinReading';
import { LookupForm } from '../components/LookupForm';
import { MAX_PICKS } from './picksStorage';
import { pickOf, usePicks } from './usePicks';
import { ReadingPreview } from './ReadingPreview';
import { CustomerReadingError } from './CustomerReadingError';
import { ProductView } from './ProductView';
import { PicksList } from './PicksList';

/** What the paste box says to a customer. */
const WORDS = Object.freeze({
  label: 'لينك المنتج من شي إن',
  hint: 'في تطبيق شي إن: افتح المنتج ← زرار المشاركة ← نسخ اللينك، والصقه هنا.',
  submit: 'هات المنتج',
});

const STEPS = [
  { icon: Share2, text: 'افتح المنتج في تطبيق شي إن (السعودية) ودوس مشاركة.' },
  { icon: ClipboardCopy, text: 'اختار «نسخ اللينك» والصقه هنا.' },
  { icon: MousePointerClick, text: 'اختار اللون والمقاس — وضيف منتجات تانية لو حابب — وابعت لنا.' },
];

/** The first time: how to bring a product from SHEIN. */
function HowItWorks() {
  return (
    <Card className="p-4">
      <ol className="space-y-3">
        {STEPS.map(({ icon: Icon, text }, index) => (
          <li key={text} className="flex items-start gap-3 text-sm leading-relaxed text-ink-soft">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-blush-50 text-blush-600 ring-1 ring-blush-100">
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="pt-1">
              <span className="font-bold text-ink">{formatNumber(index + 1)}. </span>
              {text}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** The link being read, small (the product gets the screen), with the way to another product and to the order. */
function LinkBar({ link, onOther, picksCount, onShowOrder }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-white p-2 ps-3.5 shadow-soft ring-1 ring-line">
      <Link2 className="size-4 shrink-0 text-ink-muted" aria-hidden />
      <bdi dir="ltr" className="min-w-0 flex-1 truncate text-xs font-semibold text-ink-soft">
        {link.replace(/^https?:\/\//, '')}
      </bdi>
      {picksCount > 0 && (
        <Button size="sm" variant="ghost" icon={ShoppingBag} onClick={onShowOrder} aria-label={`طلبك: ${formatNumber(picksCount)} منتج`}>
          {formatNumber(picksCount)}
        </Button>
      )}
      <Button size="sm" variant="secondary" icon={Plus} onClick={onOther}>
        منتج تاني
      </Button>
    </div>
  );
}

/**
 * The customers' SHEIN tool — tried in the dashboard first: paste a product link from the Saudi store → its photos,
 * price, colours and sizes straight from SHEIN (the photo and name show at once) → pick → «أضف للطلب», as many
 * products as wanted → «ابعت الطلب». Products only: a bag link is refused before anything is spent. Everything comes
 * in props, so it can move to the customers' site as it is.
 *   <ProductPicker owner={user.id} rate={rate} onSend={(picks, clear) => …} />
 * teamNotes: the dashboard's trial shows the real reason of our own failures (a customer never sees them).
 * barClassName: where «أضف للطلب» sits on the customers' site (above its bottom navigation).
 */
export function ProductPicker({ owner, rate, onSend, teamNotes = false, barClassName }) {
  const [link, setLink] = useLinkParam();
  const reading = useSheinReading(link ? { link, productOnly: true } : null);
  const order = usePicks(owner);
  const top = useRef(null);
  const orderCard = useRef(null);
  const { state, result } = reading;

  const read = (next) => {
    if (next !== link) return setLink(next);
    if (state === 'failed') reading.retry(); // the same link again: read again only if it failed
  };

  const add = (picked) => {
    const outcome = order.add(pickOf(picked));
    if (outcome === 'full') {
      toast.error(`الطلب فيه ${formatNumber(MAX_PICKS)} منتج — ابعته الأول وابدأ طلب تاني`);
      return;
    }
    toast.success(outcome === 'more' ? 'زودنا الكمية في طلبك' : 'اتضاف لطلبك', { description: 'الصق لينك المنتج اللي بعده، أو ابعت الطلب.' });
    setLink(null);
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const remove = (pick) => {
    const index = order.picks.findIndex((line) => line.id === pick.id);
    order.remove(pick.id);
    toast('اتشال من طلبك', { action: { label: 'رجّعه', onClick: () => order.restore(pick, index) } });
  };

  let body = null;
  if (link) {
    if (!result) {
      body =
        state === 'failed' ? (
          <CustomerReadingError error={reading.error} onRetry={reading.retry} teamNote={teamNotes} />
        ) : (
          <ReadingPreview preview={reading.preview} startedAt={reading.startedAt} />
        );
    } else if (result.kind === 'product') {
      body = <ProductView key={`${result.product.goodsId}-${result.fetchedAt}`} product={result.product} rate={rate} onAdd={add} teamNotes={teamNotes} barClassName={barClassName} />;
    } else {
      body = (
        <Alert tone="warning" title="ده لينك سلة">
          ابعت لينك كل منتج لوحده: افتح المنتج نفسه في تطبيق شي إن ← مشاركة ← نسخ اللينك.
        </Alert>
      );
    }
  }

  return (
    <div className="space-y-4">
      <div ref={top} className="scroll-mt-24">
        {link ? (
          <LinkBar
            link={link}
            onOther={() => setLink(null)}
            picksCount={order.picks.length}
            onShowOrder={() => orderCard.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          />
        ) : (
          <LookupForm words={WORDS} onLookup={read} loading={state === 'starting'} />
        )}
      </div>

      {body}
      {!link && !order.picks.length && <HowItWorks />}

      <PicksList ref={orderCard} picks={order.picks} rate={rate} onQty={order.setQty} onRemove={remove} onSend={() => onSend(order.picks, order.clear)} />
    </div>
  );
}
