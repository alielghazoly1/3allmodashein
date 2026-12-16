import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_GROUPS,
  ACTIVITY_LIST,
  ACTIVITY_META,
  isReadyToBuy,
  activitiesOfGroup,
  describeSheinLink,
  settingsSchema,
  addressSchema,
  ADDRESS_MISSING,
  EG_GOVERNORATES,
  formatAddress,
  addTrackingsSchema,
  batchDetailsSchema,
  batchTrackingSchema,
  bulkStatusSchema,
  createBatchSchema,
  updateBatchSchema,
  purchaseSarSchema,
  giftCardSchema,
  normalizeGiftCard,
  giftCardHint,
  purchasesTotalSar,
  normalizeGshNumber,
  previousStatus,
  trackingDue,
  canPriceOrders,
  CUSTOMER_FLOW,
  customerStatus,
  canCustomerEditRequest,
  canCustomerEditAddress,
  STATUS_META,
  STATUS_ACTIVITY,
  statusLabel,
  canPriceOrder,
  BATCH_STAGE_LIST,
  splitGshNumbers,
  matchGovernorates,
  findGovernorate,
  normalizeArabic,
  ticketReplySchema,
  ORDER_FLOW,
  ORDER_LIMITS,
  ROLE_LIST,
  availableTransitions,
  createOrderSchema,
  legacyCreateOrderSchema,
  orderUploadSchema,
  orderRequestProblem,
  ORDER_NEEDS_PRODUCTS,
  createTicketSchema,
  extractLinks,
  findOrderLinks,
  splitTextByLinks,
  normalizeEgyptianPhone,
  normalizeOrderCode,
  normalizeProductLink,
  parseAmount,
  passwordScore,
  permissionsForRoles,
  registerSchema,
  sanitizeText,
  transitionPermission,
  verifyPaymentSchema,
  formatPhone,
  whatsappLink,
  PRESENCE,
  TRACKING_PARAMS,
  channelLabel,
  detectTrafficSource,
  deviceName,
  deviceSoftware,
  countryName,
  formatTimeSpent,
  orderDelay,
  supportDelay,
  formatWaited,
  isActiveOrder,
  ORDERS,
  PRODUCTS,
  PHOTOS,
  LINKS,
  CONVERSATIONS,
  formatCount,
  VISITS,
  mediumLabel,
  trackingLink,
} from '../src/index.js';

const ADDRESS = { governorate: 'الغربية', area: 'مركز طنطا', details: 'شارع الجيش، عمارة 5، الدور التالت' };

describe('Egyptian phone numbers', () => {
  it.each([
    ['01012345678', '+201012345678'],
    ['1012345678', '+201012345678'],
    ['+201012345678', '+201012345678'],
    ['00201012345678', '+201012345678'],
    ['+20 01012345678', '+201012345678'],
    ['٠١٠١٢٣٤٥٦٧٨', '+201012345678'],
    ['۰۱۱۲۳۴۵۶۷۸۹', '+201123456789'],
    ['012-3456-7890', '+201234567890'],
    ['015 1234 5678', '+201512345678'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeEgyptianPhone(input)).toBe(expected);
  });

  it.each(['01312345678', '0101234567', '010123456789', '2012345678', 'abc', '', null])('rejects %s', (input) => {
    expect(normalizeEgyptianPhone(input)).toBeNull();
  });

  it('formats for people and for WhatsApp', () => {
    expect(formatPhone('+201012345678')).toBe('010 1234 5678');
    expect(whatsappLink('+201012345678', 'أهلاً')).toBe('https://wa.me/201012345678?text=%D8%A3%D9%87%D9%84%D8%A7%D9%8B');
  });
});

describe('SHEIN links', () => {
  it.each([
    ['https://ar.shein.com/Dress-p-1.html', 'https://ar.shein.com/Dress-p-1.html'],
    ['ar.shein.com/abc', 'https://ar.shein.com/abc'],
    ['http://m.shein.co.uk/x', 'https://m.shein.co.uk/x'],
    ['https://onelink.shein.com/14/abc', 'https://onelink.shein.com/14/abc'],
    ['https://api-shein.shein.com/h5/sharejump/appsharejump?lan=ar', 'https://api-shein.shein.com/h5/sharejump/appsharejump?lan=ar'],
  ])('accepts %s', (input, expected) => {
    expect(normalizeProductLink(input)).toBe(expected);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<script>',
    'https://evilshein.com/x',
    'https://shein.com.evil.io/x',
    'https://shein.evil.com',
    'https://user:pass@shein.com/',
    'https://shein.com:8443/x',
    'https://shein.com/<script>',
    'https://xn--shin-ma.com',
    '//evil.com',
    'https://amazon.eg/x',
  ])('rejects %s', (input) => {
    expect(normalizeProductLink(input)).toBeNull();
  });

  it('extracts links from a pasted share message', () => {
    expect(extractLinks('شوفي ده https://ar.shein.com/a-p-1.html و https://onelink.shein.com/x?y=1 حلو')).toEqual([
      'https://ar.shein.com/a-p-1.html',
      'https://onelink.shein.com/x?y=1',
    ]);
  });

  it('finds the links of what a customer wrote — even glued to Arabic, in brackets, at the end of a sentence or typed without https', () => {
    const text = [
      'https://onelink.shein.com/14/abc123.',
      'عايز الأسود (https://m.shein.com/ar/cart/share/landing?group=55) و https://onelink.shein.com/14/abc123',
      'https://ar.shein.com/Dress-p-12345678.htmlمقاس M',
      'وده كمان ar.shein.com/Bag-p-87654321.html',
      'مش لينكات: shein.com و myshein.com/x و https:// بس',
      'https://evil.com/phish و https://ar.shein.com.evil.com/x',
    ].join('\n');
    expect(findOrderLinks(text)).toEqual({
      shein: [
        'https://onelink.shein.com/14/abc123',
        'https://m.shein.com/ar/cart/share/landing?group=55',
        'https://ar.shein.com/Dress-p-12345678.html',
        'https://ar.shein.com/Bag-p-87654321.html',
      ],
      other: ['https://evil.com/phish', 'https://ar.shein.com.evil.com/x'],
    });
    expect(findOrderLinks('')).toEqual({ shein: [], other: [] });
  });

  it('cuts a text around its links: only SHEIN links get somewhere to open', () => {
    expect(splitTextByLinks('الباج https://onelink.shein.com/14/abc عايز M و https://evil.com/x.')).toEqual([
      { text: 'الباج ' },
      { text: 'https://onelink.shein.com/14/abc', href: 'https://onelink.shein.com/14/abc' },
      { text: ' عايز M و ' },
      { text: 'https://evil.com/x', href: null },
      { text: '.' },
    ]);
    expect(splitTextByLinks('مفيش لينكات')).toEqual([{ text: 'مفيش لينكات' }]);
  });
});

