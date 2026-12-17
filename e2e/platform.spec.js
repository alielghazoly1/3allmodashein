import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Secret, TOTP } from 'otpauth';

/**
 * The whole platform in a real browser:
 * customers on phones, the team on laptops, and every error explained clearly.
 */

const CLIENT = 'http://localhost:6173';
const ADMIN = 'http://localhost:6174';
const API = 'http://localhost:5055';
const fixture = (name) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SHEIN_SHARE = 'شوفي الفستان ده https://ar.shein.com/Floral-Dress-p-12345678.html والشنطة https://onelink.shein.com/14/abc123';

test.describe.configure({ mode: 'serial' });

/**
 * Every window a scenario opens is closed when it ends — otherwise dozens of idle pages keep
 * polling the API and the browser slows to a crawl in later scenarios.
 */
const openContexts = new Set();
async function newContext(browser, options) {
  const context = await browser.newContext(options);
  openContexts.add(context);
  return context;
}
test.afterEach(async () => {
  await Promise.all([...openContexts].map((context) => context.close().catch(() => {})));
  openContexts.clear();
});

/** Fails the test if any page throws a JavaScript error. */
function watchForCrashes(page, errors) {
  page.on('pageerror', (error) => errors.push(`${page.url()} → ${error.message}`));
}

async function registerCustomer(browser, { name, phone, errors }) {
  const context = await newContext(browser, { ...PHONE, permissions: ['microphone'] });
  const page = await context.newPage();
  watchForCrashes(page, errors);
  await page.goto(`${CLIENT}/register`);
  await page.fill('#name', name);
  await page.fill('#phone', phone);
  await page.fill('#password', 'Mona2026!');
  await page.fill('#confirmPassword', 'Mona2026!');
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click();
  await expect(page).toHaveURL(/\/orders$/);
  return page;
}

const ADDRESS = { governorate: 'الغربية', area: 'مركز طنطا', details: 'شارع الجيش، عمارة 5، الدور التالت، شقة 12' };

/** Step 3: where to ship it (the governorate from the list, the markaz, the rest in detail). */
async function fillAddress(page, address = ADDRESS, prefix = 'address') {
  await page.locator(`#${prefix}-governorate`).fill(address.governorate.slice(0, 3)); // the first letters…
  await page.getByRole('option', { name: address.governorate, exact: true }).click(); // …then the suggestion
  await page.locator(`#${prefix}-area`).fill(address.area);
  await page.locator(`#${prefix}-details`).fill(address.details);
}

/** Step 1 the receipt (it uploads at once), step 2 the shared text with its links, step 3 the address — then send. */
async function submitOrder(page) {
  await page.goto(`${CLIENT}/orders/new`);
  await page.locator('input[name=receipt]').setInputFiles(fixture('receipt.png'));
  await page.locator('#order-details').fill(SHEIN_SHARE);
  await expect(page.getByText('لقينا لينكين من SHEIN')).toBeVisible();
  await fillAddress(page);
  await page.getByRole('button', { name: /إرسال الطلب للتأكيد/ }).click();
}

async function adminLogin(browser, username, errors) {
  const context = await newContext(browser, { viewport: { width: 1440, height: 900 }, permissions: ['microphone'] });
  const page = await context.newPage();
  watchForCrashes(page, errors);
  await page.goto(`${ADMIN}/login`);
  await page.fill('#username', username);
  await page.fill('#password', 'Admin12345');
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(page.getByText('أهلاً،')).toBeVisible();
  return page;
}

async function openOrderFromSearch(page, code) {
  await page.getByLabel('بحث شامل').fill(code);
  await page.getByRole('link', { name: new RegExp(code) }).first().click();
  await expect(page.getByRole('heading', { name: 'الخطوة الجاية' })).toBeVisible();
}

test('a new visitor lands on sign-up, and the phone stays signed in after reopening the browser', async ({ browser }) => {
  const errors = [];
  const context = await newContext(browser, PHONE);
  const page = await context.newPage();
  watchForCrashes(page, errors);

  // 1) First visit → «اعمل حسابك», with «تسجيل الدخول» in the top-left corner
  await page.goto(CLIENT);
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole('heading', { name: 'اعمل حسابك' })).toBeVisible();
  const loginButton = page.locator('header').getByRole('link', { name: 'تسجيل الدخول' });
  await expect(loginButton).toBeVisible();
  const box = await loginButton.boundingBox();
  expect(box.x + box.width).toBeLessThan(PHONE.viewport.width / 2);
  expect(box.y).toBeLessThan(80);

  await page.fill('#name', 'ياسمين خالد');
  await page.fill('#phone', '01598765432');
  await page.fill('#password', 'Mona2026!');
  await page.fill('#confirmPassword', 'Mona2026!');
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click();
  await expect(page).toHaveURL(/\/orders$/);

  // 2) The session: an httpOnly cookie (page scripts can't read it) kept for a year
  const session = (await context.cookies()).find((cookie) => cookie.name === 'session');
  expect(session).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });
  expect(session.expires * 1000).toBeGreaterThan(Date.now() + 360 * 24 * 60 * 60 * 1000);
  expect(await page.evaluate(() => document.cookie)).not.toContain('session=');

  // 3) The browser is closed and opened again later → still signed in
  const saved = await context.storageState();
  await context.close();
  const reopened = await (await newContext(browser, { ...PHONE, storageState: saved })).newPage();
  watchForCrashes(reopened, errors);
  await reopened.goto(CLIENT);
  await expect(reopened).toHaveURL(/\/orders$/);

  // 4) «حسابي» lists this phone
  await reopened.goto(`${CLIENT}/account`);
  await expect(reopened.getByRole('heading', { name: 'الأجهزة المسجّل منها' })).toBeVisible();
  await expect(reopened.getByText('الجهاز ده', { exact: true })).toBeVisible();

  // 5) After logging out, this phone sees «تسجيل الدخول» first (it already has an account)
  await reopened.getByRole('button', { name: 'تسجيل الخروج', exact: true }).click();
  await expect(reopened).toHaveURL(/\/login$/);
  await reopened.goto(CLIENT);
  await expect(reopened).toHaveURL(/\/login$/);
  await expect(reopened.locator('header').getByRole('link', { name: 'حساب جديد' })).toBeVisible();

  expect(errors).toEqual([]);
});

/** A Samsung Galaxy A52 with Chrome: Chrome on Android hides the model in its user-agent ("K") — the client hints give it. */
const GALAXY_A52 = {
  userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  platform: 'Linux armv8l',
  userAgentMetadata: {
    brands: [
      { brand: 'Google Chrome', version: '131' },
      { brand: 'Chromium', version: '131' },
      { brand: 'Not_A Brand', version: '24' },
    ],
    fullVersionList: [
      { brand: 'Google Chrome', version: '131.0.6778.135' },
      { brand: 'Chromium', version: '131.0.6778.135' },
      { brand: 'Not_A Brand', version: '24.0.0.0' },
    ],
    platform: 'Android',
    platformVersion: '14.0.0',
    architecture: '',
    model: 'SM-A525F',
    mobile: true,
  },
};
/** What Vercel's edge adds to every request from Alexandria (the e2e API trusts it: TRUST_GEO_HEADERS). */
const ALEXANDRIA = { 'x-vercel-ip-country': 'EG', 'x-vercel-ip-country-region': 'ALX', 'x-vercel-ip-city': 'Alexandria' };

test('the team sees where each customer came from, who is on the site right now, and on which phone', async ({ browser }) => {
  const errors = [];

  // 1) A visitor in Alexandria opens the shop from an Instagram story, on a Samsung Galaxy A52
  const context = await newContext(browser, { ...PHONE, extraHTTPHeaders: ALEXANDRIA });
  const page = await context.newPage();
  watchForCrashes(page, errors);
  await (await context.newCDPSession(page)).send('Emulation.setUserAgentOverride', GALAXY_A52);
  await page.goto(`${CLIENT}/?utm_source=instagram&utm_medium=story&utm_campaign=eid`);
  // the labels leave the address bar at once: a link the customer copies doesn't carry them to a friend
  await expect(page).toHaveURL(`${CLIENT}/register`);
  await page.fill('#name', 'سلمى يوسف');
  await page.fill('#phone', '01044444444');
  await page.fill('#password', 'Mona2026!');
  await page.fill('#confirmPassword', 'Mona2026!');
  await page.getByRole('button', { name: 'إنشاء الحساب' }).click();
  await expect(page).toHaveURL(/\/orders$/);

  // 2) The owner's customers list: «نشط دلوقتي», and she came from Instagram
  const owner = await adminLogin(browser, 'owner', errors);
  await owner.goto(`${ADMIN}/customers?show=online`);
  const row = owner.getByRole('row').filter({ hasText: 'سلمى يوسف' });
  await expect(row).toContainText('إنستجرام');
  await expect(row).toContainText('نشط دلوقتي');
  await expect(owner.getByRole('tab', { name: /إنستجرام/ })).toBeVisible();

  // 3) Her page: her orders first; where she came from, her phone, her country and this visit open on demand — live
  await row.click();
  await expect(owner.getByText('نشط دلوقتي على الموقع')).toBeVisible();
  await expect(owner.getByRole('heading', { name: 'طلبات العميل' })).toBeVisible();
  const visitsSection = owner.getByRole('button', { name: /^سجل الزيارات/ });
  await expect(visitsSection).toHaveAttribute('aria-expanded', 'false'); // closed until the team opens it
  await expect(owner.getByText('زيارة واحدة', { exact: true })).toBeVisible(); // …with what's inside, in one line
  await expect(owner.getByText('Samsung Galaxy A52')).toHaveCount(0); // nothing of it is loaded yet

  await owner.getByRole('button', { name: /^جه منين/ }).click();
  await expect(owner.getByText('من اللينك نفسه (لينك تتبع)')).toBeVisible();
  await expect(owner.getByText('eid', { exact: true })).toBeVisible();
  await expect(owner.getByText('في نفس الزيارة')).toBeVisible();
  await owner.getByRole('button', { name: /^أجهزته/ }).click();
  await visitsSection.click();
  await expect(owner.getByText('Samsung Galaxy A52')).toHaveCount(2); // her devices + the visit
  await expect(owner.getByText('Android 14 · Chrome 131')).toHaveCount(2);
  await expect(owner.getByText('مصر', { exact: true })).toHaveCount(3); // her card, her phone and the visit: the country only
  await expect(owner.getByText(/الإسكندرية|Alexandria/)).toHaveCount(0); // never the city
  await expect(owner.getByText('لسه فاتح')).toBeVisible();

  // 4) She leaves the site → her page turns «offline» by itself, no reload
  await page.goto('about:blank');
  await expect(owner.getByText(/مش على الموقع · آخر ظهور/)).toBeVisible({ timeout: 30_000 });
  await expect(owner.getByText('لسه فاتح')).toHaveCount(0);

  // 5) Tracking links for every place the shop is shared
  await owner.goto(`${ADMIN}/customers`);
  await owner.getByRole('button', { name: 'لينكات التتبع' }).click();
  await expect(owner.getByText(`${CLIENT}/?utm_source=instagram&utm_medium=story`)).toBeVisible();

  expect(errors).toEqual([]);
});

