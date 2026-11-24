// Browser E2E for the admin panel — see README "E2E tests".
// Needs: API running on a freshly seeded DB (npm run db:fresh) and this app running (npm run dev).
// Env: ADMIN_URL (default http://localhost:5173), API_URL (default https://api.halalshodai.xyz/api/v1), PW_CHANNEL (default chrome).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = (process.env.ADMIN_URL || 'http://localhost:5173').replace(/\/$/, '');
const API = (process.env.API_URL || 'https://api.halalshodai.xyz/api/v1').replace(/\/$/, '');
const OUT = path.resolve('e2e/screenshots');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  ok ? pass++ : fail++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  — ${extra}` : ''}`);
};

const browser = await chromium.launch({ headless: true, channel: process.env.PW_CHANNEL || 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

// react-hot-toast renders the newest toast first; give it a moment to appear.
const toast = async () => { await page.waitForTimeout(400); return (await page.locator('[role="status"]').first().textContent({ timeout: 5000 }).catch(() => '')) || ''; };
const shot = (n) => page.screenshot({ path: path.join(OUT, `${n}.png`), fullPage: false });

try {
  // ── Login ─────────────────────────────────────────────
  await page.goto(BASE + '/products');
  await page.waitForURL('**/login');
  check('unauthenticated → /login', page.url().endsWith('/login'));
  check('Bangla by default', (await page.locator('button[type=submit]').textContent())?.includes('লগইন'));

  await page.fill('input[type=email]', 'admin@example.com');
  await page.fill('input[type=password]', 'wrong-password');
  await page.click('button[type=submit]');
  check('wrong password shows error', (await toast()).length > 0);

  await page.fill('input[type=password]', 'ChangeMe@123');
  await page.click('button[type=submit]');
  await page.waitForURL('**/products', { timeout: 10000 });
  check('login returns to requested page', page.url().endsWith('/products'));

  // ── Session restore on reload (refresh cookie) ────────
  await page.reload();
  await page.waitForSelector('table tbody tr td', { timeout: 10000 });
  check('session survives reload', page.url().endsWith('/products'));

  // ── Dashboard ─────────────────────────────────────────
  await page.goto(BASE + '/');
  await page.waitForSelector('.recharts-surface', { timeout: 10000 });
  const kpis = await page.locator('main .shadow-card').count();
  check('dashboard renders KPIs + charts', kpis >= 6 && (await page.locator('.recharts-surface').count()) >= 2, `cards=${kpis}`);
  await shot('01-dashboard');

  // ── Products list + filters ───────────────────────────
  await page.goto(BASE + '/products');
  await page.waitForSelector('table tbody tr');
  const rows = await page.locator('table tbody tr').count();
  check('product list', rows === 20, `rows=${rows}`);
  await page.fill('input[type=search]', 'honey');
  await page.waitForFunction(() => location.search.includes('search=honey'));
  await page.waitForTimeout(600);
  const honeyRows = await page.locator('table tbody tr').count();
  check('search filter (URL synced)', honeyRows >= 4 && honeyRows < 20, `rows=${honeyRows}`);

  // ── Edit existing product ─────────────────────────────
  await page.locator('table tbody tr').first().click();
  await page.waitForURL(/\/products\/\d+$/);
  await page.waitForSelector('input[name="name"]');
  const editId = page.url().split('/').pop();
  check('edit form loads product', (await page.inputValue('input[name="name"]')).length > 0);
  await page.fill('input[name="metaTitle"]', 'E2E meta title');
  await page.click('button[type=submit]');
  check('save product', /আপডেট|updated/i.test(await toast()));
  const apiProduct = await (await fetch(`${API}/products/${(await page.inputValue('input[name="slug"]'))}`)).json();
  check('change persisted', apiProduct.data?.metaTitle === 'E2E meta title', `id=${editId}`);
  await shot('02-product-edit');

  // ── Create product with variants + image upload ──────
  await page.goto(BASE + '/products/new');
  await page.fill('input[name="name"]', 'E2E Organic Ghee');
  await page.fill('input[name="nameBn"]', 'ইটুই অর্গানিক ঘি');
  await page.getByRole('switch').first().click(); // hasVariants (first switch on the page is the card toggle)
  await page.fill('input[name="variants.0.name"]', '500g');
  await page.fill('input[name="variants.0.regularPrice"]', '900');
  await page.fill('input[name="variants.0.salePrice"]', '950'); // invalid: sale > regular
  await page.fill('input[name="variants.0.stock"]', '12');
  await page.click('button[type=submit]');
  await page.waitForTimeout(300);
  check('client validation: sale > regular', (await page.locator('text=/সেল প্রাইস|Sale price cannot/').count()) > 0);
  await page.fill('input[name="variants.0.salePrice"]', '850');
  await page.getByRole('button', { name: /ভ্যারিয়েন্ট যোগ করুন|Add variant/ }).click();
  await page.fill('input[name="variants.1.name"]', '1kg');
  await page.fill('input[name="variants.1.regularPrice"]', '1700');
  await page.fill('input[name="variants.1.stock"]', '8');
  // image upload through the hidden file input
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.locator('input[type=file]').first().setInputFiles({ name: 'ghee.png', mimeType: 'image/png', buffer: png });
  await page.waitForSelector('img[src*="/uploads/products/"]', { timeout: 10000 });
  check('image uploaded & previewed', true);
  await page.click('button[type=submit]');
  await page.waitForURL(/\/products\/\d+$/, { timeout: 10000 });
  const created = await (await fetch(`${API}/products/e2e-organic-ghee`)).json();
  check('create variant product', created.data?.variants?.length === 2 && created.data.stock === 20 && created.data.images.length === 1,
    `variants=${created.data?.variants?.length} stock=${created.data?.stock}`);
  await shot('03-product-new');

  // ── Categories ────────────────────────────────────────
  await page.goto(BASE + '/categories');
  await page.waitForSelector('main ul li >> text=/sundarban-honey');
  check('category tree', (await page.locator('main ul li').count()) >= 20, String(await page.locator('main ul li').count()));
  await page.getByRole('button', { name: /নতুন ক্যাটাগরি|Add category/ }).click();
  await page.fill('div[role=dialog] input[name="name"]', 'E2E Category');
  await page.getByRole('dialog').getByRole('button', { name: /সংরক্ষণ|Save/ }).click();
  await page.waitForSelector('text=E2E Category', { timeout: 5000 });
  check('create category via modal', true);

  // ── Orders: status flow ───────────────────────────────
  await page.goto(BASE + '/orders?status=pending');
  await page.waitForSelector('table tbody tr');
  await page.locator('table tbody tr').first().click();
  await page.waitForURL(/\/orders\/\d+$/);
  const orderId = page.url().split('/').pop();
  await page.getByRole('button', { name: /অর্ডার কনফার্ম করুন|Confirm order/ }).click();
  await page.getByRole('dialog').locator('textarea').fill('Called customer, confirmed');
  await page.getByRole('dialog').getByRole('button', { name: /নিশ্চিত করুন|Confirm/ }).click();
  await page.waitForSelector('text=Called customer, confirmed', { timeout: 5000 });
  const ord = await (await fetch(`${API}/admin/orders/${orderId}`, { headers: { Authorization: `Bearer ${await adminToken()}` } })).json();
  check('order confirmed via UI', ord.data?.status === 'confirmed');
  await page.fill('input[list=couriers]', 'Steadfast');
  await page.locator('input[name="trackingCode"]').fill('SF-E2E-1');
  await page.getByRole('button', { name: /সংরক্ষণ|Save/ }).last().click();
  check('save courier/tracking', /সংরক্ষিত|Saved/.test(await toast()));
  await shot('04-order-detail');

  // print view (new tab)
  const [print] = await Promise.all([ctx.waitForEvent('page'), page.locator('a[href$="/print"]').click()]);
  await print.waitForSelector('table');
  const printText = await print.textContent('body');
  check('print invoice (Bangla)', printText.includes('ইনভয়েস') && printText.includes('SF-E2E-1'));
  await print.screenshot({ path: path.join(OUT, '05-print.png') });
  await print.close();

  // ── Generic resources ─────────────────────────────────
  await page.goto(BASE + '/coupons');
  await page.waitForSelector('table tbody tr');
  await page.getByRole('button', { name: /নতুন কুপন|Add coupon/ }).click();
  await page.fill('div[role=dialog] input[name="code"]', 'E2ETEST');
  await page.fill('div[role=dialog] input[name="value"]', '15');
  await page.fill('div[role=dialog] input[name="expiresAt"]', '2027-01-31T23:59');
  await page.getByRole('dialog').getByRole('button', { name: /সংরক্ষণ|Save/ }).click();
  await page.waitForSelector('text=E2ETEST');
  check('create coupon', true);
  // clearing a date must store null (not 1970)
  await page.locator('tr', { hasText: 'E2ETEST' }).click();
  await page.fill('div[role=dialog] input[name="expiresAt"]', '');
  await page.getByRole('dialog').getByRole('button', { name: /সংরক্ষণ|Save/ }).click();
  await page.waitForTimeout(800);
  const coupons = await (await fetch(`${API}/admin/coupons?search=E2ETEST`, { headers: { Authorization: `Bearer ${await adminToken()}` } })).json();
  check('cleared expiry saved as null', coupons.data?.[0]?.expiresAt === null, String(coupons.data?.[0]?.expiresAt));

  for (const route of ['brands', 'banners', 'delivery-zones', 'blog', 'pages']) {
    await page.goto(BASE + '/' + route);
    await page.waitForSelector('table tbody tr', { timeout: 8000 });
    check(`resource page /${route}`, (await page.locator('table tbody tr').count()) > 0);
  }
  // rich text editor in blog modal
  await page.goto(BASE + '/blog');
  await page.waitForSelector('table tbody tr');
  await page.locator('table tbody tr').first().click();
  await page.waitForSelector('.ProseMirror');
  check('rich text editor loads content', ((await page.locator('.ProseMirror').textContent()) || '').length > 10);
  await shot('06-blog-modal');
  await page.keyboard.press('Escape');

  // ── Reviews, customers, settings, roles ───────────────
  await page.goto(BASE + '/reviews');
  await page.waitForSelector('article');
  const before = await page.locator('article').count();
  await page.locator('article').first().getByRole('button', { name: /অনুমোদন|Approve/ }).click();
  await page.waitForTimeout(800);
  check('approve review removes it from pending', (await page.locator('article').count()) === before - 1, `${before}→${await page.locator('article').count()}`);

  await page.goto(BASE + '/customers');
  await page.waitForSelector('table tbody tr');
  await page.locator('table tbody tr').first().click();
  await page.waitForURL(/\/customers\/\d+$/);
  await page.waitForSelector('text=/ঠিকানা|Addresses/', { timeout: 8000 });
  check('customer detail', true);

  await page.goto(BASE + '/settings');
  await page.waitForSelector('input[name="site_name"]');
  await page.getByRole('button', { name: /যোগাযোগ|Contact/ }).first().click();
  // Wait for the stored settings to load into the form (any seeded hotline).
  await page.waitForFunction(() => Boolean(document.querySelector('input[name="hotline"]')?.value));
  await page.fill('input[name="hotline"]', '09611-000000');
  await page.click('form button[type=submit]');
  check('save settings', /সংরক্ষিত|Saved/.test(await toast()));
  const pub = await (await fetch(`${API}/settings`)).json();
  check('setting visible publicly', pub.data?.hotline === '09611-000000');

  await page.goto(BASE + '/roles');
  await page.waitForSelector('main section >> text=Super Admin');
  check('roles page', (await page.locator('main section').count()) >= 3);

  // ── Orders → Incomplete orders ────────────────────────
  {
    const products = (await (await fetch(`${API}/products?limit=40`)).json()).data;
    const simple = products.find((p) => !p.hasVariants && (p.stock ?? 1) > 0) ?? products[0];
    const draftBody = { draftId: `e2e-draft-${Date.now()}`, phone: '01788000123', name: 'Draft Buyer', address: 'House 3, Banani', items: [{ productId: simple.id, quantity: 1 }] };
    const saved = await (await fetch(`${API}/checkout/draft`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draftBody) })).json();
    check('draft endpoint saves', saved.data?.saved === true, JSON.stringify(saved).slice(0, 120));
    await page.goto(BASE + '/');
    await page.waitForSelector('[data-testid=nav-badge]', { timeout: 70000 });
    check('sidebar shows the incomplete count', (await page.locator('[data-testid=nav-badge]').first().innerText()).trim() !== '');
    await page.locator('aside nav').getByRole('button', { name: /অর্ডার|Orders/ }).first().click();
    await page.locator('aside nav').getByRole('link', { name: /অসম্পূর্ণ অর্ডার|Incomplete orders/ }).click();
    await page.waitForSelector('table tbody tr >> text=01788000123');
    await page.locator('table tbody tr', { hasText: '01788000123' }).click();
    const inc = page.getByRole('dialog');
    await inc.getByRole('button', { name: /অর্ডার তৈরি করুন|Create order/ }).click();
    await inc.locator('select[name=deliveryZoneId]').selectOption({ index: 1 });
    await inc.getByRole('button', { name: /অর্ডার তৈরি করুন|Create order/ }).click();
    const created = await toast();
    check('create an order from an incomplete checkout', /ORD-/.test(created), created);
    await shot('13-incomplete-orders');
  }

  // ── Marketing Tools → Facebook Catalogue ─────────────
  await page.locator('aside nav').getByRole('button', { name: /মার্কেটিং টুলস|Marketing Tools/ }).click();
  await page.locator('aside nav').getByRole('link', { name: 'Facebook Catalogue' }).click();
  await page.waitForSelector('text=/ফিড লিংক|Feed link/');
  await page.locator('main button[role=switch]').first().click();
  await page.locator('main form button[type=submit]').click();
  await page.waitForSelector('input[name=feedUrl]');
  const feedUrl = await page.inputValue('input[name=feedUrl]');
  const feedRes = await fetch(feedUrl);
  const feedText = await feedRes.text();
  check('facebook catalogue: feed link works (CSV with products)', feedRes.ok && feedText.startsWith('id,title,description,availability') && feedText.split('\n').length > 10, `${feedRes.status}`);
  await page.reload();
  await page.waitForSelector('[data-testid=last-fetch]');
  check('facebook catalogue: shows when the feed was downloaded', !/এখনো ডাউনলোড হয়নি|Not downloaded yet/.test(await page.locator('[data-testid=last-fetch]').innerText()));
  await shot('12-facebook-catalogue');

  // ── API Gateway → Courier API ─────────────────────────
  await page.locator('aside nav').getByRole('button', { name: 'API Gateway' }).click();
  await page.locator('aside nav').getByRole('link', { name: 'Courier API' }).click();
  await page.waitForSelector('form[data-courier="steadfast"]');
  check('courier API page lists 4 couriers', (await page.locator('form[data-courier]').count()) === 4);
  const sf = page.locator('form[data-courier="steadfast"]');
  await sf.locator('button[role="switch"]').click();
  await sf.locator('input[name="apiKey"]').fill('e2e-api-key-0001');
  await sf.locator('input[name="secretKey"]').fill('e2e-secret-key-7777');
  await sf.locator('button[type=submit]').click();
  check('save courier credentials', /সেভ|saved/i.test(await toast()));
  await sf.locator('text=…7777').waitFor();
  check('secret shown only as last 4, input cleared', (await sf.locator('input[name="secretKey"]').inputValue()) === '');
  await page.reload();
  await page.waitForSelector('form[data-courier="steadfast"] >> text=…7777');
  const html = await page.content();
  check('secret never sent back to the browser', !html.includes('e2e-secret-key-7777'));
  await shot('08-courier-api');

  // ── Send to courier → sticker (needs the API's STEADFAST_API_URL pointed at a fake) ──
  await page.goto(BASE + '/orders?status=confirmed');
  await page.waitForSelector('table tbody tr');
  await page.locator('table tbody tr').first().click();
  await page.waitForURL(/\/orders\/\d+$/);
  const shipId = page.url().split('/').pop();
  await page.getByRole('button', { name: /প্রসেসিং শুরু করুন|Start processing/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: /নিশ্চিত করুন|Confirm/ }).click();
  await page.getByRole('button', { name: /কুরিয়ারে পাঠান|Send to courier/ }).click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('select[name=courier]').waitFor();
  check('send dialog offers Steadfast', (await dlg.locator('select[name=courier] option').allTextContents()).some((s) => s.includes('Steadfast')));
  await dlg.getByRole('button', { name: /এখনই পাঠান|Send now/ }).click();
  await page.waitForSelector('[data-testid=courier-booking]');
  const shipped = (await (await fetch(`${API}/admin/orders/${shipId}`, { headers: { Authorization: `Bearer ${await adminToken()}` } })).json()).data;
  check('send to courier: consignment saved, order shipped', shipped.status === 'shipped' && shipped.courierName === 'Steadfast' && /^\d+$/.test(shipped.trackingCode || ''), `${shipped.status} ${shipped.trackingCode}`);
  await shot('09-sent-to-courier');
  check('courier-booked order: no manual delivered/returned', (await page.locator('[data-testid=courier-controlled]').count()) === 1 && (await page.getByRole('button', { name: /^(ডেলিভারড|Delivered|Mark delivered)/ }).count()) === 0);

  // ── Change status right in the order list (pending → confirmed) ──
  await page.goto(BASE + '/orders?status=pending');
  await page.waitForSelector('table tbody tr select[name^=status-]');
  const firstSelect = page.locator('table tbody tr select[name^=status-]').first();
  const inlineId = (await firstSelect.getAttribute('name')).replace('status-', '');
  check('inline status: shipped is not offered', !(await firstSelect.locator('option').allTextContents()).some((s) => /শিপড|পাঠানো হয়েছে|Shipped/.test(s)));
  await firstSelect.selectOption('confirmed');
  await toast();
  const inlineOrder = (await (await fetch(`${API}/admin/orders/${inlineId}`, { headers: { Authorization: `Bearer ${await adminToken()}` } })).json()).data;
  check('inline status change from the list', inlineOrder.status === 'confirmed', inlineOrder.status);
  await shot('09b-inline-status');

  const stickerPage = await ctx.newPage();
  await stickerPage.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  await stickerPage.goto(`${BASE}/orders/stickers?ids=${shipId}`);
  await stickerPage.waitForSelector('section.sticker svg rect');
  await stickerPage.waitForFunction(() => window.__printed > 0, null, { timeout: 5000 });
  const stickerText = await stickerPage.locator('section.sticker').innerText();
  check('sticker shows consignment, customer and COD', stickerText.includes(shipped.trackingCode) && stickerText.includes(shipped.customerPhone) && stickerText.includes(shipped.orderNumber));
  const decoded = await stickerPage.evaluate(async () => {
    if (!('BarcodeDetector' in window)) return 'unsupported';
    const svg = document.querySelector('section.sticker svg');
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 300;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 50, 50, 1100, 200);
    const found = await new window.BarcodeDetector({ formats: ['code_128'] }).detect(c);
    return found[0]?.rawValue ?? 'none';
  });
  check('sticker barcode decodes to the consignment ID', decoded === shipped.trackingCode || decoded === 'unsupported', decoded);
  await stickerPage.screenshot({ path: path.join(OUT, '10-sticker.png') });
  await stickerPage.close();

  // ── Bulk: select orders in the list → send to courier → print all stickers ──
  const tok = await adminToken();
  const authJson = { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' };
  const confirmedRows = (await (await fetch(`${API}/admin/orders?status=confirmed&limit=50`, { headers: authJson })).json()).data;
  for (const o of confirmedRows) await fetch(`${API}/admin/orders/${o.id}/status`, { method: 'PATCH', headers: authJson, body: JSON.stringify({ status: 'processing' }) });
  await page.goto(BASE + '/orders');
  await page.waitForSelector('table tbody tr');
  await page.locator('table tbody tr').filter({ hasText: /পাঠানো হয়েছে|Shipped/ }).first().locator('input[type=checkbox]').check();
  await page.waitForSelector('[data-testid=bulk-bar]');
  check('bulk: shipped order cannot be sent again', await page.getByRole('button', { name: /কুরিয়ারে পাঠান \(০\)|Send to courier \(0\)/ }).isDisabled());
  await page.goto(BASE + '/orders?status=processing');
  await page.waitForSelector('table tbody tr');
  const procCount = await page.locator('table tbody tr').count();
  await page.locator('table thead input[type=checkbox]').check();
  check('bulk: select all on page', (await page.locator('table tbody input[type=checkbox]:checked').count()) === procCount, `rows=${procCount}`);
  await page.getByRole('button', { name: /কুরিয়ারে পাঠান \(|Send to courier \(/ }).click();
  const bulkDlg = page.getByRole('dialog');
  await bulkDlg.locator('select[name=bulkCourier]').waitFor(); // appears once the API couriers are loaded
  check('bulk dialog offers API and by-hand couriers', (await bulkDlg.locator('select[name=bulkCourier] option').allTextContents()).join('|').match(/Steadfast · API.*Paperfly/) !== null);
  await bulkDlg.getByRole('button', { name: /টি অর্ডার পাঠান|Send \d+ order/ }).click();
  await bulkDlg.locator('tbody tr td .text-green-700, tbody tr td .text-red-700').first().waitFor({ timeout: 20000 });
  const okRows = await bulkDlg.locator('tbody tr td .text-green-700').count();
  check('bulk: every processing order booked', okRows === procCount, `${okRows}/${procCount}`);
  await shot('11-bulk-sent');
  const [bulkStickers] = await Promise.all([ctx.waitForEvent('page'), bulkDlg.getByRole('link', { name: /স্টিকার প্রিন্ট|Print stickers/ }).click()]);
  await bulkStickers.addInitScript(() => { window.print = () => {}; });
  await bulkStickers.waitForSelector('section.sticker');
  await bulkStickers.waitForTimeout(800);
  check('bulk stickers: one per order', (await bulkStickers.locator('section.sticker').count()) === procCount);
  await bulkStickers.close();
  await bulkDlg.locator('button', { hasText: /বন্ধ করুন|Close/ }).click();

  // ── Language switch ───────────────────────────────────
  await page.getByRole('button', { name: 'EN' }).click();
  await page.waitForSelector('text=Roles & permissions');
  check('switch to English', (await page.locator('nav >> text=Dashboard').count()) > 0);
  await page.reload();
  await page.waitForSelector('nav >> text=Dashboard');
  check('language persists after reload', true);

  // ── Mobile layout ─────────────────────────────────────
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE + '/orders');
  await page.waitForSelector('table tbody tr');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check('no horizontal page scroll on mobile', !overflow);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.waitForSelector('aside:visible >> text=Products');
  check('mobile drawer opens', true);
  await shot('07-mobile-drawer');
  await page.setViewportSize({ width: 1360, height: 900 });

  // ── Logout ────────────────────────────────────────────
  await page.goto(BASE + '/');
  await page.waitForSelector('.recharts-surface');
  await page.locator('header button:has(span.rounded-full)').click();
  await page.getByRole('button', { name: /Log out|লগআউট/ }).click();
  await page.waitForURL('**/login');
  await page.reload();
  await page.waitForSelector('input[type=email]');
  check('logout clears session (stays logged out after reload)', page.url().endsWith('/login'));

  // ── Staff: limited permissions ────────────────────────
  await page.fill('input[type=email]', 'staff@example.com');
  await page.fill('input[type=password]', 'ChangeMe@123');
  await page.click('button[type=submit]');
  await page.waitForSelector('nav >> text=Orders');
  const navText = await page.locator('aside nav').first().textContent();
  check('staff nav hides settings/admins', !navText.includes('Settings') && !navText.includes('Admin users') && navText.includes('Orders'));
  await page.goto(BASE + '/settings');
  await page.waitForSelector('text=Access denied');
  check('staff blocked from /settings', true);
  check('staff nav hides API Gateway', !navText.includes('API Gateway'));
  await page.goto(BASE + '/orders');
  await page.waitForSelector('table tbody tr');
  check('staff can open orders', true);
} catch (err) {
  check('UNCAUGHT', false, err.message.split('\n')[0]);
  await shot('zz-error');
}

const relevantErrors = consoleErrors.filter((e) => !/401|403|Unauthorized|Failed to load resource/.test(e));
check('no console/page errors', relevantErrors.length === 0, relevantErrors.slice(0, 3).join(' | '));

await browser.close();
console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

var cachedToken; // var: function is called before this line runs
async function adminToken() {
  if (cachedToken) return cachedToken;
  const r = await fetch(`${API}/admin/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@example.com', password: 'ChangeMe@123' }) });
  cachedToken = (await r.json()).data.accessToken;
  return cachedToken;
}
