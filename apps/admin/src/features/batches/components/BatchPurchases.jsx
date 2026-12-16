import { useEffect, useState } from 'react';
import { CreditCard, Eye, EyeOff, Wallet } from 'lucide-react';
import { formatSar } from '@3allmoda/shared';
import { Button, Card, CardBody, CardHeader, CopyButton, notifyError } from '@3allmoda/ui';
import { useRevealBatchCardsMutation } from '../batchesApi';

/** A card shown in full goes back to its last 4 after this long (and when the page is left). */
const SHOWN_FOR_MS = 60_000;

/** "1234567890AB" → "1234 5678 90AB": read aloud or typed without a mistake. */
const groupsOfFour = (card) => card.replace(/(.{4})(?=.)/g, '$1 ');

/** The cards in full, asked for (each time in the GSH's log) — for a minute, then hidden again. */
function useShownCards(batchId) {
  const [reveal, { isLoading }] = useRevealBatchCardsMutation();
  const [cards, setCards] = useState(null); // { [rowId]: card | null (unreadable) }

  useEffect(() => {
    if (!cards) return undefined;
    const timer = setTimeout(() => setCards(null), SHOWN_FOR_MS);
    return () => clearTimeout(timer);
  }, [cards]);

  const show = async () => {
    try {
      const list = await reveal(batchId).unwrap();
      setCards(Object.fromEntries(list.map((row) => [row.id, row.card])));
    } catch (err) {
      notifyError(err);
    }
  };
  return { cards, show, hide: () => setCards(null), isLoading };
}

function CardLine({ row, cards, index }) {
  if (!row.card) return <span>من غير بطاقة هدية</span>;
  const shown = cards && row.id in cards;
  if (shown && cards[row.id] === null) return <span className="text-amber-700">البطاقة دي مش مقروءة — اكتبها تاني من «تعديل»</span>;
  if (shown) {
    return (
      <>
        <bdi dir="ltr" className="font-mono text-sm font-bold text-ink">
          {groupsOfFour(cards[row.id])}
        </bdi>
        <CopyButton value={cards[row.id]} label={`نسخ رقم البطاقة ${index + 1}`} className="size-7" />
      </>
    );
  }
  return (
    <span>
      بطاقة الهدية{' '}
      <bdi dir="ltr" className="font-mono font-bold text-ink-soft">
        {row.card.hint}
      </bdi>
    </span>
  );
}

/**
 * What a GSH cost: each SHEIN number with its riyals and the gift card it was paid with (its last 4 — the whole number
 * on request, for a minute, logged), and «المبلغ المدفوع بالريال», their sum. For the people who see GSH money.
 */
export function BatchPurchasesCard({ batch }) {
  const { cards, show, hide, isLoading } = useShownCards(batch.id);
  const hasCards = batch.purchases.some((row) => row.card);

  return (
    <Card>
      <CardHeader
        icon={Wallet}
        title="المدفوع على الـ GSH"
        description="كل رقم GSH، اتصرف عليه كام ريال، واتدفع بأنهي بطاقة هدية."
        action={
          hasCards ? (
            cards ? (
              <Button size="sm" variant="secondary" icon={EyeOff} onClick={hide}>
                إخفاء البطايق
              </Button>
            ) : (
              <Button size="sm" variant="secondary" icon={Eye} loading={isLoading} onClick={show}>
                إظهار البطايق
              </Button>
            )
          ) : null
        }
      />
      <CardBody className="pt-3">
        <ol className="divide-y divide-line/70">
          {batch.purchases.map((row, index) => (
            <li key={row.id ?? row.number} className="py-2.5 first:pt-0">
              <div className="flex items-center gap-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-fuchsia-50 text-[11px] font-bold text-fuchsia-700 tabular-nums">{index + 1}</span>
                <bdi dir="ltr" className="min-w-0 flex-1 truncate font-mono text-sm font-bold">
                  {row.number}
                </bdi>
                <CopyButton value={row.number} label={`نسخ رقم الـ GSH ${index + 1}`} className="size-7" />
                {row.amountSar != null ? (
                  <b className="shrink-0 tabular-nums">{formatSar(row.amountSar)}</b>
                ) : (
                  <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">من غير مبلغ</span>
                )}
              </div>
              <p className="ms-8 mt-1 flex min-h-7 items-center gap-1.5 text-xs text-ink-muted">
                <CreditCard className="size-3.5 shrink-0" aria-hidden />
                <CardLine row={row} cards={cards} index={index} />
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 px-3 py-2.5 ring-1 ring-emerald-200/80">
          <span className="text-sm font-bold text-emerald-950">المبلغ المدفوع بالريال</span>
          <b className="text-lg font-extrabold text-emerald-900 tabular-nums">{formatSar(batch.totalSar ?? 0)}</b>
        </p>
        {cards && <p className="mt-2 text-xs text-ink-muted">البطايق هتستخبى تاني لوحدها بعد دقيقة — وكل مرة بتظهر بتتسجل في سجل الـ GSH.</p>}
      </CardBody>
    </Card>
  );
}