test('a customer confirms an order and follows it until delivery', async ({ browser }) => {
  // eight people work this order end to end (customer, payments, pricing, GSH, tracking, Saudi, warehouse, shipping):
  // ~1–2 min on a free machine, close to 3 when it is busy — so more room than the 3-minute default
  test.setTimeout(300_000);
  const errors = [];

  // Customer — phone typed with Arabic digits
  const customer = await registerCustomer(browser, { name: 'منى أحمد', phone: '٠١٠١٢٣٤٥٦٧٨', errors });
  await expect(customer.getByText('لسه مفيش طلبات')).toBeVisible();

  // Validation messages before anything is sent
  await customer.goto(`${CLIENT}/orders/new`);
  await customer.getByRole('button', { name: /إرسال الطلب للتأكيد/ }).click();
  await expect(customer.getByText('ارفع صورة وصل الدفع').first()).toBeVisible();
  await expect(customer.getByText(/حط لينك الباج أو المنتجات من SHEIN/)).toBeVisible();
  // another site's link is never ordered from — and never clickable
  await customer.locator('#order-details').fill('عايزة الفستان ده https://evil.com/phish');
  await expect(customer.getByText(/في لينك مش من SHEIN — مش هنطلب منه/)).toContainText('evil.com');
  await customer.getByRole('button', { name: /إرسال الطلب للتأكيد/ }).click();
  await expect(customer.getByText(/حط لينك الباج أو المنتجات من SHEIN/)).toBeVisible();

  await submitOrder(customer);
  await expect(customer).toHaveURL(/\/orders\/[a-f0-9]{24}$/);
  await expect(customer.getByText('جاري التحقق من عملية الدفع').first()).toBeVisible();
  // what they wrote, as they wrote it — their SHEIN links clickable
  await expect(customer.getByRole('heading', { name: 'طلبك' })).toBeVisible();
  await expect(customer.getByRole('link', { name: 'https://onelink.shein.com/14/abc123' })).toHaveAttribute('rel', /noopener/);
  const code = (await customer.locator('bdi').filter({ hasText: '3M-' }).first().textContent()).trim();

  // Accountant confirms the money (amount typed the Arabic way)
  const accountant = await adminLogin(browser, 'accountant', errors);
  await openOrderFromSearch(accountant, code);
  await accountant.getByRole('button', { name: 'تأكيد الدفع' }).click();
  await accountant.getByLabel('المبلغ اللي وصل فعلاً').fill('٢٬٥٠٠');
  await expect(accountant.getByText('رسالة للعميل')).toHaveCount(0);
  await accountant.locator('form#verify-payment-form').evaluate((form) => form.requestSubmit());
  await expect(accountant.getByText('في انتظار التسعير').first()).toBeVisible(); // the team's name of the step

  // «مسؤول التسعير»: the order's price on SHEIN in riyals, its rate and how many products — then it waits for SHEIN
  const pricer = await adminLogin(browser, 'pricer', errors);
  await openOrderFromSearch(pricer, code);
  await pricer.getByLabel('سعر الأوردر بالريال').fill('350');
  await pricer.getByLabel('سعر الريال (بالجنيه)').fill('13');
  await pricer.getByLabel('عدد المنتجات').fill('١');
  await pricer.getByRole('button', { name: 'حفظ التسعير' }).click();
  await expect(pricer.getByText('في انتظار الطلب من شي إن').first()).toBeVisible();
  await expect(pricer.getByText(/350\.00\s*ر\.س/).first()).toBeVisible(); // in riyals (a no-break space before the currency)

  // GSH team: picks the priced order on the orders page and buys it on SHEIN as one GSH
  const buyer = await adminLogin(browser, 'purchaser', errors);
  await buyer.getByRole('link', { name: 'GSH', exact: true }).click();
  await buyer.getByRole('link', { name: 'GSH جديدة' }).click();
  await expect(buyer.getByRole('tab', { name: /في انتظار الطلب من شي إن/ })).toHaveAttribute('aria-selected', 'true');
  // a look inside the order before picking it: the bag link on top (open in SHEIN, copy), then the request
  await buyer.getByRole('button', { name: `عرض طلب ${code}` }).click();
  const preview = buyer.getByRole('dialog');
  await expect(preview.getByRole('heading', { name: 'طلب العميل' })).toBeVisible();
  // the share link (a bag, often) before the product link — though the customer wrote it second
  const bag = preview.getByRole('link', { name: 'افتح في شي إن (1)' });
  await expect(bag).toHaveAttribute('href', 'https://onelink.shein.com/14/abc123');
  await expect(preview.getByRole('link', { name: 'افتح في شي إن (2)' })).toHaveAttribute('href', /Floral-Dress-p-12345678/);
  await expect(bag).toHaveAttribute('rel', /noopener/);
  await expect(preview.getByText('الغربية — مركز طنطا')).toBeVisible();
  await preview.getByRole('button', { name: 'تحديد الطلب' }).click();
  await buyer.keyboard.press('Escape'); // closes the window
  await expect(buyer.getByRole('checkbox', { name: `تحديد طلب ${code}` })).toBeChecked();
  await buyer.getByRole('button', { name: /عمل GSH \(1\)/ }).click();
  // each SHEIN number with its riyals and the gift card it was paid with — SHEIN split this one: a second row
  const form = buyer.getByRole('dialog');
  await buyer.fill('#gshNumber-0', 'gsh5y8k20000abc');
  await buyer.fill('#gshAmount-0', '١٬٢٥٠٫٥');
  await buyer.fill('#gshCard-0', '1111 2222 3333 4444');
  await form.getByRole('button', { name: /رقم GSH تاني/ }).click();
  await buyer.fill('#gshNumber-1', 'gsh7777777');
  await buyer.fill('#gshAmount-1', '99.99');
  await buyer.getByRole('radio', { name: 'بحري' }).click();
  await expect(form.getByText('قطعة واحدة')).toBeVisible(); // the pieces: from the pricing, never typed
  await expect(form.getByText(/1,350\.49\s*ر\.س/)).toBeVisible(); // «المبلغ المدفوع بالريال»: the sum, to the halala
  await expect(form.getByText('حساب الـ GSH')).toHaveCount(0); // no account in pounds any more
  await buyer.fill('#gshNote', 'باج الأسبوع ده');
  await form.getByRole('button', { name: /عمل GSH بـ طلب واحد/ }).click();
  await expect(buyer.getByRole('heading', { name: /GSH5Y8K20000ABC/ })).toBeVisible();
  await expect(buyer.getByText('شي إن قسمت الأوردر ده على رقمين:')).toBeVisible();
  await expect(buyer.getByText('GSH7777777').first()).toBeVisible();
  await expect(buyer.getByText('اتطلب من شي إن').first()).toBeVisible();
  await expect(buyer.getByRole('link', { name: code }).first()).toBeVisible(); // in the GSH's orders (and its log)
  await expect(buyer.getByText('بواسطة Abdelrahman Purchasing').first()).toBeVisible();
  // what it cost: the card's last 4 — the whole number on request (logged)
  await expect(buyer.getByText('••••4444')).toBeVisible();
  await expect(buyer.getByText('1111 2222 3333 4444')).toHaveCount(0);
  await buyer.getByRole('button', { name: 'إظهار البطايق' }).click();
  await expect(buyer.getByText('1111 2222 3333 4444')).toBeVisible();
  await expect(buyer.getByRole('heading', { name: 'المدفوع على الـ GSH' })).toBeVisible();
  await expect(buyer.getByText(/1,350\.49\s*ر\.س/).first()).toBeVisible();
  await expect(buyer.getByText('شاف رقم بطاقة الهدية')).toBeVisible(); // in the GSH's log, with who saw it
  await buyer.getByRole('button', { name: 'إخفاء البطايق' }).click();
  await expect(buyer.getByText('1111 2222 3333 4444')).toHaveCount(0);

  // Tracking: the GSH waits on the tracking page until its tracking numbers are added (two boxes: two numbers)
  const tracker = await adminLogin(browser, 'tracker', errors);
  await tracker.getByRole('link', { name: /^التراك/ }).click(); // the menu (its badge counts the GSH waiting)
  await tracker.getByRole('listitem').filter({ hasText: 'GSH5Y8K20000ABC' }).getByRole('button', { name: 'إضافة تراك' }).click();
  await tracker.fill('#trackingNumber', 'EG 778899');
  await tracker.locator('#trackingNumber').press('Enter'); // the next number goes under it
  await tracker.getByLabel('رقم التراك 2', { exact: true }).fill('sa-1234');
  await tracker.getByRole('dialog').getByRole('button', { name: 'حفظ 2 أرقام' }).click();
  await expect(tracker.getByText('كل الـ GSH ليها تراك 👌')).toBeVisible();
  await tracker.getByRole('tab', { name: /في الطريق للسعودية/ }).click();
  const tracked = tracker.getByRole('listitem').filter({ hasText: 'GSH5Y8K20000ABC' });
  await expect(tracked.getByText('EG 778899')).toBeVisible();
  await expect(tracked.getByTitle('SA-1234')).toHaveText(/\+1/); // and one more tracking number
  await expect(tracker.getByText('المدفوع')).toHaveCount(0); // the money of a GSH isn't theirs

  // Saudi Arabia: confirmed by its own member, once the bag has its tracking number
  const saudi = await adminLogin(browser, 'saudi', errors);
  await saudi.getByRole('link', { name: /^التراك/ }).click();
  await saudi.getByRole('tab', { name: /في الطريق للسعودية/ }).click();
  await saudi.getByRole('listitem').filter({ hasText: 'GSH5Y8K20000ABC' }).getByRole('button', { name: 'وصلت السعودية' }).click();
  await saudi.getByRole('dialog').getByRole('button', { name: 'وصلت السعودية' }).click();
  await expect(saudi.getByText('مفيش GSH هنا.')).toBeVisible();

  // Sorting team: the bag arrives (all its orders at once) → sorted with photos; never sees money
  const sorter = await adminLogin(browser, 'sorter', errors);
  await sorter.goto(`${ADMIN}/gsh`);
  await sorter.getByRole('link', { name: 'GSH GSH5Y8K20000ABC' }).click();
  await expect(sorter.getByText('EG 778899').first()).toBeVisible();
  await expect(sorter.getByText('SA-1234').first()).toBeVisible(); // every tracking number of the bag
  await expect(sorter.getByRole('heading', { name: 'المدفوع على الـ GSH' })).toHaveCount(0);
  await expect(sorter.getByText(/وصلت السعودية .* — أكدها Khaled Saudi/)).toBeVisible();
  await sorter.getByRole('button', { name: 'الباج وصلت' }).click();
  await sorter.getByRole('dialog').getByRole('button', { name: 'تأكيد الوصول' }).click();
  await expect(sorter.getByText(/وصلت .* — استلمها Omar Sorter/)).toBeVisible();
  await openOrderFromSearch(sorter, code);
  await expect(sorter.getByText('المبلغ الواصل')).toHaveCount(0);
  await expect(sorter.getByRole('heading', { name: 'سجل العمليات على الطلب' })).toHaveCount(0);
  await expect(sorter.getByRole('button', { name: /مراحل الطلب/ })).toHaveAttribute('aria-expanded', 'false');
  await expect(sorter.getByRole('link', { name: 'منى أحمد' })).toBeVisible(); // the customer's name, small
  await sorter.getByRole('button', { name: 'تم الفرز', exact: true }).click();
  await sorter.getByRole('dialog').locator('input[type=file]').setInputFiles([fixture('product-1.png'), fixture('product-2.png')]);
  await expect(sorter.getByRole('dialog').getByText('رسالة للعميل')).toHaveCount(0);
  await sorter.getByRole('dialog').getByRole('button', { name: /تأكيد الفرز ورفع صورتين/ }).click();
  await expect(sorter.getByRole('heading', { name: 'صور الفرز' })).toBeVisible();

  // «النواقص» — a page of its own in the menu: the sorter writes one for this order…
  await sorter.goto(`${ADMIN}/orders`);
  await expect(sorter.getByRole('button', { name: /فيها نواقص/ })).toHaveCount(0); // not on the orders page any more
  await sorter.getByRole('link', { name: /^النواقص/ }).click();
  await expect(sorter.getByText('مفيش نواقص مفتوحة')).toBeVisible();
  await sorter.getByRole('button', { name: 'سجّل نقص' }).click();
  await sorter.getByLabel('دوّر على الطلب').fill(code);
  await sorter.getByRole('dialog').getByRole('button', { name: new RegExp(code) }).click();
  await sorter.fill('#shortage-what', 'الحزام بتاع الفستان مجاش');
  await sorter.getByRole('dialog').getByRole('button', { name: 'سجّل النقص' }).click();
  const missing = sorter.getByRole('main').getByRole('listitem').filter({ hasText: code });
  await expect(missing.getByText('الحزام بتاع الفستان مجاش')).toBeVisible();
  await expect(missing.getByText(/سجّله Omar Sorter/)).toBeVisible();

  // …and someone from another team sees it, can't delete it, and settles it with how
  await tracker.getByRole('link', { name: /^النواقص/ }).click();
  const theirs = tracker.getByRole('main').getByRole('listitem').filter({ hasText: code });
  await expect(theirs.getByText('الحزام بتاع الفستان مجاش')).toBeVisible();
  await expect(theirs.getByRole('button', { name: 'اتسجل غلط' })).toHaveCount(0);
  await theirs.getByRole('button', { name: 'اتحل', exact: true }).click();
  await tracker.getByRole('dialog').getByRole('button', { name: 'لقيناها في المخزن' }).click();
  await tracker.getByRole('dialog').locator('form').evaluate((form) => form.requestSubmit());
  await expect(tracker.getByText('مفيش نواقص مفتوحة')).toBeVisible();
  await tracker.getByRole('tab', { name: /^اتحلت/ }).click();
  await expect(theirs.getByText('لقيناها في المخزن')).toBeVisible();

  // Shipping desk: name, phone and address to copy, the waybill photo, then shipped
  const shipper = await adminLogin(browser, 'shipper', errors);
  await shipper.getByRole('link', { name: /^الشحن/ }).click(); // the menu (its badge counts the orders ready)
  const row = shipper.getByRole('listitem').filter({ hasText: code });
  await expect(row.getByText('الغربية — مركز طنطا')).toBeVisible();
  await expect(row.getByText(ADDRESS.details)).toBeVisible();
  await expect(row.getByText('منى أحمد')).toBeVisible();
  await expect(row.getByText('الديبوزيت المدفوع')).toBeVisible(); // what they paid and what is still owed
  await expect(row.getByText('الباقي عند التسليم')).toBeVisible();
  await shipper.screenshot({ path: 'e2e/results/shipping-desk.png', fullPage: true });
  await row.locator('input[type=file]').setInputFiles(fixture('product-1.png'));
  await expect(row.getByText('بوليصة الشحن ✓')).toBeVisible();
  await row.getByRole('button', { name: 'رقم شحنة أو ملاحظة' }).click();
  await row.getByLabel(`رقم شحنة طلب ${code}`).fill('BST-99812');
  await row.getByRole('button', { name: 'حفظ' }).click();
  await expect(row.getByText('BST-99812')).toBeVisible();
  await row.getByRole('checkbox', { name: `تحديد طلب ${code}` }).check();
  await shipper.getByRole('button', { name: /تم الشحن \(1\)/ }).click();
  await shipper.getByRole('dialog').getByRole('button', { name: /تم الشحن \(1\)/ }).click();
  await expect(shipper.getByText('مفيش طلبات مستنية الشحن دلوقتي 👌')).toBeVisible();
  await openOrderFromSearch(shipper, code);
  await shipper.getByRole('button', { name: 'تأكيد التوصيل' }).click();
  await shipper.getByRole('dialog').getByRole('button', { name: 'تم التوصيل' }).click();
  await expect(shipper.getByText('الطلب وصل للعميل — مفيش خطوات تانية.')).toBeVisible();

  // Customer sees the whole journey with timestamps, notes and photos
  await customer.reload();
  await expect(customer.getByText('تم توصيل طلبك').first()).toBeVisible();
  await expect(customer.getByRole('button', { name: 'عرض الصورة 1' }).first()).toBeVisible();
  await expect(customer.getByRole('heading', { name: 'الطلب من شي إن' })).toHaveCount(0); // the team's step stays with the team
  await expect(customer.getByText('BST-99812')).toHaveCount(0); // the courier's number is the team's
  await expect(customer.getByRole('heading', { name: 'بوليصة الشحن' })).toBeVisible();
  await customer.getByRole('button', { name: 'عرض صورة البوليصة' }).click();
  await expect(customer.getByRole('dialog')).toBeVisible();
  await customer.keyboard.press('Escape');
  await expect(customer.getByText('الغربية — مركز طنطا')).toBeVisible();
  expect(await customer.content()).not.toContain('GSH5Y8K20000ABC'); // the GSH stays with the team

  // The orders list counts it as delivered
  await customer.goto(`${CLIENT}/orders`);
  await customer.getByRole('tab', { name: /اتوصلت/ }).click();
  await expect(customer.getByText(code)).toBeVisible();

  expect(errors).toEqual([]);
});

