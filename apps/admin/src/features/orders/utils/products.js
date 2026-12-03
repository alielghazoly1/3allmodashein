import { describeSheinLink } from '@3allmoda/shared';

/**
 * The order's real product list: the customer's links, where every split bag link is
 * replaced by the products inside it.
 *   → { splits: Map(index → split), items: [{ link, qty, note, index }], products, pieces, bagsToSplit }
 */
export function orderProducts(order) {
  const splits = new Map((order.linkSplits ?? []).map((split) => [split.index, split]));
  const items = order.links.flatMap((link, index) => {
    const split = splits.get(index);
    return split ? split.products.map((product) => ({ ...product, index })) : [{ link, qty: 1, note: '', index }];
  });

  return {
    splits,
    items,
    products: items.length,
    pieces: items.reduce((sum, item) => sum + (item.qty ?? 1), 0),
    // links that aren't a single product page (bags, share links) and haven't been split yet
    bagsToSplit: order.links.filter((link, index) => !splits.has(index) && describeSheinLink(link).kind !== 'product').length,
  };
}
