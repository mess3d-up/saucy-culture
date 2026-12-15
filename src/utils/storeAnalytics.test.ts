import test from 'node:test';
import assert from 'node:assert/strict';
import { merchantPolicies } from './commerce.js';
import type { Product } from '../types/store.js';

// Run entirely offline in the test worker. No live property, network, or real orders.
test('GA4 waits for consent, deduplicates page views and excludes tracking links and private fields', async () => {
  const scripts: { src?: string }[] = [];
  const browser: { dataLayer?: IArguments[] } = {};
  const choices = new Map<string, string>();
  const page = new URL('https://www.saucyculture.in/?utm_source=example');
  const fixture = {
    window: browser, location: page,
    localStorage: { setItem: (k: string, v: string) => choices.set(k, v), getItem: (k: string) => choices.get(k) },
    document: {
      querySelector: () => ({ content: 'G-TESTONLY00' }), title: 'Saucy Culture',
      referrer: 'https://www.saucyculture.in/?track=PRIVATE',
      createElement: () => ({}), head: { appendChild: (script: object) => scripts.push(script) },
    },
  };
  const originals = Object.getOwnPropertyDescriptors(globalThis);
  try {
    for (const [key, value] of Object.entries(fixture)) Object.defineProperty(globalThis, key, { configurable: true, value });
    const ga = await import('../lib/storeAnalytics.js');
    assert.equal(ga.savedConsent(), null);
    ga.trackPage(null);
    ga.setMeasurement('decline');
    ga.trackLayout(true);
    assert.equal(scripts.length, 0);
    assert.equal(browser.dataLayer, undefined);
    ga.setMeasurement('allow');
    ga.setMeasurement('allow');
    assert.equal(scripts.length, 1);
    assert.equal(ga.savedConsent(), 'allow');
    assert.match(scripts[0].src || '', /gtag\/js\?id=G-TESTONLY00$/);
    ga.trackPage(null);
    ga.trackPage(null);
    page.pathname = '/products/example';
    ga.trackPage({ id: 'shirt', name: 'Tee', category: 'Tees', priceINR: 1699 } as Product);
    const item = { productId: 'shirt', size: 'L' as const, name: 'Tee', qty: 1, priceINR: 1699, customerPhone: 'PRIVATE' };
    ga.trackBag('add_to_cart', [item]);
    ga.trackBag('begin_checkout', [item], 1529);
    ga.trackBag('purchase', [item], 1529, { id: 'TEST-ORDER', shipping: 149 });
    const commands = () => (browser.dataLayer || []).map(args => Array.from(args));
    const events = () => commands().filter(a => a[0] === 'event');
    assert.deepEqual(events().map(a => a[1]), ['page_view','page_view','view_item','add_to_cart','begin_checkout','purchase']);
    const sale = events().at(-1)?.[2];
    assert.equal(sale.currency, 'INR');
    assert.equal(sale.transaction_id, 'TEST-ORDER');
    assert.equal(sale.value, 1529);
    assert.equal(sale.shipping, 149);
    assert.equal(sale.items[0].price, 1529);
    assert.ok(!JSON.stringify(commands()).includes('PRIVATE'));
    page.search = '?track=PRIVATE&key=PRIVATE';
    ga.trackLayout(true);
    page.search = '';
    page.pathname = '/admin';
    ga.trackPage(null);
    page.pathname = '/';
    ga.setMeasurement('decline');
    ga.trackBag('add_to_cart', [item]);
    assert.equal(events().length, 6);
    assert.equal(ga.savedConsent(), 'decline');
  } finally {
    for (const key of Object.keys(fixture)) {
      if (originals[key]) Object.defineProperty(globalThis, key, originals[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});


test('India offer markup follows the current free shipping threshold and exchange terms', () => {
  const settings = { freeShippingThresholdINR: 1999, shippingFeeINR: 149 };
  const offer = merchantPolicies(1699, settings);
  assert.equal(offer.shippingDetails.shippingRate.value, 149);
  assert.equal(offer.shippingDetails.shippingDestination.addressCountry, 'IN');
  assert.equal(merchantPolicies(1999, settings).shippingDetails.shippingRate.value, 0);
  assert.equal(merchantPolicies(2100, { ...settings, freeShippingThresholdINR: 2600, shippingFeeINR: 99 }).shippingDetails.shippingRate.value, 99);
  assert.equal(offer.hasMerchantReturnPolicy.merchantReturnDays, 7);
  assert.deepEqual(offer.hasMerchantReturnPolicy.refundType, ['https://schema.org/ExchangeRefund', 'https://schema.org/StoreCreditRefund']);
});