test('the customer changes what they asked for and where to ship it — the team sees it was changed', async ({ browser }) => {
  const errors = [];
  const customer = await registerCustomer(browser, { name: 'مريم صلاح', phone: '01088888888', errors });
  await submitOrder(customer);
  await expect(customer).toHaveURL(/\/orders\/[a-f0-9]{24}$/);
  const code = (await customer.locator('bdi').filter({ hasText: '3M-' }).first().textContent()).trim();

  // the address: «م» suggests the governorates starting with it
  await customer.getByRole('button', { name: 'تعديل' }).last().click();
  const addressDialog = customer.getByRole('dialog');
  await customer.locator('#edit-address-governorate').fill('م');
  await expect(addressDialog.getByRole('option', { name: 'المنوفية' })).toBeVisible();
  await expect(addressDialog.getByRole('option', { name: 'مطروح' })).toBeVisible();
  await addressDialog.getByRole('option', { name: 'المنوفية' }).click();
  await customer.locator('#edit-address-area').fill('شبين الكوم');
  await customer.locator('#edit-address-details').fill('شارع جمال عبد الناصر، عمارة 3، الدور الأول');
  await addressDialog.getByRole('button', { name: 'حفظ العنوان' }).click();
  await expect(customer.getByText('المنوفية — شبين الكوم')).toBeVisible();

  // the request: until the payment is confirmed
  await customer.getByRole('button', { name: 'تعديل' }).first().click();
  await customer.locator('#edit-details').fill('https://ar.shein.com/Linen-Shirt-p-55555555.html\nالقميص الكتان مقاس L بس');
  await customer.getByRole('dialog').getByRole('button', { name: 'حفظ التعديل' }).click();
  await expect(customer.getByText('القميص الكتان مقاس L بس')).toBeVisible();

  // the team sees what changed
  const accountant = await adminLogin(browser, 'accountant', errors);
  await openOrderFromSearch(accountant, code);
  await expect(accountant.getByText(/العميل عدّل الطلب/)).toBeVisible();
  await expect(accountant.getByText(/العميل غيّره/)).toBeVisible();
  await expect(accountant.getByText('المنوفية — شبين الكوم')).toBeVisible();

  // the payment is confirmed: the request is final — the address can still change until the warehouse
  await accountant.getByRole('button', { name: 'تأكيد الدفع' }).click();
  await accountant.getByLabel('المبلغ اللي وصل فعلاً').fill('900');
  await accountant.locator('form#verify-payment-form').evaluate((form) => form.requestSubmit());
  await expect(accountant.getByText('في انتظار التسعير').first()).toBeVisible();
  await customer.reload();
  await expect(customer.getByRole('heading', { name: 'طلبك' })).toBeVisible();
  await expect(customer.getByRole('button', { name: 'تعديل' })).toHaveCount(1); // the address only

  expect(errors).toEqual([]);
});

