import type { OrderItemRecord, Product } from '../types/store';

// Only a public GA4 web stream ID belongs here. No collection on previews or private routes.
const stream = document.querySelector<HTMLMetaElement>('meta[name="ga4-measurement-id"]')?.content.trim() || '';
const consentKey = 'sc.analytics.v1';
const host = 'https://www.saucyculture.in';
const isShopPage = () => (location.pathname === '/' || /^\/products\/[^/]+$/.test(location.pathname))
  && !new URLSearchParams(location.search).has('track') && !new URLSearchParams(location.search).has('key');
const isStore = () => location.origin === host && isShopPage();
// Show the same choice in our QA preview, but never install a tag or transmit preview activity.
export const analyticsAvailable = /^G-[A-Z0-9]+$/.test(stream) && isShopPage() &&
  (location.origin === host || location.hostname.endsWith('-mess3dup.vercel.app'));
export type Consent = 'allow' | 'decline' | null;
export function savedConsent(): Consent {
  try {
    const value = localStorage.getItem(consentKey);
    return value === 'allow' || value === 'decline' ? value : null;
  } catch { return null; }
}
const browser = window as unknown as Window & { dataLayer?: unknown[] } & Record<string, unknown>;
let started = false;
let allowed = false;
let lastPage = '';
const safeLocation = () => host + location.pathname;
function tag(...args: unknown[]) {
  if (!args.length) return;
  (browser.dataLayer ??= []).push(arguments);
}
export function setMeasurement(value: Consent) {
  if (!analyticsAvailable || !value) return;
  try { localStorage.setItem(consentKey, value); } catch { /* Private mode can use an in-memory choice. */ }
  allowed = value === 'allow' && isStore();
  browser['ga-disable-' + stream] = !allowed;
  if (!allowed) {
    lastPage = '';
    if (started) {
      tag('consent', 'update', { analytics_storage: 'denied' });
      for (const name of ['_ga', '_ga_' + stream.slice(2)]) {
        try { document.cookie = name + '=; Max-Age=0; Path=/; Domain=www.saucyculture.in; Secure; SameSite=Lax'; } catch { /* Storage may be disabled. */ }
      }
    }
    return;
  }
  try {
    if (started) { tag('consent', 'update', { analytics_storage: 'granted' }); return; }
    tag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    tag('js', new Date());
    tag('config', stream, {
      send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
      page_location: safeLocation(), page_referrer: document.referrer.split('/').slice(0, 3).join('/'), cookie_domain: 'www.saucyculture.in',
    });
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'origin';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + stream;
    document.head.appendChild(script);
    started = true;
  } catch { allowed = false; }
}
function send(event: string, fields: Record<string, unknown>) {
  if (!allowed || !started || !isStore()) return;
  try { tag('event', event, { ...fields, send_to: stream, page_location: safeLocation(), page_title: document.title }); }
  catch { /* Measurement cannot interrupt a purchase. */ }
}
export function trackPage(product: Product | null) {
  if (!allowed || !isStore() || lastPage === location.pathname) return;
  if (!product && location.pathname !== '/') return;
  lastPage = location.pathname;
  send('page_view', {});
  if (product) send('view_item', { currency: 'INR', value: product.priceINR,
    items: [{ item_id: product.id, item_name: product.name, item_category: product.category, price: product.priceINR, quantity: 1 }] });
}
export function trackLayout(swipe: boolean) {
  send('select_content', { content_type: 'product_layout', content_id: swipe ? 'swipe' : 'grid' });
}
export function trackBag(event: 'add_to_cart' | 'remove_from_cart' | 'view_cart' | 'begin_checkout' | 'purchase',
  rows: OrderItemRecord[], net?: number, receipt?: { id: string; shipping: number }) {
  if (!allowed || !rows.length) return;
  try {
    const gross = rows.reduce((sum, row) => sum + row.priceINR * row.qty, 0);
    const value = net ?? gross;
    const ratio = gross > 0 ? value / gross : 1;
    // Explicit allowlist. Never send the order object, tracking key, address, phone or form values.
    const items = rows.map(row => ({ item_id: row.productId, item_name: row.name, item_variant: row.size,
      price: Number((row.priceINR * ratio).toFixed(2)), quantity: row.qty }));
    send(event, { items, value, currency: 'INR', ...(receipt ? { transaction_id: receipt.id, shipping: receipt.shipping } : {}) });
  } catch { /* A malformed saved cart must not affect checkout. */ }
}
