import { Outlet } from 'react-router';
import { ReceiptText, ShieldCheck, Truck } from 'lucide-react';
import { BRAND } from '@3allmoda/shared';
import { BrandName, InstagramIcon, LogoMark, WhatsAppIcon } from '@3allmoda/ui';
import { LOGO_URL } from '../../../config';

const FEATURES = [
  { icon: ReceiptText, title: 'أكّد طلبك في دقيقة', text: 'ارفع صورة وصل الدفع ولينكات منتجاتك من موبايلك.' },
  { icon: Truck, title: 'تابع طلبك خطوة بخطوة', text: 'من تأكيد الدفع لحد ما يوصل باب بيتك.' },
  { icon: WhatsAppIcon, title: 'تواصل سريع على واتساب', text: 'لو احتجنا أي حاجة هنكلمك على رقمك.' },
  { icon: ShieldCheck, title: 'بياناتك في أمان', text: 'كلمة المرور متشفرة وكل بياناتك محمية.' },
];

export default function AuthLayout() {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Brand panel — desktop */}
      <aside className="relative hidden overflow-hidden bg-ink text-cream-50 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{
            backgroundImage:
              'radial-gradient(38rem 26rem at 100% 0%, rgb(194 78 114 / 0.45), transparent 60%), radial-gradient(30rem 22rem at 0% 100%, rgb(201 160 85 / 0.30), transparent 60%)',
          }}
          aria-hidden
        />
        <div className="relative flex items-center gap-3">
          <LogoMark src={LOGO_URL} className="size-12" />
          <BrandName className="text-2xl text-cream-50" />
        </div>

        <div className="relative max-w-md">
          <p className="text-sm font-semibold tracking-wide text-gold-300">{BRAND.tagline}</p>
          <h2 className="mt-3 text-4xl leading-tight font-extrabold xl:text-[44px]">
            طلبك متابَع معاك
            <span className="block bg-linear-to-l from-blush-300 to-gold-300 bg-clip-text text-transparent">لحد باب بيتك</span>
          </h2>
          <ul className="mt-10 space-y-5">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/8 text-gold-300 ring-1 ring-white/10">
                  <Icon className="size-5" />
                </span>
                <div>
                  <p className="font-bold">{title}</p>
                  <p className="mt-0.5 text-sm text-cream-50/65">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <a
          href={BRAND.instagram}
          target="_blank"
          rel="noopener noreferrer"
          className="relative inline-flex w-fit items-center gap-2 text-sm text-cream-50/70 transition hover:text-cream-50"
        >
          <InstagramIcon className="size-4" />
          <span dir="ltr">@{BRAND.name}</span>
        </a>
      </aside>

      {/* Form side */}
      <main className="flex min-h-dvh flex-col bg-brand-glow">
        <div className="flex justify-center pt-10 lg:hidden">
          <div className="flex flex-col items-center gap-2">
            <LogoMark src={LOGO_URL} className="size-16 shadow-lift" />
            <BrandName className="text-2xl" />
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-8 sm:py-12">
          <div className="w-full max-w-md animate-fade-up">
            <Outlet />
          </div>
        </div>
        <p className="pb-6 text-center text-xs text-ink-muted">
          © {new Date().getFullYear()} <span dir="ltr">{BRAND.name}</span>
        </p>
      </main>
    </div>
  );
}