describe('text and numbers typed by people', () => {
  it('strips HTML, invisible characters and extra spaces', () => {
    const zeroWidth = String.fromCodePoint(0x200b);
    const rtlOverride = String.fromCodePoint(0x202e);
    expect(sanitizeText(`  <b>مقاس</b>${zeroWidth} M${rtlOverride}  \n\n\n\n تمام `)).toBe('مقاس M\n\nتمام');
    expect(sanitizeText('السعر < 500 جنيه')).toBe('السعر < 500 جنيه');
  });

  it.each([
    ['2500', 2500],
    ['2,500.75', 2500.75],
    ['٢٬٥٠٠', 2500],
    ['١٢٥٠٫٥', 1250.5],
    ['', undefined],
  ])('reads the amount %s', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it('rates password strength', () => {
    expect(passwordScore('')).toBe(0);
    expect(passwordScore('abc12345')).toBeLessThan(passwordScore('Abc12345!xyz'));
  });

  it('understands order codes however they are typed', () => {
    expect(normalizeOrderCode('#3m-k7q2m9')).toBe('3M-K7Q2M9');
    expect(normalizeOrderCode('k7q2m9')).toBe('3M-K7Q2M9');
    expect(normalizeOrderCode('3M-K7Q2M0')).toBeNull(); // 0 is never used in codes
  });
});

describe('validation schemas', () => {
  it('registration normalizes and refuses unknown fields', () => {
    expect(registerSchema.parse({ name: ' منى   أحمد ', phone: '٠١٠١٢٣٤٥٦٧٨', password: 'mona2026' })).toEqual({
      name: 'منى أحمد',
      phone: '+201012345678',
      password: 'mona2026',
    });
    expect(registerSchema.safeParse({ name: 'منى', phone: '01012345678', password: 'mona2026', role: 'owner' }).success).toBe(false);
    expect(registerSchema.safeParse({ name: 'منى', phone: { $gt: '' }, password: 'mona2026' }).success).toBe(false);
  });

  it('orders from a page opened before the update: links arrive as JSON, are cleaned and de-duplicated', () => {
    const address = JSON.stringify(ADDRESS);
    const parsed = legacyCreateOrderSchema.parse({ links: JSON.stringify(['ar.shein.com/a', 'https://ar.shein.com/a']), note: '<i>hi</i>', address });
    expect(parsed).toEqual({ links: ['https://ar.shein.com/a'], note: 'hi', address: ADDRESS });
    expect(legacyCreateOrderSchema.safeParse({ links: '[]', address }).success).toBe(false);
    expect(legacyCreateOrderSchema.safeParse({ links: 'not json', address }).success).toBe(false);
    // a page from before the address: told to refresh (its draft stays on the device)
    expect(legacyCreateOrderSchema.safeParse({ links: JSON.stringify(['ar.shein.com/a']) }).error.issues[0].message).toBe(ADDRESS_MISSING);
  });

  it('an order names its uploaded files, and says what to buy: a SHEIN link, a photo or a voice note', () => {
    const id = 'a'.repeat(24);
    const base = { draftId: 'draft-12345678', receipt: id, address: ADDRESS };
    expect(createOrderSchema.parse({ ...base, details: ' https://onelink.shein.com/14/abc\n  الأسود مقاس M ' })).toEqual({
      ...base,
      details: 'https://onelink.shein.com/14/abc\nالأسود مقاس M',
      images: [],
    });
    expect(createOrderSchema.parse({ ...base, images: [id, id] }).images).toEqual([id]); // a photo alone is enough
    expect(createOrderSchema.safeParse({ ...base, voice: id }).success).toBe(true); // so is a voice note

    const issues = (data) => createOrderSchema.safeParse(data).error?.issues.map((issue) => [issue.path.join('.'), issue.message]);
    expect(issues({ ...base, details: 'عايز الفستان الأسود' })).toEqual([['details', ORDER_NEEDS_PRODUCTS]]);
    expect(issues({ ...base, details: 'https://evil.com/phish' })).toEqual([['details', ORDER_NEEDS_PRODUCTS]]); // not a SHEIN link
    expect(issues({ draftId: 'draft-12345678', address: ADDRESS, details: 'https://ar.shein.com/a' })).toEqual([['receipt', 'ارفع صورة وصل الدفع']]);
    expect(issues({ draftId: 'draft-12345678', receipt: id, details: 'https://ar.shein.com/a' })).toEqual([['address', ADDRESS_MISSING]]);
    expect(issues({ ...base, images: Array(ORDER_LIMITS.maxRequestImages + 1).fill(id) })[0][0]).toBe('images');
    expect(issues({ ...base, receipt: 'x', details: 'https://ar.shein.com/a' })).toEqual([['receipt', 'ارفع صورة وصل الدفع']]);
    expect(createOrderSchema.safeParse({ ...base, details: 'https://ar.shein.com/a', links: '[]' }).success).toBe(false); // unknown field

    const manyLinks = Array.from({ length: 31 }, (_, i) => `https://ar.shein.com/x-p-${1000 + i}.html`).join('\n');
    expect(orderRequestProblem({ details: manyLinks })).toMatch(/أقصى عدد 30 لينك/);
    expect(orderUploadSchema.parse({ purpose: 'voice', waveform: '[4,80,12]' })).toEqual({ purpose: 'voice', waveform: [4, 80, 12] });
    expect(orderUploadSchema.safeParse({ purpose: 'video' }).success).toBe(false);
  });

  it('payment amounts accept Arabic digits and must be positive', () => {
    // the amount received (EGP) only — the price and its rate are the splitter's; no cost, no note
    expect(verifyPaymentSchema.parse({ receivedAmount: '٢٬٥٠٠٫٥' })).toEqual({ receivedAmount: 2500.5 });
    expect(verifyPaymentSchema.safeParse({ receivedAmount: 100, orderCost: 50 }).success).toBe(false);
    expect(verifyPaymentSchema.safeParse({ receivedAmount: 100, note: 'رسالة' }).success).toBe(false);
    expect(verifyPaymentSchema.safeParse({ receivedAmount: '0' }).success).toBe(false);
    expect(verifyPaymentSchema.safeParse({ receivedAmount: 'abc' }).success).toBe(false);
  });

  it('support messages need a topic; blank text counts as "no text" (a photo or voice note can be sent alone)', () => {
    expect(createTicketSchema.safeParse({ topic: 'order', message: 'وصل لحد فين؟', orderId: '' }).success).toBe(true);
    expect(createTicketSchema.parse({ topic: 'order', message: ' \n ' }).message).toBeUndefined();
    expect(createTicketSchema.parse({ topic: 'order' }).message).toBeUndefined();
    expect(createTicketSchema.safeParse({ topic: 'nope', message: 'hi' }).success).toBe(false);
    expect(createTicketSchema.safeParse({ topic: 'order', message: 'hi there', orderId: 'not-an-id' }).success).toBe(false);
    expect(createTicketSchema.safeParse({ topic: 'order', message: 'x', extra: 1 }).success).toBe(false);
  });

  it('voice waveforms are kept when valid and silently dropped otherwise', () => {
    expect(ticketReplySchema.parse({ waveform: '[0,40,100,12]' }).waveform).toEqual([0, 40, 100, 12]);
    expect(ticketReplySchema.parse({ waveform: '[0,400]' }).waveform).toBeUndefined();
    expect(ticketReplySchema.parse({ waveform: 'not json' }).waveform).toBeUndefined();
    expect(ticketReplySchema.parse({ waveform: JSON.stringify(Array(65).fill(1)) }).waveform).toBeUndefined();
  });

  it('site settings: WhatsApp number normalized, empty clears, links must be https', () => {
    expect(settingsSchema.parse({ supportWhatsapp: '٠١٠١٢٣٤٥٦٧٨' }).supportWhatsapp).toBe('+201012345678');
    expect(settingsSchema.parse({ supportWhatsapp: '' }).supportWhatsapp).toBe('');
    expect(settingsSchema.safeParse({ supportWhatsapp: '12345' }).success).toBe(false);
    expect(settingsSchema.safeParse({ supportInstagram: 'http://instagram.com/x' }).success).toBe(false);
    expect(settingsSchema.safeParse({ supportInstagram: 'javascript:alert(1)' }).success).toBe(false);
    expect(settingsSchema.parse({ autoReplyEnabled: false }).autoReplyEnabled).toBe(false);
    expect(settingsSchema.parse({ autoReplyMessage: '  أهلاً  ' }).autoReplyMessage).toBe('أهلاً');
    expect(settingsSchema.safeParse({}).success).toBe(false);
    expect(settingsSchema.safeParse({ isOwner: true }).success).toBe(false);
  });
});

describe('splitting a bag link into products', () => {
  it('reads the product name and number from SHEIN links (display only)', () => {
    expect(describeSheinLink('https://ar.shein.com/Floral-Midi-Dress-p-12345678.html?src=x')).toEqual({
      kind: 'product',
      goodsId: '12345678',
      title: 'Floral Midi Dress',
      host: 'ar.shein.com',
    });
    expect(describeSheinLink('https://ar.shein.com/SHEIN-Priv%C3%A9-Top-p-23456789-cat-1738.html')).toMatchObject({ goodsId: '23456789', title: 'SHEIN Privé Top' });
    expect(describeSheinLink('https://api-shein.shein.com/h5/sharejump/appsharejump?share_type=goods&id=34567890')).toMatchObject({ kind: 'product', goodsId: '34567890' });
    expect(describeSheinLink('https://m.shein.com/ar/cart/share/landing?group=55')).toMatchObject({ kind: 'bag', goodsId: null });
    expect(describeSheinLink('https://onelink.shein.com/14/abc123')).toMatchObject({ kind: 'link', host: 'onelink.shein.com' });
    expect(describeSheinLink('not a url')).toMatchObject({ kind: 'link', goodsId: null });
  });

  it('pricing is one person\'s job: «مسؤول التسعير» (and the owner)', () => {
    // the payment reviewer writes the amount only; the GSH buyer buys
    expect(canPriceOrders(permissionsForRoles(['splitter']))).toBe(true);
    expect(canPriceOrders(permissionsForRoles(['owner']))).toBe(true);
    expect(canPriceOrders(permissionsForRoles(['accountant']))).toBe(false);
    expect(canPriceOrders(permissionsForRoles(['purchasing']))).toBe(false);
    expect(canPriceOrders(permissionsForRoles(['warehouse']))).toBe(false);
  });
});

describe('the shipping address', () => {
  it('needs the governorate from the list, the markaz or city, and the rest in detail', () => {
    expect(EG_GOVERNORATES).toHaveLength(27);
    expect(addressSchema.parse({ governorate: 'الجيزة', area: ' 6 أكتوبر\n', details: ' الحي السابع،  عمارة 12\n\n\n الدور 3 ' })).toEqual({
      governorate: 'الجيزة',
      area: '6 أكتوبر',
      details: 'الحي السابع، عمارة 12\n\nالدور 3',
    });
    const issues = (address) => addressSchema.safeParse(address).error?.issues.map((issue) => [issue.path.join('.'), issue.message]);
    expect(issues(undefined)).toEqual([['', ADDRESS_MISSING]]);
    expect(issues({ governorate: 'Cairo', area: '', details: '' })).toEqual([
      ['governorate', 'اختار المحافظة من القايمة'],
      ['area', 'اكتب المركز أو المدينة'],
      ['details', 'اكتب العنوان بالتفصيل'],
    ]);
    expect(issues({ governorate: 'القاهرة', area: 'م', details: 'شارع 9' })).toEqual([
      ['area', 'اكتب اسم المركز أو المدينة كامل'],
      ['details', 'اكتب العنوان بالتفصيل: الشارع ورقم العمارة والدور والشقة'],
    ]);
    expect(issues({ ...ADDRESS, city: 'x' })).toBeTruthy(); // unknown field
    expect(formatAddress(ADDRESS)).toBe('الغربية — مركز طنطا\nشارع الجيش، عمارة 5، الدور التالت');
    expect(formatAddress(null)).toBe('');
  });

  it('the governorate is typed: its first letters suggest it, however it is spelled', () => {
    expect(matchGovernorates('م')).toEqual(['المنوفية', 'المنيا', 'مطروح']); // «ال» is skipped
    expect(matchGovernorates('ش')).toEqual(['الشرقية', 'كفر الشيخ', 'شمال سيناء']); // any word of the name
    expect(matchGovernorates('سوي')).toEqual(['السويس', 'بني سويف']);
    expect(matchGovernorates('الاسك')).toEqual(['الإسكندرية']); // one alef for all
    expect(matchGovernorates('')).toHaveLength(27);
    expect(matchGovernorates('xyz')).toEqual([]);
    expect(findGovernorate('منوفية')).toBe('المنوفية');
    expect(findGovernorate(' الاسكندريه ')).toBe('الإسكندرية'); // ه for ة
    expect(findGovernorate('المنوفيّة')).toBe('المنوفية'); // tashkeel ignored
    expect(findGovernorate('منوف')).toBeNull(); // not a whole name
    expect(normalizeArabic('الإسماعيليّة')).toBe('الاسماعيليه');
  });
});

describe('GSH', () => {
  const id = 'a'.repeat(24);

  it('the GSH number is the SHEIN order number: letters and digits, written any way', () => {
    expect(normalizeGshNumber(' gsh5y8k 20000abc ')).toBe('GSH5Y8K20000ABC');
    expect(normalizeGshNumber('#GSH-١٢٣٤٥')).toBe('GSH-12345');
    expect(normalizeGshNumber('GSH')).toBeNull();
    expect(normalizeGshNumber('جي اس اتش 123')).toBeNull();
    expect(normalizeGshNumber('GSH5Y8K<script>')).toBeNull();
  });

  it('a GSH is made of priced orders: each SHEIN number with its riyals and gift card — a field left empty is cleared', () => {
    expect(
      createBatchSchema.parse({
        purchases: [{ number: 'gsh123456', amountSar: '١٬٢٥٠٫٥', card: ' 1234-5678 abcd ' }],
        orderIds: [id, id],
        shippingMethod: 'sea',
      }),
    ).toEqual({ purchases: [{ number: 'GSH123456', amountSar: 1250.5, card: '12345678ABCD' }], orderIds: [id], shippingMethod: 'sea' });
    expect(batchDetailsSchema.parse({ purchases: [{ id: '', number: 'GSH123456', amountSar: 99, card: '' }], shippingMethod: '', note: '  ' })).toEqual({
      purchases: [{ number: 'GSH123456', amountSar: 99 }],
    });
    // card: null takes the saved one off; left out, the saved one stays
    expect(updateBatchSchema.parse({ purchases: [{ id, number: 'GSH123456', amountSar: 1, card: null }], rev: 3 })).toEqual({
      purchases: [{ id, number: 'GSH123456', amountSar: 1, card: null }],
      rev: 3,
    });
    expect(updateBatchSchema.safeParse({ purchases: [{ number: 'GSH123456', amountSar: 1 }] }).success).toBe(false); // which version it edits

    const fields = (data) => createBatchSchema.safeParse(data).error?.issues.map((issue) => issue.path.join('.'));
    const row = (number, extra) => ({ number, amountSar: 10, ...extra });
    expect(fields({ purchases: [], orderIds: [] })).toEqual(['purchases', 'orderIds']);
    expect(fields({ purchases: [row('GSH123456'), row('x!')], orderIds: [id] })).toEqual(['purchases.1.number']);
    expect(fields({ purchases: [row('GSH123456'), row('gsh 123456')], orderIds: [id] })).toEqual(['purchases.1.number']); // twice
    expect(fields({ purchases: Array.from({ length: 11 }, (_, i) => row(`GSH10000${i}`)), orderIds: [id] })).toEqual(['purchases']);
    expect(fields({ purchases: [row('GSH123456', { pieces: 3 })], orderIds: [id] })).toEqual(['purchases.0']); // nothing else
    expect(fields({ purchases: [row('GSH123456')], orderIds: [id], shippingMethod: 'air', amountPaid: 1 })).toEqual(['shippingMethod', '']);
    expect(fields({ purchases: [row('GSH123456')], orderIds: Array.from({ length: 201 }, (_, i) => String(i).padStart(24, '0')) })).toEqual(['orderIds']);
  });

  it('the riyals of a SHEIN number are written exactly: above zero, halalas at most, never rounded', () => {
    const amount = (value) => purchaseSarSchema.safeParse(value);
    expect(amount('1,250.75').data).toBe(1250.75);
    expect(amount('٩٩٫٩').data).toBe(99.9);
    expect(amount(0.1 + 0.2).data).toBe(0.3); // kept to the halala, never 0.30000000000000004
    expect(amount('10.005').error.issues[0].message).toContain('رقمين بعد العلامة');
    expect(amount('0').success).toBe(false);
    expect(amount('-5').success).toBe(false);
    expect(amount('').success).toBe(false);
    expect(amount('abc').success).toBe(false);
    expect(amount(1_000_001).success).toBe(false);
    expect(amount(Infinity).success).toBe(false);
  });

  it('a gift card number: letters and digits only, its PIN never — only its last 4 show', () => {
    expect(normalizeGiftCard(' ١٢٣٤ 5678-abcd ')).toBe('12345678ABCD');
    expect(normalizeGiftCard('123')).toBeNull();
    expect(normalizeGiftCard('1234<script>')).toBeNull();
    expect(normalizeGiftCard('1'.repeat(41))).toBeNull();
    expect(giftCardSchema.safeParse('12/34').success).toBe(false);
    expect(giftCardHint('12345678ABCD')).toBe('••••ABCD');
  });

  it('what a GSH cost in riyals is the sum of its numbers, in halalas — never drifts', () => {
    expect(purchasesTotalSar([{ amountSar: 0.1 }, { amountSar: 0.2 }])).toBe(0.3);
    expect(purchasesTotalSar([{ amountSar: 1250.5 }, { amountSar: null }, { number: 'GSH2' }, { amountSar: 99.99 }])).toBe(1350.49);
    expect(purchasesTotalSar([{ number: 'GSH1' }])).toBeNull();
    expect(purchasesTotalSar()).toBeNull();
  });

  it('tracking numbers: one or several at once, each once — one corrected on its own', () => {
    expect(addTrackingsSchema.parse({ numbers: [' ١٢٣ abc\n9 ', 'XY-55'], note: ' بالطيارة ' })).toEqual({ numbers: ['123 ABC 9', 'XY-55'], note: 'بالطيارة' });
    const fields = (data) => addTrackingsSchema.safeParse(data).error?.issues.map((issue) => issue.path.join('.'));
    expect(fields({ numbers: [] })).toEqual(['numbers']);
    expect(fields({ numbers: ['AB1234', 'ab1234'] })).toEqual(['numbers.1']);
    expect(fields({ numbers: ['ok123', ' '] })).toEqual(['numbers.1']);
    expect(fields({ numbers: Array.from({ length: 21 }, (_, i) => `TRK${i}00`) })).toEqual(['numbers']);
    expect(batchTrackingSchema.parse({ number: ' ١٢٣ ABC\n9 ' })).toEqual({ number: '123 ABC 9' });
    expect(batchTrackingSchema.safeParse({ number: ' ' }).error.issues.map((issue) => issue.message)).toEqual(['اكتب رقم التراك']);
  });

  it('flags a GSH still without a tracking number a few days after the SHEIN order', () => {
    const now = Date.parse('2026-12-06T12:00:00Z');
    const daysAgo = (days) => new Date(now - days * 86_400_000).toISOString();
    expect(trackingDue({ stage: 'ordered', createdAt: daysAgo(2) }, now).due).toBe(false);
    expect(trackingDue({ stage: 'ordered', createdAt: daysAgo(3) }, now).due).toBe(true);
    expect(trackingDue({ stage: 'in_transit', createdAt: daysAgo(10) }, now).due).toBe(false);
  });

  it('many orders move one step together, only through the steps that need nothing else', () => {
    expect(bulkStatusSchema.parse({ ids: [id, id], status: 'shipping' })).toEqual({ ids: [id], status: 'shipping' });
    expect(bulkStatusSchema.safeParse({ ids: [id], status: 'ordered' }).success).toBe(false); // only through a GSH
    expect(bulkStatusSchema.safeParse({ ids: [], status: 'shipping' }).success).toBe(false);
    expect(previousStatus('shipping')).toBe('sorted');
    expect(previousStatus('in_warehouse')).toBe('ordered');
    expect(previousStatus('ordered')).toBe('priced');
    expect(previousStatus('priced')).toBe('payment_verified');
    expect(bulkStatusSchema.safeParse({ ids: [id], status: 'priced' }).success).toBe(false); // only by saving the pricing
  });
});

describe('activity log', () => {
  it('every action has a label and a filter group', () => {
    for (const action of ACTIVITY_LIST) {
      expect(ACTIVITY_META[action]?.label).toBeTruthy();
      expect(ACTIVITY_GROUPS[ACTIVITY_META[action].group]).toBeTruthy();
    }
    expect(activitiesOfGroup('orders')).toContain('order.payment_verified');
    expect(activitiesOfGroup('support')).not.toContain('order.payment_verified');
  });

  it('only the owner manages settings and reads the whole log', () => {
    expect(permissionsForRoles(['owner'])).toEqual(expect.arrayContaining(['settings:manage', 'activity:read']));
    for (const role of ROLE_LIST.filter((r) => r !== 'owner')) {
      expect(permissionsForRoles([role])).not.toContain('settings:manage');
      expect(permissionsForRoles([role])).not.toContain('activity:read');
    }
  });
});

describe('order flow and roles', () => {
  it('only allows the next step, and only to the right role', () => {
    expect(transitionPermission('pending', 'shipping')).toBeNull();
    expect(availableTransitions('pending', permissionsForRoles(['accountant']))).toEqual(['payment_verified', 'rejected']);
    expect(availableTransitions('pending', permissionsForRoles(['warehouse']))).toEqual([]);
    // priced by «مسؤول التسعير», then bought on SHEIN (in a GSH) by the GSH team, then received by the warehouse
    expect(availableTransitions('payment_verified', permissionsForRoles(['splitter']))).toEqual(['priced']);
    expect(availableTransitions('payment_verified', permissionsForRoles(['purchasing']))).toEqual([]);
    expect(availableTransitions('priced', permissionsForRoles(['purchasing']))).toEqual(['ordered']);
    expect(availableTransitions('priced', permissionsForRoles(['splitter']))).toEqual([]);
    expect(availableTransitions('payment_verified', permissionsForRoles(['warehouse']))).toEqual([]);
    expect(availableTransitions('ordered', permissionsForRoles(['warehouse']))).toEqual(['in_warehouse']);
    expect(availableTransitions('ordered', permissionsForRoles(['tracking']))).toEqual([]);
    expect(availableTransitions('in_warehouse', permissionsForRoles(['warehouse']))).toEqual(['sorted']);
    expect(availableTransitions('sorted', permissionsForRoles(['shipping']))).toEqual(['shipping']);
    expect(availableTransitions('delivered', permissionsForRoles(['owner']))).toEqual([]);
  });

  it("the customer's journey hides the team's own steps, and says what they can still change", () => {
    expect(ORDER_FLOW).toEqual(['pending', 'payment_verified', 'priced', 'ordered', 'in_warehouse', 'sorted', 'shipping', 'delivered']);
    expect(CUSTOMER_FLOW).toEqual(['pending', 'payment_verified', 'in_warehouse', 'sorted', 'shipping', 'delivered']);
    expect(customerStatus('priced')).toBe('payment_verified');
    expect(customerStatus('ordered')).toBe('payment_verified');
    expect(customerStatus('sorted')).toBe('sorted');
    const editable = (status) => [canCustomerEditRequest(status), canCustomerEditAddress(status)];
    expect(editable('pending')).toEqual([true, true]);
    expect(editable('rejected')).toEqual([true, true]);
    expect(editable('payment_verified')).toEqual([false, true]);
    expect(editable('priced')).toEqual([false, true]);
    expect(editable('ordered')).toEqual([false, true]);
    expect(editable('in_warehouse')).toEqual([false, false]);
    expect(editable('delivered')).toEqual([false, false]);
    expect(STATUS_META.pending.label).toBe('في انتظار تأكيد الدفع');
  });

  it('the team reads its own names of the stages, the customer keeps theirs', () => {
    expect(statusLabel('payment_verified')).toBe('تم التحقق من الدفع');
    expect(statusLabel('payment_verified', { team: true })).toBe('في انتظار التسعير');
    expect(statusLabel('priced', { team: true })).toBe('في انتظار الطلب من شي إن');
    expect(statusLabel('ordered', { team: true })).toBe('اتطلب من شي إن');
    expect(statusLabel('in_warehouse')).toBe('وصل المخزن');
    expect(statusLabel('in_warehouse', { team: true })).toBe('في انتظار الفرز');
    expect(statusLabel('pending', { team: true })).toBe('في انتظار تأكيد الدفع'); // the same for both
    expect(statusLabel('nope')).toBe('nope');
    // every status has its name, its step and its log entry
    for (const status of ORDER_FLOW) {
      expect(STATUS_META[status].label).toBeTruthy();
      expect(STATUS_META[status].step).toBeTruthy();
    }
    expect(STATUS_ACTIVITY.priced).toBe('order.priced');
  });

  it('an order is priced until it is delivered, never while its payment is refused', () => {
    for (const status of ['pending', 'payment_verified', 'priced', 'ordered', 'in_warehouse', 'sorted', 'shipping']) expect(canPriceOrder(status)).toBe(true);
    for (const status of ['rejected', 'delivered', undefined]) expect(canPriceOrder(status)).toBe(false);
  });

  it('each step of a bag is its own role, so one member can do one step or several', () => {
    expect(permissionsForRoles(['saudi'])).toContain('saudi:receive');
    expect(permissionsForRoles(['tracking'])).not.toContain('saudi:receive');
    expect(permissionsForRoles(['warehouse'])).not.toContain('saudi:receive');
    expect(permissionsForRoles(['tracking', 'saudi'])).toEqual(expect.arrayContaining(['tracking:manage', 'saudi:receive']));
    expect(BATCH_STAGE_LIST).toEqual(['ordered', 'in_transit', 'in_saudi', 'arrived']);
    expect(splitGshNumbers(' GSH1  GSH2,GSH3\nGSH4 ')).toEqual(['GSH1', 'GSH2', 'GSH3', 'GSH4']);
  });

  it('the owner can do every step of the happy path', () => {
    const owner = permissionsForRoles(['owner']);
    for (let i = 0; i < ORDER_FLOW.length - 1; i += 1) {
      expect(availableTransitions(ORDER_FLOW[i], owner)).toContain(ORDER_FLOW[i + 1]);
    }
  });

  it('every role can read orders, customers, answer support and write shortages; only some see money', () => {
    for (const role of ROLE_LIST) {
      const permissions = permissionsForRoles([role]);
      expect(permissions).toEqual(expect.arrayContaining(['orders:read', 'customers:read', 'support:manage', 'shortages:manage']));
    }
    expect(permissionsForRoles(['warehouse'])).not.toContain('finance:read');
    expect(permissionsForRoles(['support'])).not.toContain('finance:read');
    expect(permissionsForRoles(['accountant'])).toContain('finance:read');
  });

  it("changing a customer's order is its own role the owner gives; wiping the data is the owner's alone", () => {
    expect(permissionsForRoles(['editor'])).toContain('orders:edit');
    expect(permissionsForRoles(['editor'])).not.toContain('finance:read');
    for (const role of ROLE_LIST.filter((r) => !['owner', 'editor'].includes(r))) expect(permissionsForRoles([role])).not.toContain('orders:edit');
    for (const role of ROLE_LIST.filter((r) => r !== 'owner')) expect(permissionsForRoles([role])).not.toContain('data:reset');
    expect(permissionsForRoles(['owner'])).toEqual(expect.arrayContaining(['orders:edit', 'data:reset', 'shortages:manage']));
  });
});

describe('where a visitor came from', () => {
  const SITE = 'https://3allmodashein.vercel.app';
  const detect = (path = '/', referrer = '', userAgent = 'Mozilla/5.0 (Linux; Android 10; K) Chrome/131.0.0.0 Mobile') =>
    detectTrafficSource({ url: `${SITE}${path}`, referrer, userAgent });

  it.each([
    ['/?utm_source=instagram&utm_medium=story', { channel: 'instagram', via: 'link', medium: 'story' }],
    ['/?utm_source=WhatsApp&utm_medium=status&utm_campaign=eid', { channel: 'whatsapp', via: 'link', medium: 'status', campaign: 'eid' }],
    ['/?src=wa', { channel: 'whatsapp', via: 'link' }],
    ['/?utm_source=l.instagram.com', { channel: 'instagram', via: 'link' }],
    ['/?utm_source=mona_blog', { channel: 'other', via: 'link', label: 'mona_blog' }],
    ['/?utm_source=facebook&utm_medium=cpc', { channel: 'facebook', via: 'ad', medium: 'cpc' }],
    ['/?gclid=abc', { channel: 'google', via: 'ad' }],
    ['/?ttclid=abc', { channel: 'tiktok', via: 'ad' }],
    ['/?igsh=abc', { channel: 'instagram', via: 'link' }],
    ['/?fbclid=abc', { channel: 'facebook', via: 'link' }],
  ])('a link like %s', (path, expected) => {
    expect(detect(path)).toEqual(expected);
  });

  it('in-app browsers name their app (and settle fbclid between Facebook and Instagram)', () => {
    const instagram = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Mobile/15E148 Instagram 337.0.3.23.54 (iPhone14,5; iOS 17_5)';
    expect(detect('/', '', instagram)).toEqual({ channel: 'instagram', via: 'app' });
    expect(detect('/?fbclid=x', '', instagram)).toEqual({ channel: 'instagram', via: 'link' });
    expect(detect('/', '', 'Mozilla/5.0 (Linux; Android 12; wv) Chrome/131 [FB_IAB/FB4A;FBAV/490.0.0.40.108;]')).toEqual({ channel: 'facebook', via: 'app' });
    expect(detect('/', '', 'Mozilla/5.0 [FBAN/MessengerForiOS;FBAV/400.0]')).toEqual({ channel: 'messenger', via: 'app' });
    expect(detect('/', '', 'Mozilla/5.0 (Linux; Android 13) trill_350001 BytedanceWebview/d8a21c6')).toEqual({ channel: 'tiktok', via: 'app' });
  });

  it.each([
    ['android-app://com.whatsapp/', { channel: 'whatsapp', via: 'referrer', referrer: 'com.whatsapp' }],
    ['https://l.instagram.com/', { channel: 'instagram', via: 'referrer', referrer: 'l.instagram.com' }],
    ['https://lm.facebook.com/', { channel: 'facebook', via: 'referrer', referrer: 'lm.facebook.com' }],
    ['https://www.google.com.eg/', { channel: 'google', via: 'referrer', referrer: 'google.com.eg' }],
    ['https://mail.google.com/', { channel: 'email', via: 'referrer', referrer: 'mail.google.com' }],
    ['https://t.me/somechannel', { channel: 'telegram', via: 'referrer', referrer: 't.me' }],
    ['https://some-blog.com/post', { channel: 'referral', via: 'referrer', label: 'some-blog.com', referrer: 'some-blog.com' }],
  ])('the page that linked here: %s', (referrer, expected) => {
    expect(detect('/', referrer)).toEqual(expected);
  });

  it('nothing to tell → direct; our own pages are not a source', () => {
    expect(detect('/')).toEqual({ channel: 'direct', via: 'none' });
    expect(detect('/', `${SITE}/login`)).toEqual({ channel: 'direct', via: 'none' });
    expect(detectTrafficSource({})).toEqual({ channel: 'direct', via: 'none' });
    expect(detect('/', 'not a url')).toEqual({ channel: 'direct', via: 'none' });
  });

  it('never keeps markup or overly long values', () => {
    const { label, campaign } = detect(`/?utm_source=${encodeURIComponent('<img src=x onerror=alert(1)>evil')}&utm_campaign=${'x'.repeat(300)}`);
    expect(label).toBe('evil');
    expect(campaign).toHaveLength(80);
  });

  it('tracking links, and the parameters removed from the address bar', () => {
    expect(trackingLink(`${SITE}/`, { channel: 'instagram', medium: 'story', campaign: 'عرض العيد' })).toBe(
      `${SITE}/?utm_source=instagram&utm_medium=story&utm_campaign=%D8%B9%D8%B1%D8%B6+%D8%A7%D9%84%D8%B9%D9%8A%D8%AF`,
    );
    expect(TRACKING_PARAMS).toEqual(expect.arrayContaining(['utm_source', 'src', 'fbclid', 'gclid']));
    expect(TRACKING_PARAMS).not.toContain('ref'); // «رقم المرجع» in support links
    expect(channelLabel('other', 'mona_blog')).toBe('mona_blog');
    expect(channelLabel('instagram')).toBe('إنستجرام');
    expect(channelLabel(null)).toBe('مش معروف');
    expect(mediumLabel('story')).toBe('ستوري');
    expect(mediumLabel('custom')).toBe('custom');
  });
});

describe('places, devices and time spent, in words', () => {
  it.each([
    ['EG', 'مصر'],
    ['SA', 'المملكة العربية السعودية'],
    ['AE', 'الإمارات العربية المتحدة'],
    [null, null],
    [undefined, null],
  ])('the country %s is named %s — a customer place is never more precise than that', (code, expected) => {
    expect(countryName(code)).toBe(expected);
  });

  it('names devices the way people say them', () => {
    expect(deviceName({ type: 'phone', brand: 'Samsung', model: 'Galaxy A52' })).toBe('Samsung Galaxy A52');
    expect(deviceName({ type: 'phone', brand: 'Apple', model: 'iPhone 13' })).toBe('iPhone 13');
    expect(deviceName({ type: 'phone', brand: 'Xiaomi', model: 'Xiaomi 13T' })).toBe('Xiaomi 13T');
    expect(deviceName({ type: 'desktop', brand: 'Apple' })).toBe('Mac');
    expect(deviceName({ type: 'desktop', os: 'Windows' })).toBe('كمبيوتر Windows');
    expect(deviceName(null)).toBeNull();
    expect(deviceSoftware({ os: 'Android', osVersion: '14', browser: 'Chrome', browserVersion: '131' })).toBe('Android 14 · Chrome 131');
    expect(deviceSoftware({ os: 'iOS', osVersion: '17.5', app: 'Instagram' })).toBe('iOS 17.5 · متصفح Instagram');
  });

  it.each([
    [0, 'أقل من دقيقة'],
    [59, 'دقيقة'],
    [130, 'دقيقتين'],
    [300, '5 دقايق'],
    [900, '15 دقيقة'],
    [3600, 'ساعة'],
    [4500, 'ساعة و 15 دقيقة'],
    [7380, 'ساعتين و 3 دقايق'],
  ])('%i seconds → %s', (seconds, words) => {
    expect(formatTimeSpent(seconds)).toBe(words);
  });

  it('counts the Arabic way', () => {
    expect([0, 1, 2, 3, 10, 11, 1500].map((n) => formatCount(n, VISITS))).toEqual([
      'مفيش زيارات',
      'زيارة واحدة',
      'زيارتين',
      '3 زيارات',
      '10 زيارات',
      '11 زيارة',
      '1,500 زيارة',
    ]);
  });

  it('online leases outlast the beats, and visits restart after the usual 30 minutes', () => {
    expect(PRESENCE.leaseMs).toBeGreaterThan(PRESENCE.beatMs);
    expect(PRESENCE.renewAfterMs).toBeLessThan(PRESENCE.beatMs);
    expect(PRESENCE.newVisitAfterMs).toBe(30 * 60 * 1000);
    expect(PRESENCE.idleAfterMs).toBeLessThan(PRESENCE.newVisitAfterMs);
  });
});

describe('late orders and conversations', () => {
  const HOUR = 3_600_000;
  const now = Date.parse('2026-12-04T12:00:00Z');
  const hoursAgo = (hours) => new Date(now - hours * HOUR).toISOString();

  it('flags an order that stayed in its stage longer than that stage allows', () => {
    expect(orderDelay({ status: 'pending', since: hoursAgo(23) }, now).late).toBe(false); // payment checked the same day
    expect(orderDelay({ status: 'pending', since: hoursAgo(25) }, now)).toMatchObject({ late: true, inStageMs: 25 * HOUR, limitMs: 24 * HOUR });
    expect(orderDelay({ status: 'payment_verified', since: hoursAgo(23) }, now).late).toBe(false); // priced the same day
    expect(orderDelay({ status: 'payment_verified', since: hoursAgo(25) }, now).late).toBe(true);
    expect(orderDelay({ status: 'priced', since: hoursAgo(47) }, now).late).toBe(false); // bought on SHEIN within 2 days
    expect(orderDelay({ status: 'priced', since: hoursAgo(49) }, now).late).toBe(true);
    expect(orderDelay({ status: 'ordered', since: hoursAgo(20 * 24) }, now).late).toBe(false); // SHEIN + the forwarder: up to 3 weeks
    expect(orderDelay({ status: 'ordered', since: hoursAgo(22 * 24) }, now).late).toBe(true);
    expect(orderDelay({ status: 'shipping', since: hoursAgo(8 * 24) }, now).late).toBe(true);
  });

  it('never flags orders that are done or waiting on the customer, nor an unknown start', () => {
    expect(orderDelay({ status: 'delivered', since: hoursAgo(1000) }, now).late).toBe(false);
    expect(orderDelay({ status: 'rejected', since: hoursAgo(1000) }, now).late).toBe(false);
    expect(orderDelay({ status: 'pending', since: null }, now).late).toBe(false);
    expect(orderDelay({ status: 'pending', since: 'not a date' }, now).late).toBe(false);
    expect(isActiveOrder('pending')).toBe(true);
    expect(isActiveOrder('shipping')).toBe(true);
    expect(isActiveOrder('delivered')).toBe(false);
    expect(isActiveOrder('rejected')).toBe(false);
  });

  it('flags a conversation once the customer waited too long for the team — answered or closed ones never', () => {
    expect(supportDelay({ status: 'open', waitingSince: hoursAgo(1) }, now)).toEqual({ waiting: true, late: false, waitingMs: HOUR });
    expect(supportDelay({ status: 'open', waitingSince: new Date(now - 3 * HOUR) }, now)).toMatchObject({ waiting: true, late: true });
    expect(supportDelay({ status: 'answered', waitingSince: hoursAgo(30) }, now)).toMatchObject({ waiting: false, late: false });
    expect(supportDelay({ status: 'open', waitingSince: null }, now).waiting).toBe(false);
    expect(supportDelay(undefined, now).waiting).toBe(false);
  });

  it('says how long something has been waiting, in its largest unit', () => {
    expect([0, 30_000, 5 * 60_000, HOUR, 2 * HOUR + 59 * 60_000, 25 * HOUR, 49 * HOUR, 5 * 24 * HOUR].map(formatWaited)).toEqual([
      'أقل من دقيقة',
      'أقل من دقيقة',
      '5 دقايق',
      'ساعة',
      'ساعتين',
      'يوم',
      'يومين',
      '5 أيام',
    ]);
  });

  it('counts orders and conversations the way people say them', () => {
    expect([0, 1, 2, 5, 12].map((n) => formatCount(n, ORDERS))).toEqual(['مفيش طلبات', 'طلب واحد', 'طلبين', '5 طلبات', '12 طلب']);
    expect([0, 1, 2, 4, 30].map((n) => formatCount(n, CONVERSATIONS))).toEqual(['مفيش محادثات', 'محادثة واحدة', 'محادثتين', '4 محادثات', '30 محادثة']);
    expect([1, 2, 3, 100].map((n) => formatCount(n, PRODUCTS))).toEqual(['منتج واحد', 'منتجين', '3 منتجات', '100 منتج']);
    expect([0, 1, 2, 10, 11].map((n) => formatCount(n, PHOTOS))).toEqual(['مفيش صور', 'صورة واحدة', 'صورتين', '10 صور', '11 صورة']);
    expect([1, 2, 7].map((n) => formatCount(n, LINKS))).toEqual(['لينك واحد', 'لينكين', '7 لينكات']);
  });
});

describe('isReadyToBuy — may the order enter a GSH', () => {
  it('once priced: the price in riyals, its rate and how many products — no other step', () => {
    expect(isReadyToBuy({})).toBe(false);
    expect(isReadyToBuy({ payment: { orderPriceSar: 250, sarRate: 13.5, itemsCount: 4 } })).toBe(true);
    expect(isReadyToBuy({ payment: { orderPriceSar: 250, sarRate: 13.5 } })).toBe(false); // no count
    expect(isReadyToBuy({ payment: { orderPriceSar: 250, itemsCount: 4 } })).toBe(false); // no rate
    expect(isReadyToBuy({ payment: { receivedAmount: 1500 } })).toBe(false); // only the money confirmed
  });
});