test('a customer explains the order with photos and a voice note — a reload loses nothing — and the team sees and hears them', async ({ browser }) => {
  const errors = [];
  const customer = await registerCustomer(browser, { name: 'ياسمين خالد', phone: '01099999999', errors });
  const WANTED = 'عايزة الطقم اللي في الصور مقاس M — والتفاصيل في الفويس';

  await customer.goto(`${CLIENT}/orders/new`);
  await customer.locator('input[name=receipt]').setInputFiles(fixture('receipt.png'));
  await customer.locator('#order-details').fill(WANTED);
  await customer.locator('input[name=images]').setInputFiles([fixture('product-1.png'), fixture('product-2.png')]);
  await fillAddress(customer, { governorate: 'القاهرة', area: 'مدينة نصر', details: 'شارع عباس العقاد، عمارة 20، الدور الخامس' });

  // a voice note: record (Chrome's fake microphone), and «تم» adds it to the order
  await customer.getByRole('button', { name: 'فويس' }).click();
  await expect(customer.getByRole('group', { name: 'تسجيل فويس' })).toBeVisible();
  await customer.waitForTimeout(1800);
  await customer.getByRole('button', { name: 'تم' }).click();
  await expect(customer.getByRole('group', { name: 'الفويس' })).toBeVisible();
  await expect(customer.getByRole('button', { name: 'سجّل تاني' })).toBeVisible();

  // every file uploads in the background — and the draft is kept through a reload
  await expect(customer.getByText(/بنرفع ملفاتك في الخلفية/)).toHaveCount(0);
  await customer.waitForTimeout(600); // saved on the device a moment after the last change
  await customer.reload();
  await expect(customer.locator('#order-details')).toHaveValue(WANTED);
  await expect(customer.locator('#address-governorate')).toHaveValue('القاهرة');
  await expect(customer.locator('#address-details')).toHaveValue('شارع عباس العقاد، عمارة 20، الدور الخامس');
  await expect(customer.getByText('اترفعت')).toBeVisible();
  await expect(customer.getByRole('button', { name: 'عرض الصورة 2' })).toBeVisible();
  await expect(customer.getByRole('group', { name: 'الفويس' })).toBeVisible();

  await customer.getByRole('button', { name: /إرسال الطلب للتأكيد/ }).click();
  await expect(customer).toHaveURL(/\/orders\/[a-f0-9]{24}$/);
  await expect(customer.getByRole('heading', { name: 'طلبك' })).toBeVisible();
  await expect(customer.getByText(WANTED)).toBeVisible();
  await expect(customer.getByRole('list', { name: 'الصور المرفقة' }).getByRole('listitem')).toHaveCount(2);
  await expect(customer.getByRole('button', { name: 'تشغيل الرسالة الصوتية' })).toHaveCount(1);
  const code = (await customer.locator('bdi').filter({ hasText: '3M-' }).first().textContent()).trim();

  // the next order starts empty — shipped to the same address unless changed
  await customer.goto(`${CLIENT}/orders/new`);
  await expect(customer.locator('#order-details')).toHaveValue('');
  await expect(customer.getByRole('button', { name: 'ارفع صورة وصل الدفع' })).toBeVisible();
  await expect(customer.locator('#address-area')).toHaveValue('مدينة نصر');

  // The warehouse team (no access to money) sees the request, opens a photo and hears the voice note
  const sorter = await adminLogin(browser, 'sorter', errors);
  await sorter.goto(`${ADMIN}/orders`);
  await expect(sorter.getByRole('row').filter({ hasText: code }).getByText('فويس')).toBeVisible();
  await openOrderFromSearch(sorter, code);
  await expect(sorter.getByRole('heading', { name: 'طلب العميل' })).toBeVisible();
  await expect(sorter.getByText(WANTED)).toBeVisible();
  await expect(sorter.getByText('مفيش لينكات شي إن في الطلب ده', { exact: false })).toBeVisible();
  await expect(sorter.locator('#order-links')).toHaveCount(0);
  await sorter.getByRole('button', { name: 'عرض الصورة 2' }).first().click();
  await expect(sorter.getByRole('dialog')).toBeVisible();
  await sorter.keyboard.press('Escape');
  await expect(sorter.getByRole('dialog')).toHaveCount(0);
  await sorter.getByRole('button', { name: 'تشغيل الرسالة الصوتية' }).click();
  await expect.poll(() => sorter.locator('audio').evaluate((audio) => audio.played.length)).toBeGreaterThan(0);
  await expect(sorter.getByText('تعذر التشغيل')).toHaveCount(0);
  await expect(sorter.getByRole('button', { name: 'تعديل', exact: true })).toHaveCount(0); // not given to them

  // «تعديل طلبات العملاء» — a member it was given to adds the bag link, takes a photo out and puts another in
  const editor = await adminLogin(browser, 'editor', errors);
  await openOrderFromSearch(editor, code);
  await editor.getByRole('button', { name: 'تعديل', exact: true }).click();
  const dialog = editor.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'حفظ التعديل' })).toBeDisabled(); // nothing changed yet
  await dialog.locator('#team-edit-details').fill(`https://onelink.shein.com/14/team-bag\n${WANTED}`);
  await dialog.getByRole('button', { name: 'شيل الصورة 1' }).click();
  await dialog.locator('input[type=file]').setInputFiles(fixture('receipt.png'));
  await dialog.getByRole('button', { name: 'قطعة خلصت (Sold out)' }).click();
  await editor.screenshot({ path: 'e2e/results/edit-dialog.png' });
  await dialog.getByRole('button', { name: 'حفظ التعديل' }).click();
  const edits = editor.getByRole('region', { name: 'تعديلات الفريق' });
  await expect(edits.getByText('https://onelink.shein.com/14/team-bag')).toBeVisible();
  await expect(edits.getByText('السبب: قطعة خلصت (Sold out)')).toBeVisible();
  await expect(edits.getByText(WANTED)).toHaveCount(0); // the words are the same: only what changed is shown
  await expect(edits.getByRole('button', { name: /صورة اتشالت/ })).toHaveCount(1);
  await expect(edits.getByRole('button', { name: /صورة اتضافت/ })).toHaveCount(1);
  await expect(editor.getByRole('link', { name: 'افتح في شي إن' })).toHaveAttribute('href', 'https://onelink.shein.com/14/team-bag');
  await editor.screenshot({ path: 'e2e/results/edits.png', fullPage: true });

  // the customer sees the order as it is now, with one quiet line
  await customer.goto(`${CLIENT}/orders`);
  await customer.getByText(code).first().click();
  await expect(customer.getByText(/طلبك اتعدّل من فريقنا/)).toBeVisible();
  await expect(customer.getByRole('link', { name: 'https://onelink.shein.com/14/team-bag' })).toBeVisible();
  await expect(customer.getByText('Dina Editor')).toHaveCount(0);

  // …and it can be put back as it was
  await edits.getByRole('button', { name: 'رجّع اللي كان' }).click();
  await edits.getByRole('button', { name: 'متأكد؟ رجّعه' }).click();
  await expect(edits.getByText(/اترجع عنه — Dina Editor/)).toBeVisible();
  await expect(editor.locator('#order-links')).toHaveCount(0);

  expect(errors).toEqual([]);
});

