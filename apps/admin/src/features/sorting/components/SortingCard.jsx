import { ScanLine } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@3allmoda/ui';
import { FoundPhotos } from './FoundPhotos';
import { Progress } from './Progress';

/** On the order's page while it waits to be sorted: its pieces, first of all, each marked «لقيتها». */
export function SortingCard({ order, onComplete }) {
  const { photos } = order.sorting;
  const desk = { id: order.id, code: order.code, customer: order.customer, batch: order.batch, text: order.request?.text ?? '', photos, foundCount: photos.filter((photo) => photo.found).length };
  return (
    <Card id="order-sorting">
      <CardHeader icon={ScanLine} title="قطع الأوردر" action={<Progress found={desk.foundCount} total={photos.length} className="w-36" />} />
      <CardBody>
        <FoundPhotos order={desk} onComplete={onComplete} />
      </CardBody>
    </Card>
  );
}
