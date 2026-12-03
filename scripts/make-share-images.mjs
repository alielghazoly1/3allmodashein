/**
 * Link-preview images (WhatsApp, Facebook, Instagram, Telegram, X) and home-screen icons, drawn in the brand style.
 *   apps/client/public/og-image.jpg        1200×630 — shown when someone shares the site link
 *   apps/admin/public/og-image.jpg         1200×630 — the team dashboard link
 *   apps/{client,admin}/public/apple-touch-icon.png  180×180 — "add to home screen" on iPhone
 *
 * Run again after changing the brand (e.g. when the original logo file arrives): node scripts/make-share-images.mjs
 * Uses the Playwright browser the e2e tests already install.
 */
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const font = (pkg, file) => `data:font/woff2;base64,${readFileSync(`${root}node_modules/@fontsource-variable/${pkg}/files/${file}`).toString('base64')}`;

const FONTS = `
  @font-face { font-family: Cairo; font-weight: 200 1000; src: url(${font('cairo', 'cairo-arabic-wght-normal.woff2')}); unicode-range: U+0600-06FF, U+0750-077F, U+FB50-FDFF, U+FE70-FEFF, U+200C-200F; }
  @font-face { font-family: Cairo; font-weight: 200 1000; src: url(${font('cairo', 'cairo-latin-wght-normal.woff2')}); unicode-range: U+0000-00FF, U+2000-206F; }
  @font-face { font-family: Playfair; font-weight: 400 900; font-style: italic; src: url(${font('playfair-display', 'playfair-display-latin-wght-italic.woff2')}); }
  @font-face { font-family: Playfair; font-weight: 400 900; font-style: normal; src: url(${font('playfair-display', 'playfair-display-latin-wght-normal.woff2')}); }
`;

/** The "3M" monogram — same drawing as LogoMark in packages/ui. */
const mark = (size, { background = '#fbf3ea' } = {}) => `
  <svg viewBox="0 0 64 64" width="${size}" height="${size}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ecd7a4"/><stop offset=".5" stop-color="#c9a055"/><stop offset="1" stop-color="#a67835"/>
    </linearGradient></defs>
    <rect width="64" height="64" rx="18" fill="${background}"/>
    <rect x=".75" y=".75" width="62.5" height="62.5" rx="17.25" fill="none" stroke="url(#g)" stroke-opacity=".6" stroke-width="1.5"/>
    <text x="36.5" y="45" text-anchor="middle" font-family="Playfair" font-weight="600" font-size="33" fill="#fffaf3" stroke="url(#g)" stroke-width="1.4">M</text>
    <text x="22" y="44" text-anchor="middle" font-family="Playfair" font-style="italic" font-weight="700" font-size="35" fill="#f2b3c4" stroke="url(#g)" stroke-width="1.1">3</text>
  </svg>`;

const check = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;