/** Orders of these customers (photos of each), bought in one GSH and arrived at our warehouse — through the API. */
async function seedWarehouse(playwright, orders) {
  const open = () => playwright.request.newContext({ baseURL: API, extraHTTPHeaders: { 'X-Requested-With': 'XMLHttpRequest' } });
  const ok = async (response) => {
    expect(response.ok(), `${response.url()} → ${response.status()} ${await response.text()}`).toBe(true);
    return response.json();
  };
  const file = (name) => ({ name, mimeType: 'image/png', buffer: readFileSync(fixture(name)) });
  const owner = await open();
  await ok(await owner.post('/api/admin/auth/login', { data: { username: 'owner', password: 'Admin12345' } }));
  const placed = [];
  for (const [index, { name, phone, photos, details }] of orders.entries()) {
    const api = await open();
    await ok(await api.post('/api/auth/register', { data: { name, phone, password: 'Mona2026!' } }));
    const upload = async (purpose, picture) => (await ok(await api.post('/api/orders/uploads', { multipart: { purpose, file: file(picture) } }))).upload.id;
    const receipt = await upload('receipt', 'receipt.png');
    const images = [];
    for (const photo of photos) images.push(await upload('image', photo));
    const { order } = await ok(await api.post('/api/orders', { data: { draftId: `e2e-desk-${phone}-${index}`, receipt, details, images, address: ADDRESS } }));
    await ok(await owner.post(`/api/admin/orders/${order.id}/verify-payment`, { data: { receivedAmount: 700 } }));
    await ok(await owner.put(`/api/admin/orders/${order.id}/pricing`, { data: { orderPriceSar: 100, sarRate: 14, itemsCount: 3 } }));
    placed.push(order);
    await api.dispose();
  }
  const { batch } = await ok(await owner.post('/api/admin/batches', { data: { purchases: [{ number: `GSH7DESK${orders[0].phone.slice(-6)}`, amountSar: 100 }], orderIds: placed.map((order) => order.id) } }));
  await ok(await owner.post(`/api/admin/batches/${batch.id}/trackings`, { data: { numbers: [`DESK-${orders[0].phone.slice(-6)}`] } }));
  await ok(await owner.post(`/api/admin/batches/${batch.id}/saudi`));
  await ok(await owner.post(`/api/admin/batches/${batch.id}/arrive`, { data: {} }));
  await owner.dispose();
  return placed;
}

test('the sorting desk: every photo in the warehouse as a gallery, whose piece it is, and the order that is complete', async ({ browser, playwright }) => {
  const errors = [];
  const [first, second] = await seedWarehouse(playwright, [
    { name: 'هبة سمير', phone: '01066600001', photos: ['product-1.png', 'product-2.png'], details: 'الفستان مقاس M والشنطة السودا' },
    { name: 'نورهان علي', phone: '01066600002', photos: ['receipt.png'], details: 'البلوزة اللي في الصورة' },
  ]);
  const sorter = await adminLogin(browser, 'sorter', errors);
  await sorter.context().grantPermissions(['camera', 'microphone'], { origin: ADMIN });
  await sorter.setViewportSize({ width: 390, height: 844 });

  // «في انتظار الفرز» on the orders page offers the two ways
  await sorter.goto(`${ADMIN}/orders?status=in_warehouse`);
  const modes = sorter.getByRole('navigation', { name: 'طريقة الفرز' });
  await expect(modes.getByText('3 صور لسه في المخزن')).toBeVisible();
  await modes.getByRole('link', { name: /كل الصور/ }).click();
  await expect(sorter.getByRole('heading', { name: 'الفرز' })).toBeVisible();

  // the gallery: a photo says whose piece it is; «لقيتها» one after the other
  const tiles = (code) => sorter.getByRole('button', { name: `صورة من طلب ${code}` });
  await expect(tiles(first.code)).toHaveCount(2);
  await expect(tiles(second.code)).toHaveCount(1);
  await expectFitsEveryScreen(sorter, 'sorting gallery');
  await sorter.setViewportSize({ width: 390, height: 844 });
  await sorter.waitForTimeout(500);
  await sorter.screenshot({ path: 'e2e/results/sorting-gallery.png' });
  await tiles(first.code).first().click();
  const owner = sorter.getByRole('region', { name: 'صاحب القطعة' });
  await expect(owner.getByText('هبة سمير')).toBeVisible();
  await expect(owner.getByText('0 من 2')).toBeVisible();
  await sorter.waitForTimeout(500);
  await sorter.screenshot({ path: 'e2e/results/sorting-viewer.png' });
  await owner.getByRole('button', { name: 'لقيتها' }).click();
  await expect(owner.getByText('اتلقت — Omar Sorter')).toBeVisible();
  await owner.getByRole('button', { name: 'قطعة لسه' }).click();
  await owner.getByRole('button', { name: 'لقيتها' }).click();

  // the last piece: the order is complete → «تم الفرز», a photo is optional, nothing about money
  const done = sorter.getByRole('dialog', { name: /أوردر هبة سمير كمل/ });
  await expect(done).toBeVisible();
  await sorter.waitForTimeout(400);
  await sorter.screenshot({ path: 'e2e/results/sorting-complete.png' });
  expect(await sorter.locator('body').innerText()).not.toMatch(/ريال|جنيه|السعر|عدد المنتجات/);
  await done.getByRole('button', { name: 'تأكيد الفرز بدون صور' }).click();
  await expect(sorter.getByText('تم تسجيل الفرز')).toBeVisible();
  await expect(tiles(first.code)).toHaveCount(0);

  // order by order: the photos first, what the customer wrote under them; marked and taken back in place
  await sorter.getByRole('link', { name: /بالأوردر/ }).click();
  const card = sorter.getByRole('main').getByRole('listitem').filter({ hasText: second.code }).first();
  await expect(card.getByText('البلوزة اللي في الصورة')).toBeVisible();
  const photoBox = await card.getByRole('button', { name: 'عرض القطعة 1' }).boundingBox();
  const textBox = await card.getByText('البلوزة اللي في الصورة').boundingBox();
  expect(photoBox.y).toBeLessThan(textBox.y);
  await expectFitsEveryScreen(sorter, 'sorting by order');
  await sorter.setViewportSize({ width: 390, height: 844 });
  await sorter.screenshot({ path: 'e2e/results/sorting-orders.png' });
  await card.getByRole('button', { name: 'لقيتها' }).click();
  await sorter.getByRole('dialog').getByRole('button', { name: 'إلغاء' }).click();
  await card.getByRole('button', { name: 'اتلقت' }).click();
  await expect(card.getByText('0 من 1')).toBeVisible();

  // the order's own page starts with its pieces too
  await sorter.goto(`${ADMIN}/orders/${second.id}`);
  await expect(sorter.getByRole('heading', { name: 'قطع الأوردر' })).toBeVisible();

  // the camera opens for a barcode or a photo of the piece — nothing to download or prepare
  await sorter.goto(`${ADMIN}/sorting`);
  await sorter.getByRole('button', { name: 'دوّر على القطعة' }).click();
  const finder = sorter.getByRole('dialog', { name: 'دوّر على القطعة' });
  await expect.poll(() => finder.locator('video').evaluate((video) => video.videoWidth)).toBeGreaterThan(0);
  await sorter.screenshot({ path: 'e2e/results/sorting-finder.png' });

  // a barcode in front of the camera is read by itself: the GSH on the bag → its orders still waiting
  const scanning = await sorter.context().newPage();
  watchForCrashes(scanning, errors);
  await scanning.setViewportSize({ width: 390, height: 844 });
  await scanning.addInitScript((src) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      setInterval(() => canvas.getContext('2d').drawImage(image, 0, 0), 50);
      return canvas.captureStream(20);
    };
  }, `data:image/png;base64,${readFileSync(fixture('barcode-gsh.png')).toString('base64')}`);
  await scanning.goto(`${ADMIN}/sorting`);
  await scanning.getByRole('button', { name: 'دوّر على القطعة' }).click();
  const scanned = scanning.getByRole('region', { name: 'نتيجة البحث' });
  await expect(scanned.getByText('GSH7DESK600001').first()).toBeVisible();
  await expect(scanned.getByText('نورهان علي')).toBeVisible();
  await scanning.screenshot({ path: 'e2e/results/sorting-scan.png' });
  await scanning.close();

  // search by photo, with the real model (server/vision-model): the photos of the warehouse are read by the server…
  const prepared = async () => (await (await sorter.request.post(`${ADMIN}/api/admin/sorting/visual/prepare`, { headers: { 'X-Requested-With': 'XMLHttpRequest' } })).json()).left;
  await expect.poll(prepared, { timeout: 150_000 }).toBe(0);
  // …one press takes the photo and searches: the camera and its button are gone at once
  const results = sorter.getByRole('region', { name: 'نتيجة البحث' });
  const shutter = finder.getByRole('button', { name: 'صوّر القطعة ودوّر' });
  await sorter.route('**/visual/search', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await shutter.click();
  await expect(finder.getByRole('img', { name: 'القطعة اللي بندوّر عليها' })).toBeVisible({ timeout: 1500 });
  await expect(shutter).toHaveCount(0);
  await expect(finder.locator('video')).toHaveCount(0);
  await sorter.screenshot({ path: 'e2e/results/sorting-searching.png' });
  await expect(results.getByRole('button', { name: /^النتيجة 1 — طلب/ })).toBeVisible();
  await expect(finder).toHaveCount(0);
  await sorter.unroute('**/visual/search');

  // the network drops: the same photo is sent again, without taking it twice; then a photo of the device finds its twin
  await results.getByRole('button', { name: 'قطعة تانية' }).click();
  await sorter.route('**/visual/search', (route) => route.abort());
  await finder.locator('input[name=piece]').setInputFiles(fixture('receipt.png'));
  await expect(finder.getByText('النت وقف في النص — جرب تاني')).toBeVisible();
  await sorter.unroute('**/visual/search');
  await finder.getByRole('button', { name: 'جرب تاني' }).click();
  await expect(results.getByRole('button', { name: `النتيجة 1 — طلب ${second.code}` })).toBeVisible();
  await expectFitsEveryScreen(sorter, 'search results');
  await sorter.setViewportSize({ width: 390, height: 844 });
  await sorter.screenshot({ path: 'e2e/results/sorting-results.png' });
  expect(errors).toEqual([]);
});

