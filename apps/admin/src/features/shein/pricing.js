import { formatCount, formatMoney, formatNumber, formatRate, formatSar, planQuote, sarToEgp } from '@3allmoda/shared';

/**
 * «تسعير شي إن» — the numbers of the page, in one place (no React here).
 * SHEIN gives riyals; the page shows pounds at the owner's rate (sarToEgp, shared with the API), or riyals alone
 * while no rate is set.
 */

/** One piece in riyals: the chosen size's own price (some sizes cost more), else the product's. */
export const unitSar = (price, size) => size?.price ?? price?.sale ?? null;

/**
 * What the sizes in stock cost, in riyals: { min, max, varies } (null without priced sizes). SHEIN often prices sizes
 * differently (the real shirt of 2026-12-14: 51 to 56 riyals) — until a size is picked the page says «يبدأ من».
 */
export function sizePriceRange(sizes) {
  const prices = sizes.filter((size) => size.inStock && size.price != null).map((size) => size.price);
  if (!prices.length) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return { min, max, varies: min !== max };
}

/** The price before the discount still applies to the chosen size (SHEIN gives it for the product's own price only). */
export const keepsDiscount = (price, size) => !size || size.price == null || size.price === price?.sale;

/** "قطعة واحدة", "قطعتين", "3 قطع", "12 قطعة" */
export const PIECES = Object.freeze({ zero: '0 قطعة', one: 'قطعة واحدة', two: 'قطعتين', few: 'قطع', many: 'قطعة' });

/** What a price is shown as: pounds when there is a rate, riyals otherwise. */
export const shownPrice = (sar, rate) => {
  const egp = sarToEgp(sar, rate);
  return egp == null ? formatSar(sar) : formatMoney(egp);
};

/** A line of `qty` pieces: { sar, egp } (pounds of the line, to the piaster). */
export function lineTotal(sar, qty, rate) {
  if (sar == null) return { sar: null, egp: null };
  const lineSar = Math.round(sar * qty * 100) / 100;
  return { sar: lineSar, egp: sarToEgp(lineSar, rate) };
}

/**
 * Totals of the lines kept: { pieces, sar, egp, missing }
 * (the pounds are the sum of the lines shown, so the customer can add them up and find the same number).
 * missing — lines without a price (SHEIN gave none): not counted, the page says so.
 */
export function totalsOf(lines, rate) {
  let pieces = 0;
  let sar = 0;
  let egp = 0;
  let missing = 0;
  for (const line of lines) {
    if (line.sar == null) {
      missing += 1;
      continue;
    }
    const total = lineTotal(line.sar, line.qty, rate);
    pieces += line.qty;
    sar += total.sar;
    egp += total.egp ?? 0;
  }
  const round = (value) => Math.round(value * 100) / 100;
  return { pieces, sar: round(sar), egp: rate ? round(egp) : null, missing };
}

/* ───────────── the text copied for the customer (WhatsApp / Instagram) ───────────── */

/** { sar, egp } (a line or the totals) → its pounds when known, else its riyals. */
export const shownAmount = ({ sar, egp }) => (egp != null ? formatMoney(egp) : formatSar(sar));

/** The summary of one product as chosen: name, colour / size, quantity, price and total — and its deposit plans. */
export function productSummary({ product, size, qty, rate, plans = [] }) {
  const unit = unitSar(product.price, size);
  const total = lineTotal(unit, qty, rate);
  const details = [product.color && `اللون: ${product.color}`, size && `المقاس: ${size.label}`, `الكمية: ${formatNumber(qty)}`].filter(Boolean);
  const options = planLines(total.sar, plans);
  return [
    product.name,
    details.join(' — '),
    `سعر القطعة: ${shownPrice(unit, rate)}`,
    qty > 1 && `الإجمالي: ${shownAmount(total)}`,
    product.link,
    options.length && ['', 'طرق الدفع:', ...options].join('\n'),
  ]
    .filter(Boolean)
    .join('\n');
}

/* ───────────── the customers' order («طلبك»): what the team receives ───────────── */

/** "‏56.00 ر.س.‏ = ‏742.00 ج.م.‏" (the riyals alone without a rate): the team checks riyals in SHEIN, the customer pays pounds. */
const riyalsAndPounds = (sar, rate) => {
  const egp = sarToEgp(sar, rate);
  return egp == null ? formatSar(sar) : `${formatSar(sar)} = ${formatMoney(egp)}`;
};

/**
 * The riyals of an order under each deposit plan: what it comes to, what is paid first and what is left on delivery.
 *   planLines(100, [{ percent: 50, rate: 14 }]) → ['مقدم 50% (الريال بـ 14 ج.م): الإجمالي 1,400 ج.م — تدفع 700 ج.م دلوقتي و700 ج.م عند الاستلام']
 */
export function planLines(sar, plans = []) {
  return plans
    .map((plan) => ({ plan, quote: planQuote(sar, plan) }))
    .filter(({ quote }) => quote)
    .map(
      ({ plan, quote }) =>
        `مقدم ${plan.percent}% (الريال بـ ${formatRate(plan.rate)}): الإجمالي ${formatMoney(quote.total)} — تدفع ${formatMoney(quote.deposit)} دلوقتي${quote.remaining > 0 ? ` و${formatMoney(quote.remaining)} عند الاستلام` : ''}`,
    );
}

/**
 * What a customer sends: one block per product (name, colour / size / quantity, prices, link), then the total — and,
 * with deposit plans, what it comes to under each of them.
 *   picksSummary([{ name, color, size: { label }, qty, sar, link }], 13.25, [{ percent: 50, rate: 14 }])
 */
export function picksSummary(picks, rate, plans = []) {
  const totals = totalsOf(picks, rate);
  const blocks = picks.map((pick, index) => {
    const details = [pick.color && `اللون: ${pick.color}`, pick.size && `المقاس: ${pick.size.label}`, `الكمية: ${formatNumber(pick.qty)}`].filter(Boolean);
    return [
      `${formatNumber(index + 1)}) ${pick.name}`,
      details.join(' — '),
      pick.sar == null ? 'السعر مش ظاهر في شي إن' : `سعر القطعة: ${riyalsAndPounds(pick.sar, rate)}`,
      pick.sar != null && pick.qty > 1 && `الإجمالي: ${riyalsAndPounds(lineTotal(pick.sar, pick.qty, rate).sar, rate)}`,
      pick.link,
    ]
      .filter(Boolean)
      .join('\n');
  });
  const total = `الإجمالي (${formatCount(totals.pieces, PIECES)}): ${formatSar(totals.sar)}${totals.egp != null ? ` = ${formatMoney(totals.egp)}` : ''}`;
  const options = planLines(totals.sar, plans);
  return [...blocks, total, ...(options.length ? [['طرق الدفع:', ...options].join('\n')] : [])].join('\n\n');
}
