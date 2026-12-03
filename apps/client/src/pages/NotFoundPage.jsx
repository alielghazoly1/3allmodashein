import { Link } from 'react-router';
import { SearchX } from 'lucide-react';
import { Button, EmptyState, useDocumentTitle } from '@3allmoda/ui';

export default function NotFoundPage() {
  useDocumentTitle('الصفحة غير موجودة');
  return (
    <div className="grid min-h-dvh place-items-center bg-brand-glow p-6">
      <EmptyState
        icon={SearchX}
        title="الصفحة دي مش موجودة"
        description="ممكن يكون الرابط غلط أو الصفحة اتنقلت."
        action={
          <Button as={Link} to="/">
            الرجوع للرئيسية
          </Button>
        }
      />
    </div>
  );
}