test('customers message support and any team member answers from the dashboard', async ({ browser }) => {
  const errors = [];
  const customer = await registerCustomer(browser, { name: 'سارة حسن', phone: '01112345678', errors });
  await submitOrder(customer);
  await expect(customer).toHaveURL(/\/orders\/[a-f0-9]{24}$/);

  // From the order page → a message about this order (text + a photo)
  await customer.getByRole('link', { name: 'ابعت رسالة' }).click();
  await expect(customer.locator('#orderId')).not.toHaveValue('');
  await customer.getByLabel('رسالتك').fill('لو سمحتوا الطلب هيوصل امتى؟');
  await customer.locator('input[type=file]').setInputFiles(fixture('product-1.png'));
  await expect(customer.getByRole('list', { name: 'الصور المرفقة' }).getByRole('listitem')).toHaveCount(1);
  await customer.getByRole('button', { name: 'إرسال', exact: true }).click();
  await expect(customer).toHaveURL(/\/support\/[a-f0-9]{24}$/);
  await expect(customer.getByText('لو سمحتوا الطلب هيوصل امتى؟')).toBeVisible();
  await expect(customer.getByRole('button', { name: 'عرض الصورة 1' })).toBeVisible();
  await expect(customer.getByText('مستنية رد الفريق')).toBeVisible();

  // The automatic reply arrives right away — once — with a WhatsApp button
  await expect(customer.getByText('رد تلقائي', { exact: true })).toHaveCount(1);
  await expect(customer.getByRole('link', { name: 'كلّمنا على واتساب' })).toHaveAttribute('href', /wa\.me\/201000000000/);

  // A voice note: record (Chrome's fake microphone), stop, listen, send
  await customer.getByRole('button', { name: 'تسجيل رسالة صوتية' }).click();
  await expect(customer.getByRole('group', { name: 'تسجيل رسالة صوتية' })).toBeVisible();
  await customer.waitForTimeout(1800);
  await customer.getByRole('button', { name: 'إيقاف التسجيل واسمعه' }).click();
  await expect(customer.getByRole('button', { name: 'حذف الفويس' })).toBeVisible();
  await customer.getByRole('button', { name: 'إرسال', exact: true }).click();
  await expect(customer.getByRole('button', { name: 'تشغيل الرسالة الصوتية' })).toHaveCount(1);
  await expect(customer.getByText('رد تلقائي', { exact: true })).toHaveCount(1); // not repeated

  // Customer-service agent: badge in the menu, inbox, hears the voice note, replies with a quick template
  const agent = await adminLogin(browser, 'support', errors);
  const supportLink = agent.getByRole('link', { name: /الدعم/ });
  await expect(supportLink).toContainText('1');
  await supportLink.click();
  await expect(agent.getByText('🎤 رسالة صوتية').first()).toBeVisible();
  await agent.getByText('سارة حسن').first().click();
  await expect(agent.getByText('رد تلقائي اتبعت للعميل')).toBeVisible();
  await agent.getByRole('button', { name: 'تشغيل الرسالة الصوتية' }).click();
  await expect.poll(() => agent.locator('audio').evaluate((audio) => audio.played.length)).toBeGreaterThan(0);
  await expect(agent.getByText('تعذر التشغيل')).toHaveCount(0);

  await agent.getByRole('button', { name: 'طلبك وصل المخزن وجاري فرزه 📦' }).click();
  await agent.locator('input[type=file]').setInputFiles(fixture('product-2.png'));
  await agent.getByRole('button', { name: 'إرسال', exact: true }).click();
  await expect(agent.getByText('تم الرد').first()).toBeVisible();

  // Customer: unread badge, then reads the answer (with the photo) signed with the agent's first name
  await customer.goto(`${CLIENT}/orders`);
  await expect(customer.getByRole('link', { name: /الدعم/ })).toContainText('1');
  await customer.goto(`${CLIENT}/support`);
  await customer.getByText('استفسار عن طلب').first().click();
  await expect(customer.getByText('طلبك وصل المخزن وجاري فرزه 📦')).toBeVisible();
  await expect(customer.getByText('Nour من فريق الدعم')).toBeVisible();
  await customer.getByRole('button', { name: 'عرض الصورة 1' }).last().click();
  await expect(customer.getByRole('dialog').locator('img').last()).toBeVisible();

  expect(errors).toEqual([]);
});

test('the team finds any customer and their orders from one search box', async ({ browser }) => {
  const errors = [];
  const sorter = await adminLogin(browser, 'sorter', errors);

  await sorter.getByLabel('بحث شامل').fill('01012345678');
  const customerResult = sorter.getByRole('link', { name: /منى أحمد.*1 طلب/ });
  await expect(customerResult).toBeVisible();
  await expect(sorter.getByRole('link', { name: /3M-.*تم التوصيل/ })).toBeVisible(); // their order + its status
  await customerResult.click();

  await expect(sorter.getByRole('heading', { name: 'طلبات العميل' })).toBeVisible();
  // table or cards depending on the space available — whichever is shown must list the order
  await expect(sorter.getByText('تم التوصيل').filter({ visible: true }).first()).toBeVisible();

  expect(errors).toEqual([]);
});

test('every failure is explained clearly, with a way to reach support', async ({ browser, request }) => {
  const errors = [];
  const customer = await registerCustomer(browser, { name: 'هدى علي', phone: '01212345678', errors });

  // 1) A PDF instead of a photo → explained before uploading
  await customer.goto(`${CLIENT}/orders/new`);
  await customer.locator('input[name=receipt]').setInputFiles(fixture('receipt.pdf'));
  await expect(customer.getByText('ده ملف PDF — خد سكرين شوت للوصل وارفعه كصورة')).toBeVisible();

  // 2) Image service down while the receipt uploads → precise message + reference number + retry + support
  await request.post('http://localhost:5056/__fail-next');
  await customer.locator('input[name=receipt]').setInputFiles(fixture('receipt.png'));
  const alert = customer.getByRole('alert').filter({ hasText: 'الوصل مترفعش' });
  await expect(alert).toContainText('رفع الصور واقف مؤقتاً');
  await expect(alert).toContainText('رقم المرجع');
  await expect(alert.getByRole('link', { name: 'كلّم الدعم' })).toBeVisible();
  await expect(alert.getByRole('link', { name: /واتساب/ })).toBeVisible();
  await alert.getByRole('button', { name: 'جرب تاني' }).click(); // service is back → goes through
  await expect(customer.getByText('اترفعت')).toBeVisible();
  await customer.locator('#order-details').fill(SHEIN_SHARE);
  // the address is required: sending stops on it, says what is missing, and goes once it is written
  await customer.getByRole('button', { name: /إرسال الطلب للتأكيد/ }).click();
  const addressAlert = (text) => customer.getByRole('alert').filter({ hasText: text });
  await expect(addressAlert('اختار المحافظة')).toBeVisible();
  await expect(addressAlert('اكتب المركز أو المدينة')).toBeVisible();
  await expect(addressAlert('اكتب العنوان بالتفصيل')).toBeVisible();
  await fillAddress(customer);
  await expect(addressAlert('اختار المحافظة')).toHaveCount(0);
  await customer.getByRole('button', { name: /إرسال الطلب للتأكيد/ }).click();
  await expect(customer).toHaveURL(/\/orders\/[a-f0-9]{24}$/);

  // 3) Wrong password → exact reason (and the WhatsApp help for visitors)
  const visitor = await (await newContext(browser, PHONE)).newPage();
  watchForCrashes(visitor, errors);
  await visitor.goto(`${CLIENT}/login`);
  await visitor.fill('#phone', '01212345678');
  await visitor.fill('#password', 'wrong-pass1');
  await visitor.getByRole('button', { name: 'تسجيل الدخول' }).click();
  await expect(visitor.getByText('رقم الموبايل أو كلمة المرور غير صحيحة')).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'كلّمنا على واتساب' })).toBeVisible();

  // 4) No internet → banner + clear message instead of a silent failure
  await visitor.context().setOffline(true);
  await expect(visitor.getByText('إنت مش متصل بالإنترنت — هنكمل أول ما النت يرجع')).toBeVisible();
  await visitor.getByRole('button', { name: 'تسجيل الدخول' }).click();
  await expect(visitor.getByText('مفيش إنترنت')).toBeVisible();
  await visitor.context().setOffline(false);

  expect(errors).toEqual([]);
});

/* ───────────── real-world data: long SHEIN links, tall phone screenshots, links inside notes ───────────── */