function card({ dark, eyebrow, title, text, points, footer }) {
  const c = dark
    ? { bg: '#2a1f24', glowA: 'rgba(194,78,114,.38)', glowB: 'rgba(201,160,85,.26)', ink: '#fffaf3', soft: '#e6d6dc', brand: '#fffaf3', accent: '#f2b3c4', chip: 'rgba(255,250,243,.08)', chipLine: 'rgba(234,215,170,.35)', tick: '#ead7aa', markBg: '#3a2c32' }
    : { bg: '#fdf8f1', glowA: 'rgba(242,179,196,.55)', glowB: 'rgba(234,215,170,.6)', ink: '#2a1f24', soft: '#5c4b52', brand: '#2a1f24', accent: '#c24e72', chip: '#ffffff', chipLine: '#f8cdda', tick: '#c24e72', markBg: '#fbf3ea' };
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>
    ${FONTS}
    * { margin: 0; box-sizing: border-box; }
    html, body { width: 1200px; height: 630px; overflow: hidden; }
    .bg { position: absolute; inset: 0; overflow: hidden; }
    body { background: ${c.bg}; font-family: Cairo, sans-serif; color: ${c.ink}; position: relative; }
    .glow { position: absolute; border-radius: 50%; filter: blur(10px); }
    .a { width: 620px; height: 620px; left: -140px; top: -170px; background: radial-gradient(circle, ${c.glowA}, transparent 68%); }
    .b { width: 560px; height: 560px; left: 160px; bottom: -330px; background: radial-gradient(circle, ${c.glowB}, transparent 70%); }
    .frame { position: absolute; inset: 26px; border-radius: 40px; border: 1.5px solid ${c.chipLine}; }
    .wrap { position: absolute; inset: 0; display: flex; align-items: center; gap: 64px; padding: 0 92px; }
    .text { flex: 1; min-width: 0; }
    .brand { font-family: Playfair; font-style: italic; font-weight: 600; font-size: 34px; color: ${c.brand}; direction: ltr; text-align: right; letter-spacing: -.5px; }
    .brand span { color: ${c.accent}; }
    .eyebrow { margin-top: 26px; display: inline-block; font-size: 22px; font-weight: 700; color: ${c.accent}; }
    h1 { margin-top: 6px; font-size: 58px; line-height: 1.22; font-weight: 800; letter-spacing: -.5px; }
    p { margin-top: 16px; font-size: 25px; line-height: 1.6; color: ${c.soft}; font-weight: 500; max-width: 640px; }
    ul { list-style: none; padding: 0; margin-top: 30px; display: flex; gap: 14px; flex-wrap: wrap; }
    li { display: flex; align-items: center; gap: 8px; padding: 10px 20px 10px 22px; border-radius: 999px; background: ${c.chip}; border: 1.5px solid ${c.chipLine}; font-size: 22px; font-weight: 700; }
    li svg { color: ${c.tick}; }
    .side { display: flex; flex-direction: column; align-items: center; gap: 22px; }
    .mark { border-radius: 64px; box-shadow: 0 30px 70px -20px rgba(162,60,94,.45), 0 0 0 10px ${dark ? 'rgba(255,250,243,.04)' : 'rgba(255,255,255,.7)'}; }
    .mark svg { display: block; border-radius: 64px; }
    .handle { font-size: 21px; font-weight: 700; color: ${c.soft}; direction: ltr; }
  </style></head><body>
    <div class="bg"><div class="glow a"></div><div class="glow b"></div></div><div class="frame"></div>
    <div class="wrap">
      <div class="text">
        <div class="brand">3allmoda<span>shein</span></div>
        <div class="eyebrow">${eyebrow}</div>
        <h1>${title}</h1>
        <p>${text}</p>
        <ul>${points.map((point) => `<li>${check}${point}</li>`).join('')}</ul>
      </div>
      <div class="side">
        <div class="mark">${mark(300, { background: c.markBg })}</div>
        <div class="handle">${footer}</div>
      </div>
    </div>
  </body></html>`;
}

const icon = (background) => `<!doctype html><html><head><style>${FONTS} *{margin:0} body{width:180px;height:180px;background:${background}}</style></head>
  <body>${mark(180, { background })}</body></html>`;

const IMAGES = [
  {
    out: 'apps/client/public/og-image.jpg',
    html: card({
      eyebrow: 'طلبات SHEIN لحد باب بيتك',
      title: 'أكّد طلبك وتابعه<br>خطوة بخطوة',
      text: 'ارفع وصل الدفع ولينكات المنتجات، واعرف طلبك وصل لفين لحظة بلحظة.',
      points: ['تأكيد الدفع', 'متابعة الطلب', 'دعم بالصوت والصور'],
      footer: '@3allmodashein',
    }),
  },
  {
    out: 'apps/admin/public/og-image.jpg',
    html: card({
      dark: true,
      eyebrow: 'للفريق فقط',
      title: 'لوحة تحكم<br>فريق 3allmodashein',
      text: 'الطلبات، الدعم والعملاء في مكان واحد — ومين عمل إيه في كل خطوة.',
      points: ['الطلبات', 'الدعم', 'الفريق'],
      footer: 'لوحة التحكم',
    }),
  },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const { out, html } of IMAGES) {
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => globalThis.document.fonts.ready);
  await page.screenshot({ path: `${root}${out}`, type: 'jpeg', quality: 88 });
  console.log(`✓ ${out}`);
}
for (const [app, background] of [['client', '#fbf3ea'], ['admin', '#fbf3ea']]) {
  await page.setViewportSize({ width: 180, height: 180 });
  await page.setContent(icon(background), { waitUntil: 'load' });
  await page.evaluate(() => globalThis.document.fonts.ready);
  await page.screenshot({ path: `${root}apps/${app}/public/apple-touch-icon.png` });
  console.log(`✓ apps/${app}/public/apple-touch-icon.png`);
}
await browser.close();
