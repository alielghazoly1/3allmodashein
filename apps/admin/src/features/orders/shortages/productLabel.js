import { describeSheinLink } from '@3allmoda/shared';

/** How a product of the order is named in a line: its name from the SHEIN link, else its note, else by photo. */
export function productLabel(product) {
  const info = product.link ? describeSheinLink(product.link) : null;
  if (info?.title) return info.title;
  if (product.note) return product.note.split('\n')[0].slice(0, 60);
  if (info?.goodsId) return `منتج #${info.goodsId}`;
  return product.images?.length ? 'منتج بالصورة' : 'منتج';
}