const REAL_LINKS = [
  'https://ar.shein.com/SHEIN-Priv%C3%A9-Women-s-Solid-Color-Round-Neck-Short-Sleeve-Casual-T-shirt-Summer-Basic-Top-p-23456789.html?src_identifier=fc%3DWomen%60sc%3DWomen%60tc%3D0%60oc%3D0%60ps%3Dtab01navbar04%60jc%3Dreal_2030&src_module=topcat&mallCode=1',
  'https://api-shein.shein.com/h5/sharejump/appsharejump?lan=ar&share_type=goods&site=iosshar&localcountry=eg&currency=EGP&id=34567890&url_from=GM7429613281234567890123',
];
const LONG_NOTE =
  'الفستان مقاس M واللون الأسود، ودي لينك المنتج التاني: https://ar.shein.com/SHEIN-Women-Dress-p-98765432.html?src_identifier=on%3DIMAGE_COMPONENT%60cn%3Dcat%60hz%3DhotZone_1%60ps%3D1_1';
const SCREEN_WIDTHS = [360, 390, 768, 1024, 1366, 1920];

/** The page must never be wider than the screen (no sideways scrolling, nothing cut off). */
async function expectFitsEveryScreen(page, label) {
  for (const width of SCREEN_WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(400);
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth, `${label} is wider than a ${width}px screen`).toBeLessThanOrEqual(clientWidth);
  }
}

test('every page fits phones, tablets and laptops with real-world data', async ({ browser }) => {
  const errors = [];
  const customer = await registerCustomer(browser, { name: 'منى عبد الرحمن السيد محمد', phone: '01033333333', errors });

  await customer.goto(`${CLIENT}/orders/new`);
  await customer.locator('input[name=receipt]').setInputFiles(fixture('receipt-phone-screenshot.png'));
  await customer.locator('#order-details').fill(`${REAL_LINKS[0]}\nالتيشيرت الأبيض مقاس L\n\n${REAL_LINKS[1]}\n${LONG_NOTE}`);
  await customer.locator('input[name=images]').setInputFiles([fixture('product-1.png'), fixture('product-2.png')]);
  await expect(customer.getByRole('button', { name: 'عرض الصورة 2' })).toBeVisible();
  await fillAddress(customer, { governorate: 'البحر الأحمر', area: 'الغردقة', details: LONG_NOTE.slice(0, 290) });
  await expectFitsEveryScreen(customer, 'new order form');

  await customer.setViewportSize({ width: 390, height: 844 });
  await customer.getByRole('button', { name: /إرسال الطلب للتأكيد/ }).click();
  await expect(customer).toHaveURL(/\/orders\/[a-f0-9]{24}$/);
  await expect(customer.getByRole('heading', { name: 'مراحل الطلب' })).toBeVisible();
  const code = (await customer.locator('bdi').filter({ hasText: '3M-' }).first().textContent()).trim();
  await expectFitsEveryScreen(customer, 'order page (right after uploading the receipt)');

  await customer.setViewportSize({ width: 390, height: 844 });
  await customer.getByRole('link', { name: 'ابعت رسالة' }).click();
  await customer.getByLabel('رسالتك').fill(LONG_NOTE);
  await customer.getByRole('button', { name: 'إرسال', exact: true }).click();
  await expect(customer).toHaveURL(/\/support\/[a-f0-9]{24}$/);
  await expectFitsEveryScreen(customer, 'support conversation');

  await customer.goto(`${CLIENT}/orders`);
  await expect(customer.getByText(code)).toBeVisible();
  await expectFitsEveryScreen(customer, 'my orders');

  // Team side: order page, customer page (orders table inside a narrow column), support inbox
  const owner = await adminLogin(browser, 'owner', errors);
  await openOrderFromSearch(owner, code);
  await expectFitsEveryScreen(owner, 'dashboard order page');

  await owner.setViewportSize({ width: 1440, height: 900 });
  await owner.getByRole('link', { name: 'الملف' }).click();
  await expect(owner.getByRole('heading', { name: 'طلبات العميل' })).toBeVisible();
  await expectFitsEveryScreen(owner, 'dashboard customer page');

  await owner.goto(`${ADMIN}/support`);
  await expectFitsEveryScreen(owner, 'support inbox');
  await owner.goto(`${ADMIN}/orders`);
  await expectFitsEveryScreen(owner, 'orders list');
  await owner.goto(`${ADMIN}/orders?status=all&select=1`);
  await expect(owner.getByRole('region', { name: 'الطلبات المتحددة' })).toBeVisible();
  await expectFitsEveryScreen(owner, 'orders list while picking orders');
  await owner.goto(`${ADMIN}/gsh`);
  await expect(owner.getByRole('heading', { name: 'GSH', exact: true })).toBeVisible();
  await expectFitsEveryScreen(owner, 'GSH list');
  await owner.goto(`${ADMIN}/tracking`);
  await expectFitsEveryScreen(owner, 'tracking desk');
  await owner.goto(`${ADMIN}/shipping`);
  await expectFitsEveryScreen(owner, 'shipping desk');
  await owner.goto(`${ADMIN}/activity`);
  await expect(owner.getByRole('heading', { name: 'سجل العمليات' })).toBeVisible();
  await expectFitsEveryScreen(owner, 'activity log');
  await owner.goto(`${ADMIN}/settings`);
  await expect(owner.getByText('الرد التلقائي على أول رسالة')).toBeVisible();
  await expectFitsEveryScreen(owner, 'site settings');

  expect(errors).toEqual([]);
});

test('uploads show live progress, and photos load with a placeholder', async ({ browser }) => {
  const errors = [];
  const customer = await registerCustomer(browser, { name: 'نهى فتحي', phone: '01055555555', errors });

  // a slow mobile connection: ~10 KB/s upload
  const cdp = await customer.context().newCDPSession(customer);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: -1, uploadThroughput: 10 * 1024 });

  // the rest of the form first, so the receipt (~7 s at this speed) is surely still uploading when «إرسال» is pressed
  await customer.goto(`${CLIENT}/orders/new`);
  await customer.locator('#order-details').fill(REAL_LINKS[0]);
  await fillAddress(customer);
  await customer.locator('input[name=receipt]').setInputFiles(fixture('receipt-phone-screenshot.png'));

  // the receipt uploads at once, in the background, and shows its progress
  await expect(customer.getByRole('status').filter({ hasText: /بتترفع…\s*\d+%/ }).first()).toBeVisible();
  await expect(customer.getByRole('progressbar').first()).toBeVisible();
  await expect(customer.getByText(/بنرفع ملفاتك في الخلفية/)).toBeVisible();

  // sending waits for it, and says so
  await customer.getByRole('button', { name: /إرسال الطلب للتأكيد/ }).click();
  await expect(customer.getByRole('button', { name: /بنخلّص رفع الملفات… \(0 من 1\)/ })).toBeVisible();

  await expect(customer).toHaveURL(/\/orders\/[a-f0-9]{24}$/, { timeout: 60_000 });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // the receipt photo fades in once loaded (no broken image)
  const receipt = customer.getByRole('img', { name: 'وصل الدفع' });
  await expect(receipt).toBeVisible();
  await expect.poll(() => receipt.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);

  expect(errors).toEqual([]);
});

test('the owner sets the WhatsApp number and sees who did what on every order', async ({ browser }) => {
  const errors = [];
  const owner = await adminLogin(browser, 'owner', errors);

  // Site settings: support WhatsApp + the automatic reply (no server restart needed)
  await owner.getByRole('link', { name: 'إعدادات الموقع' }).click();
  await owner.fill('#supportWhatsapp', '011 5555 6666');
  await owner.fill('#autoReplyMessage', 'أهلاً بيك في 3allmodashein 💖 هنرد عليك حالاً');
  await owner.getByRole('button', { name: 'حفظ التعديلات' }).click();
  await expect(owner.getByText('اتحفظت الإعدادات')).toBeVisible();
  await expect(owner.getByText(/آخر تعديل .* بواسطة Yasmine Owner/)).toBeVisible();

  // Customers see the new number and the new automatic reply
  const customer = await registerCustomer(browser, { name: 'دينا كمال', phone: '01066666666', errors });
  await customer.goto(`${CLIENT}/support`);
  await expect(customer.getByRole('link', { name: /واتساب/ }).first()).toHaveAttribute('href', /wa\.me\/201155556666/);
  await customer.goto(`${CLIENT}/support/new?topic=other`);
  await customer.getByLabel('رسالتك').fill('مساء الخير');
  await customer.getByRole('button', { name: 'إرسال', exact: true }).click();
  await expect(customer.getByText('أهلاً بيك في 3allmodashein 💖 هنرد عليك حالاً')).toBeVisible();

  // The activity log: every action with the name of who did it (from the first scenario)
  await owner.getByRole('link', { name: 'سجل العمليات' }).click();
  const log = owner.getByRole('main');
  await expect(log.getByText('تعديل إعدادات الموقع').first()).toBeVisible();
  await expect(log.getByText('بواسطة Yasmine Owner').first()).toBeVisible();
  await expect(log.getByText('تأكيد الدفع', { exact: true }).first()).toBeVisible();
  await expect(log.getByText('بواسطة Mariam Accountant').first()).toBeVisible();
  await expect(log.getByText('بواسطة Omar Sorter').first()).toBeVisible();
  await expect(log.getByText('بواسطة Hassan Shipping').first()).toBeVisible();
  await expect(log.getByText('بواسطة Nour Support').first()).toBeVisible();

  // …filtered to one person
  await owner.getByLabel('عضو الفريق').selectOption({ label: 'Omar Sorter' });
  await expect(log.getByText('فرز الطلب', { exact: true }).first()).toBeVisible();
  await expect(log.getByText('بواسطة Mariam Accountant')).toHaveCount(0);

  // On the order itself: who did each step
  // (the oldest sorting in the list: the first scenario's order, delivered since)
  await log.getByText('فرز الطلب', { exact: true }).last().locator('xpath=..').getByRole('link').first().click();
  await expect(owner.getByRole('heading', { name: 'سجل العمليات على الطلب' })).toBeVisible();
  await expect(owner.getByText('بواسطة Hassan Shipping').first()).toBeVisible();
  await expect(owner.getByText('بواسطة العميل').first()).toBeVisible(); // the customer uploaded the receipt

  // Orders list: opens on the orders waiting for their payment check; «الكل» shows who did the latest step
  await owner.goto(`${ADMIN}/orders`);
  await expect(owner.getByRole('tab', { name: /في انتظار تأكيد الدفع/ })).toHaveAttribute('aria-selected', 'true');
  await owner.getByRole('tab', { name: /^الكل/ }).click();
  await expect(owner.getByText('بواسطة Hassan Shipping').filter({ visible: true }).first()).toBeVisible();

  expect(errors).toEqual([]);
});

