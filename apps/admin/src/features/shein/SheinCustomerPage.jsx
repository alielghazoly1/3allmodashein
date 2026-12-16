import { useState } from 'react';
import { Coins, PlugZap, Smartphone } from 'lucide-react';
import { Alert, ErrorAlert, PageHeader, useDocumentTitle } from '@3allmoda/ui';
import { useAuth } from '../auth/useAuth';
import { useGetSheinStatusQuery } from './sheinApi';
import { SheinTabs } from './components/SheinTabs';
import { ProductPicker } from './customer/ProductPicker';
import { TrialSendDialog } from './customer/TrialSendDialog';

/**
 * «زي العميل» — the customers' SHEIN tool tried in the dashboard before it goes on the customers' site: the same
 * screen, in a phone's width. «ابعت الطلب» shows what the team will receive instead of sending it.
 */
export default function SheinCustomerPage() {
  useDocumentTitle('شي إن — زي العميل');
  const { user } = useAuth();
  const status = useGetSheinStatusQuery();
  const rate = status.data?.rate ?? null;
  const plans = status.data?.plans;
  const [sent, setSent] = useState(null); // { picks, clear } while the dialog is open

  return (
    <>
      <PageHeader title="شي إن — زي العميل" description="الأداة زي ما العميل هيشوفها على موبايله: يلصق لينك منتج، يختار اللون والمقاس، ويبعت لنا." />
      <SheinTabs />

      <div className="mx-auto max-w-md space-y-4">
        {status.data?.connected === false && (
          <Alert tone="warning" icon={PlugZap} title="خدمة قراءة لينكات شي إن لسه مش متوصلة">
            حط مفتاح Crawlora من «تسعير للفريق» ← كارت «مفتاح Crawlora».
          </Alert>
        )}
        {status.data && rate == null && (
          <Alert tone="info" icon={Coins} title="لسه محددناش سعر الريال">
            الأسعار هتظهر بالريال بس — حدده من «تسعير للفريق».
          </Alert>
        )}
        {status.isError && <ErrorAlert error={status.error} onRetry={status.refetch} />}

        <p className="flex items-center gap-2 px-1 text-xs font-semibold text-ink-muted">
          <Smartphone className="size-4 shrink-0" aria-hidden />
          جربها من موبايلك — هي معمولة للموبايل الأول.
        </p>

        <ProductPicker key={user.id} owner={user.id} rate={rate} plans={plans} onSend={(picks, clear) => setSent({ picks, clear })} teamNotes />
      </div>

      <TrialSendDialog
        open={Boolean(sent)}
        picks={sent?.picks ?? []}
        rate={rate}
        plans={plans}
        onClose={() => setSent(null)}
        onClear={() => {
          sent?.clear();
          setSent(null);
        }}
      />
    </>
  );
}
