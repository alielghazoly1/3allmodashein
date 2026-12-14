import { useState } from 'react';
import { Check, Ruler } from 'lucide-react';
import { Button, Modal, Skeleton } from '@3allmoda/ui';
import { useSheinReading } from '../hooks/useSheinReading';
import { ReadingError } from './ReadingError';
import { ReadingProgress } from './ReadingProgress';
import { SizePicker } from './SizePicker';

/** The sizes, once SHEIN answered (its own component: the picked size starts from the current one). */
function SizeChoice({ product, item, current, rate, onPick, onClose }) {
  const customerSize = product.sizes.find((size) => item.options.includes(size.label));
  const [sizeKey, setSizeKey] = useState(current?.key ?? customerSize?.key ?? null);
  const size = product.sizes.find((entry) => entry.key === sizeKey) ?? null;

  const pick = () => {
    // back to what the customer chose = no change
    onPick(!size || size.key === customerSize?.key ? null : { key: size.key, label: size.label, price: size.price, replaces: customerSize?.label ?? null });
    onClose();
  };

  return (
    <div className="space-y-5">
      {customerSize && (
        <p className="text-sm text-ink-soft">
          العميل اختار <bdi dir="ltr" className="font-bold text-ink">{customerSize.label}</bdi>
        </p>
      )}
      <SizePicker sizes={product.sizes} value={sizeKey} onChange={setSizeKey} basePrice={item.price.sale} rate={rate} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          إلغاء
        </Button>
        <Button icon={Check} onClick={pick} disabled={!product.sizes.length}>
          {size && size.key !== customerSize?.key ? `غيّر لـ ${size.label}` : 'سيب مقاس العميل'}
        </Button>
      </div>
    </div>
  );
}

/**
 * Another size for a bag item: the item's product is read from SHEIN by its id (about a minute the first time, then
 * kept half an hour) and its sizes are shown with their stock.
 */
export function SizeDialog({ item, current, rate, onPick, onClose }) {
  const open = Boolean(item);
  const reading = useSheinReading(item?.goodsId ? { goodsId: item.goodsId } : null);
  const product = reading.result?.product;

  return (
    <Modal open={open} onClose={onClose} icon={Ruler} title="تغيير المقاس" description={item?.name}>
      {!open ? null : product ? (
        <SizeChoice key={item.key} product={product} item={item} current={current} rate={rate} onPick={onPick} onClose={onClose} />
      ) : reading.state === 'failed' ? (
        <ReadingError error={reading.error} onRetry={reading.retry} title="مقدرناش نجيب المقاسات" />
      ) : (
        <div className="space-y-4" aria-busy>
          <ReadingProgress kind="product" startedAt={reading.startedAt} title="بنجيب المقاسات من شي إن" compact />
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-11 w-14 rounded-2xl" />
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