/** Customers that send orders straight to the API (fast way to fill the lists). */
async function seedOrders(playwright, count) {
  const receipt = { name: 'receipt.png', mimeType: 'image/png', buffer: readFileSync(fixture('receipt.png')) };
  const perCustomer = 15; // below the anti-spam limit of orders waiting for review
  for (let i = 0; i * perCustomer < count; i += 1) {
    const api = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: { 'X-Requested-With': 'XMLHttpRequest' } });
    const phone = `0109${String(1000000 + i).slice(-7)}`;
    expect((await api.post('/api/auth/register', { data: { name: ["سلمى حسن", "هالة محمود", "ريم سامي"][i], phone, password: 'Mona2026!' } })).status()).toBe(201);
    for (let n = 0; n < Math.min(perCustomer, count - i * perCustomer); n += 1) {
      const res = await api.post('/api/orders', {
        multipart: { links: JSON.stringify(['https://ar.shein.com/Floral-Dress-p-12345678.html']), address: JSON.stringify(ADDRESS), receipt },
      });
      expect(res.status()).toBe(201);
    }
    await api.dispose();
  }
}

test('the owner sees what each team member did today and who worked on every order', async ({ browser, playwright }, testInfo) => {
  const errors = [];
  const owner = await adminLogin(browser, 'owner', errors);

  // Team page → one member's work today (the first scenario: Mariam verified a payment)
  await owner.getByRole('link', { name: 'الفريق والصلاحيات' }).click();
  const card = owner.locator('section').filter({ hasText: 'Mariam Accountant' });
  await expect(card.getByText('النهارده')).toBeVisible();
  await card.getByRole('link', { name: /التفاصيل/ }).click();

  await expect(owner).toHaveURL(/\/team\/[a-f0-9]{24}$/);
  await expect(owner.getByRole('heading', { name: 'شغل Mariam Accountant' })).toBeVisible();
  await expect(owner.getByText('العمليات النهارده')).toBeVisible();
  await expect(owner.getByRole('heading', { name: 'العمليات في كل ساعة النهارده' })).toBeVisible();
  await owner.screenshot({ path: testInfo.outputPath('member-page.png'), fullPage: true });

  // what exactly she did → only that kind of action in the list
  await owner.getByRole('button', { name: /^تأكيد الدفع/ }).click();
  await expect(owner.getByText('معروض بس:')).toBeVisible();
  await expect(owner.getByRole('main').getByText('تأكيد الدفع', { exact: true }).last()).toBeVisible();

  // …and the orders she worked on, with her steps marked
  await owner.getByRole('tab', { name: /الطلبات اللي اشتغل عليها/ }).click();
  await expect(owner.locator('tbody tr').first()).toBeVisible();
  await expect(owner.locator('tbody tr').getByTitle(/Mariam Accountant/).first()).toBeVisible();

  // Orders list (every status): who did every step, next to each order — and a filter by team member
  await owner.goto(`${ADMIN}/orders?status=all`);
  await expect(owner.getByRole('columnheader', { name: 'الفريق' })).toBeVisible();
  await owner.getByRole('combobox', { name: 'فلتر حسب عضو الفريق' }).selectOption({ label: 'اشتغل عليه: Omar Sorter' });
  await expect(owner.getByText('الطلبات اللي العضو ده عمل فيها أي خطوة')).toBeVisible();
  const rows = owner.locator('tbody tr');
  await expect(rows.first().getByTitle(/Omar Sorter/).first()).toBeVisible();
  await owner.screenshot({ path: testInfo.outputPath('orders-by-member.png') });

  // Infinite scroll: 25 orders first, the rest arrive while scrolling — each order once
  await seedOrders(playwright, 26);
  await owner.goto(`${ADMIN}/orders`);
  await expect(rows).toHaveCount(25);
  const summary = owner.getByText(/طلب · معروض/);
  const total = Number((await summary.textContent()).match(/\d+/)[0]);
  expect(total).toBeGreaterThan(25);
  await expect(async () => {
    await owner.mouse.wheel(0, 4000);
    await expect(owner.getByText('ده آخر طلب في القائمة.')).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 30_000 });
  await expect(rows).toHaveCount(total);

  // the support inbox and the customers list scroll the same way
  await owner.goto(`${ADMIN}/customers`);
  await expect(owner.getByText(/^\d+ عميل/)).toBeVisible();
  await owner.goto(`${ADMIN}/support`);
  await expect(owner.getByRole('heading', { name: 'الدعم وخدمة العملاء' })).toBeVisible();

  expect(errors).toEqual([]);
});

test('when image uploads are broken, the owner sees why and customers are warned up front', async ({ browser, request }) => {
  const errors = [];
  const detail = 'CLOUDINARY_CLOUD_NAME is "Root" — that is the name of the API key, not the cloud name.';
  await request.post(`http://localhost:5056/__uploads?state=misconfigured&detail=${encodeURIComponent(detail)}`);

  try {
    // Owner: red banner with the exact technical reason
    const owner = await adminLogin(browser, 'owner', errors);
    await expect(owner.getByText('رفع الصور متوقف: Cloudinary رافض الإعدادات')).toBeVisible();
    await expect(owner.getByText(detail)).toBeVisible();

    // Other team members: the banner without technical details
    const sorter = await adminLogin(browser, 'sorter', errors);
    await expect(sorter.getByText('رفع الصور متوقف: Cloudinary رافض الإعدادات')).toBeVisible();
    await expect(sorter.getByText(detail)).toHaveCount(0);

    // Customer: warned before filling the form, with a WhatsApp alternative
    const customer = await registerCustomer(browser, { name: 'ريم سامي', phone: '01512345678', errors });
    await customer.goto(`${CLIENT}/orders/new`);
    const warning = customer.getByRole('status').filter({ hasText: 'رفع الصور واقف مؤقتاً عندنا' });
    await expect(warning).toBeVisible();
    await expect(warning.getByRole('link', { name: /واتساب/ })).toBeVisible();
  } finally {
    await request.post('http://localhost:5056/__uploads?state=ok');
  }

  expect(errors).toEqual([]);
});

// the last one: it empties this run's own database (in memory — never a real one)
test('the owner wipes the test data behind Google Authenticator — the team and the settings stay', async ({ browser }) => {
  const errors = [];
  const customer = await registerCustomer(browser, { name: 'عميلة تجربة', phone: '01088880001', errors });
  const owner = await adminLogin(browser, 'owner', errors);
  await owner.goto(`${ADMIN}/settings`);
  await owner.getByRole('button', { name: 'اربط Google Authenticator الأول' }).click();
  await owner.fill('#link-password', 'Admin12345');
  await owner.getByRole('button', { name: 'التالي' }).click();
  await expect(owner.getByRole('img', { name: 'كود الربط مع Google Authenticator' })).toBeVisible();
  const app = new TOTP({ secret: Secret.fromBase32((await owner.getByTestId('authenticator-secret').innerText()).trim()) });
  await owner.screenshot({ path: 'e2e/results/reset-link.png' });
  await owner.fill('#link-code', app.generate());
  await owner.getByRole('button', { name: 'تأكيد الربط' }).click();

  await owner.getByRole('button', { name: 'تصفير البيانات' }).click();
  await owner.getByRole('button', { name: 'امسح كله نهائي' }).click();
  await expect(owner.getByText('اكتب «امسح كل البيانات» بالظبط')).toBeVisible();
  await owner.fill('#reset-phrase', 'امسح كل البيانات');
  await owner.fill('#reset-code', app.generate({ timestamp: Date.now() + 30_000 })); // the next code: the first was used
  await owner.screenshot({ path: 'e2e/results/reset-dialog.png' });
  await owner.getByRole('button', { name: 'امسح كله نهائي' }).click();
  await expect(owner.getByText(/^اتمسحت بيانات التجربة/)).toBeVisible();

  await expect(owner.getByText('أهلاً،')).toBeVisible(); // still signed in, on a clean dashboard
  await owner.goto(`${ADMIN}/orders?status=all`);
  await expect(owner.getByRole('heading', { name: 'الطلبات', exact: true })).toBeVisible();
  await expect(owner.locator('tbody tr')).toHaveCount(0);
  await customer.goto(`${CLIENT}/orders`);
  await expect(customer).toHaveURL(/\/(login|register)/);
  expect(errors).toEqual([]);
});
