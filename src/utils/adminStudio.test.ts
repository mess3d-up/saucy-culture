import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DEFAULT_STORE_SETTINGS, INITIAL_PRODUCTS, LOOKBOOK_SHOTS, UPLOADED_IMAGE_LIBRARY } from '../data/catalog.js';
import type { Order } from '../types/store.js';
import { buildOrdersCsv } from './commerce.js';
import { photoPath, decodeStorePhoto, homeContent, validateSettings, StoreInputError } from './storeEditor.js';

test('bundled photos and store settings work in the editor', () => {
  validateSettings(DEFAULT_STORE_SETTINGS);
  for (const image of [...UPLOADED_IMAGE_LIBRARY.map(x => x.path), ...INITIAL_PRODUCTS.flatMap(p => [p.image, ...p.gallery])]) {
    assert.equal(photoPath(image), image);
  }
  assert.throws(() => validateSettings({ ...DEFAULT_STORE_SETTINGS, vipDiscountPercent: 100 }), StoreInputError);
  assert.throws(() => validateSettings({ ...DEFAULT_STORE_SETTINGS, shippingFeeINR: -1 }), StoreInputError);
});

test('photo sources are limited to store assets and secure links', () => {
  assert.equal(photoPath('https://images.example.org/a.jpg'), 'https://images.example.org/a.jpg');
  for (const image of ['http://example.org/file.jpg','file:///a.jpg','data:text/plain,abc','/assets/../example.png','//example.org/test.jpg', '/assets/vector.svg']) {
    assert.throws(() => photoPath(image), StoreInputError);
  }
});

test('each homepage look is unique and contains up to four product links', () => {
  const sample = {
    banners: Array.from({ length: 3 }, () => ({ title: 'Drop', caption: 'Court', photo: LOOKBOOK_SHOTS[0].src, alt: 'A jersey', enabled: false })),
    looks: Array.from({ length: 8 }, (_, i) => ({ ...LOOKBOOK_SHOTS[i % LOOKBOOK_SHOTS.length], id: 'look-' + i, slugs: ['jersey','jersey'] })),
  };
  const clean = homeContent(sample);
  assert.equal(clean.banners[0].enabled, true);
  assert.equal(clean.banners[1].enabled, false);
  assert.deepEqual(clean.looks[0].slugs, ['jersey']);
  assert.throws(() => homeContent({ ...sample, looks: sample.looks.slice(1) }), StoreInputError);
  sample.looks[0].slugs = ['a','b','c','d','e'];
  assert.throws(() => homeContent(sample), StoreInputError);
  sample.looks[0] = sample.looks[1];
  assert.throws(() => homeContent(sample), StoreInputError);
});

test('bounded baseline JPEG with one scan, no extra data or oversized frames', () => {
  // Minimal one-pixel grayscale JPEG with unit quantizer and single-symbol DC and AC tables.
  const pixel = Buffer.from([255,216,255,219,0,67,0,...Array(64).fill(1),
    255,192,0,11,8,0,1,0,1,1,1,17,0,
    255,196,0,38,0,1,...Array(16).fill(0),16,1,...Array(16).fill(0),
    255,218,0,8,1,1,0,0,63,0,63,255,217]);
  assert.deepEqual(decodeStorePhoto(pixel.toString('base64')), pixel);
  for (const bad of [pixel.subarray(0,-2), Buffer.concat([pixel,Buffer.from('tail')]), Buffer.alloc(1048577), Buffer.from('text')]) {
    assert.throws(() => decodeStorePhoto(bad.toString('base64')), StoreInputError);
  }
  pixel.writeUInt16BE(3000, pixel.indexOf(Buffer.from([255,192])) + 5);
  assert.throws(() => decodeStorePhoto(pixel.toString('base64')), StoreInputError);
});

test('CSV opens customer text as text and preserves numeric totals', () => {
  const csv = buildOrdersCsv([{ orderNumber: 'SC1', customerName: '  =1+1', totalINR: 990, items: [] } as unknown as Order]);
  assert.ok(csv.includes("'  =1+1"));
  assert.ok(csv.includes('"990"'));
});

test('offline API rejects signed-out access and non-COD checkout', async () => {
  // Only this isolated test process uses memory-based rate limits. No production DB or Google calls.
  const env = ['DATABASE_URL', 'VERCEL', 'VERCEL_ENV', 'NODE_ENV', 'ADMIN_PASSWORD', 'ADMIN_STAFF_PASSWORDS'];
  const saved = env.map(k => process.env[k]);
  env.forEach(k => { delete process.env[k]; });
  try {
    const { createApiApp } = await import('../server/app.js');
    const server = createApiApp().listen(0, '127.0.0.1');
    try {
      await once(server, 'listening');
      const addr = server.address();
      assert.ok(addr && typeof addr === 'object');
      const host = 'http://127.0.0.1:' + addr.port;
      const loginUrl = host + '/api/session/login';
      const attempt = (source: string, name: string) => fetch(loginUrl, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Store-Admin': source },
        body: JSON.stringify({ name, password: 'test-only-invalid-value' }),
      });
      const denied = await attempt('1', 'owner');
      assert.equal(denied.status, 401);
      assert.equal(denied.headers.get('set-cookie'), null);
      assert.equal((await attempt('0', 'owner')).status, 403);
      process.env.ADMIN_PASSWORD = 'isolated-test-credential-12345';
      assert.equal((await attempt('1', 'owner')).status, 401);
      assert.equal((await attempt('1', 'staff@example.invalid')).status, 401);
      for (const [method, path] of [['GET','dashboard'],['PUT','settings'],['POST','photos'],['POST','team'],['DELETE','audit-logs']]) {
        const reply = await fetch(host + '/api/admin/' + path, { method });
        assert.equal(reply.status, 401);
        assert.match(reply.headers.get('cache-control') ?? '', /no-store/);
        assert.deepEqual(Object.keys(await reply.json()), ['error']);
      }
      const checkout = await fetch(host + '/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [{ productId: 'test', size: 'M', qty: 1 }], paymentMethod: 'UPI_DIRECT' }) });
      assert.equal(checkout.status, 400);
      assert.match(await checkout.text(), /Cash on Delivery/);
    } finally { server.close(); }
  } finally {
    env.forEach((k,i) => { if (saved[i] === undefined) delete process.env[k]; else process.env[k] = saved[i]; });
  }
});

test('the real campaigns and looks validate and render in the editor with all slides intact', async () => {
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { StoreStudio } = await import('../components/StoreStudio.js');
  const { lookDefaults } = await import('../components/CourtAndCircleSection.js');
  const { campaignDefaults } = await import('../components/HeroSection.js');
  const homepage = homeContent({ banners: campaignDefaults, looks: lookDefaults });
  assert.equal(homepage.looks.length, 8);
  assert.equal(homepage.banners.length, 3);
  const markup = renderToStaticMarkup(createElement(StoreStudio, {
    value: { ...DEFAULT_STORE_SETTINGS, homepage, heroTitle: 'Preview headline' },
    change: () => {}, products: INITIAL_PRODUCTS, busy: false, setBusy: () => {}, upload: async () => '',
  }));
  assert.match(markup, /Preview headline/);
  assert.match(markup, /Upload photo/);
  assert.match(markup, /Shop the look/);
});
