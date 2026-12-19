import { decodeStorePhoto, StoreInputError } from '../utils/storeEditor.js';
import { readPhoto, storePhoto } from './repository.js';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { assertProductionDatabaseConfigured, isProductionRuntime } from '../db/index.js';
import { buildRestockPitch, merchantPolicies, outfitMatch, productSearchCopy, storefrontProduct } from '../utils/commerce.js';
import { extractRequestIp, isOwnerEmail, verifySession, sameSiteRequest, login, logout } from './auth.js';
import { dispatchWebPushBatch, getWebPushStatus } from './push.js';
import { isHoneypotTriggered, RATE_LIMITS, rateLimitMiddleware } from './rateLimit.js';
import {
  addAdminEmail,
  deleteExpiredPushEndpoints,
  deleteProductAdmin,
  getAdminRole,
  getAuditLogsWithVerification,
  getStorageInfo,
  getStoreSettings,
  joinOurCircle,
  listAdminDashboardData,
  listProducts,
  listPushSubscriptions,
  lookupOrderTracking,
  placeCustomerOrder,
  pruneAuditLogsOwnerOnly,
  recordPushBlastAudit,
  releaseExpiredReservations,
  removeAdminEmail,
  saveCartLead,
  saveProductAdmin,
  savePushSubscription,
  saveRestockAlert,
  seedDefaultCatalog,
  updateCartLeadStatusAdmin,
  updateOrderStatusAdmin,
  updateRestockAlertStatusAdmin,
  updateStoreSettingsAdmin,
  verifyDatabaseConnectionAndSchema,
  type ActorContext,
} from './repository.js';

interface AdminRequest extends Request {
  adminActor?: ActorContext;
}

async function requireAdmin(req: AdminRequest, res: Response, next: NextFunction) {
  try {
    const identity = await verifySession(req);
    const role = await getAdminRole(identity.email);
    if (!role) {
      res.status(403).json({ error: 'Account is not authorized for Saucy Culture Admin.' });
      return;
    }
    const ownerOnly = ['team', 'audit-logs'].includes(req.path.toLowerCase().split('/')[1]) && req.method !== 'GET';
    if (ownerOnly && (role !== 'OWNER' || !isOwnerEmail(identity.email))) {
      res.status(403).json({ error: 'Store owner access required.' });
      return;
    }
    req.adminActor = {
      email: identity.email,
      role,
      ipAddress: extractRequestIp(req),
    };
    next();
  } catch (err) {
    res.status(401).json({
      error: 'Sign in again.',
    });
  }
}

export function createApiApp() {
  assertProductionDatabaseConfigured();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use('/api', rateLimitMiddleware(RATE_LIMITS.globalApi));
  app.use(['/api/admin', '/api/track', '/api/orders'], (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  // Authenticate the entire namespace before reading potentially large request bodies.
  app.use('/api/session', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!sameSiteRequest(_req) || !_req.is('application/json')) {
      res.status(403).json({ error: 'Request denied.' }); return;
    }
    next();
  });
  app.post('/api/session/login', rateLimitMiddleware({ name: 'admin_login', windowMs: 900000, maxRequests: 8 }),
    express.json({ limit: '2kb' }), (req, res, next) => { void login(req, res, getAdminRole).catch(next); });
  app.post('/api/session/logout', (req, res, next) => { void logout(req, res).catch(next); });
  app.use('/api/admin', requireAdmin);
  app.post('/api/admin/photos', rateLimitMiddleware({ name: 'admin_photos', windowMs: 60000, maxRequests: 25 }),
    express.json({ limit: '1450kb' }), async (req: AdminRequest, res) => {
      try {
        const url = await storePhoto(decodeStorePhoto(req.body?.jpeg), req.adminActor!);
        res.status(201).json({ url });
      } catch (err) {
        res.status(err instanceof StoreInputError ? 400 : 503).json({
          error: err instanceof StoreInputError ? err.message : 'Photo upload unavailable. Try again later.',
        });
      }
    });
  app.use(express.json({ limit: '64kb' }));
  app.get('/media/:file', async (req, res, next) => {
    try {
      const photo = await readPhoto(String(req.params.file));
      if (!photo) { res.sendStatus(404); return; }
      res.set('Cache-Control', 'public, max-age=31536000, immutable')
        .set('X-Content-Type-Options', 'nosniff').type('image/jpeg').send(photo);
    } catch (err) { next(err); }
  });

  app.get('/api/health', async (_req, res) => {
    try {
      const dbStatus = await verifyDatabaseConnectionAndSchema();
      const ok = !isProductionRuntime() || (dbStatus.mode === 'postgres' && dbStatus.connected);
      res.status(ok ? 200 : 503).json({ ok });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  // Public documents always use the configured storefront origin, never the request host.
  const origin = 'https://www.saucyculture.in';
  const productUrl = (slug: string) => origin + '/products/' + encodeURIComponent(slug);
  const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const notFound = '<!doctype html><html lang="en-IN"><title>Style unavailable | Saucy Culture</title><body><h1>This style is unavailable</h1><a href="/">Shop the current collection</a></body></html>';
  const unavailable = (res: Response) => res.status(503).set('Retry-After','120').set('Cache-Control', 'no-store')
    .type('html').send('<!doctype html><html lang="en-IN"><title>Saucy Culture</title><body><p>The collection is temporarily unavailable. Please try again shortly.</p><a href="/">Visit the shop</a></body></html>');

  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /api/admin/\nDisallow: /api/track\n\nSitemap: ' + origin + '/sitemap.xml\n');
  });

  app.get('/sitemap.xml', async (_req, res) => {
    try {
      const products = await listProducts(false);
      // Each live product contributes one canonical URL and its own primary photo.
      const pages = new Map<string, string>([[origin + '/', '']]);
      for (const product of products) {
        if (!product.active || !product.slug) continue;
        let imageTag = '';
        if (product.image && URL.canParse(product.image, origin)) {
          const photo = new URL(product.image, origin);
          if (photo.protocol === 'https:' && !photo.username && !photo.password) {
            imageTag = '<image:image><image:loc>' + escapeHtml(photo.href) + '</image:loc></image:image>';
          }
        }
        pages.set(productUrl(product.slug), imageTag);
      }
      const entries = Array.from(pages, ([url, imageTag]) => '<url><loc>' + escapeHtml(url) + '</loc>' + imageTag + '</url>');
      res.type('application/xml').set('Cache-Control','public, max-age=0, s-maxage=300').send(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' + entries.join('\n') + '\n</urlset>'
      );
    } catch { unavailable(res); }
  });

  app.get('/products/:slug', async (req, res) => {
    try {
      const [products, settings] = await Promise.all([listProducts(false), getStoreSettings()]);
      if (settings.maintenanceMode) return unavailable(res);
      const listing = products.find(p => p.active && p.slug === req.params.slug);
      if (!listing) return res.status(404).type('html').send(notFound);
      const product = storefrontProduct(listing);
      const url = productUrl(product.slug);
      const { title, summary } = productSearchCopy(product);
      const description = (product.description || product.spec || product.name).replace(/\s+/g, ' ').trim();
      const match = outfitMatch(product, products);
      const image = new URL(product.image, origin);
      if (!['https:', 'http:'].includes(image.protocol)) return res.status(404).type('html').send(notFound);
      const available = Object.values(product.stockBySize).some(n => Number(n) > 0);
      const schema = [{
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Saucy Culture', item: origin + '/' },
          { '@type': 'ListItem', position: 2, name: product.name, item: url },
        ],
      }, {
        '@context': 'https://schema.org', '@type': 'Product', name: product.name,
        description, image: [image.href], url, category: product.category,
        brand: { '@type': 'Brand', name: 'Saucy Culture' },
        offers: { '@type': 'Offer', url, price: product.priceINR, priceCurrency:'INR',
          ...merchantPolicies(product.priceINR, settings),
          seller: { '@type': 'OnlineStore', '@id': origin + '/#store', name: 'Saucy Culture', url: origin + '/' },
          availability: 'https://schema.org/' + (available ? 'InStock' : 'OutOfStock') },
      }];
      const meta = [
        '<title>' + escapeHtml(title) + '</title>',
        '<link rel="canonical" href="' + escapeHtml(url) + '" />',
        '<meta name="description" content="' + escapeHtml(summary) + '" />',
        '<meta property="og:type" content="product" />',
        '<meta property="og:title" content="' + escapeHtml(title) + '" />',
        '<meta property="og:description" content="' + escapeHtml(summary) + '" />',
        '<meta property="og:url" content="' + escapeHtml(url) + '" />',
        '<meta property="og:image" content="' + escapeHtml(image.href) + '" />',
        '<meta property="og:image:alt" content="' + escapeHtml(product.name) + '" />',
        '<script type="application/ld+json" id="page-schema">' + JSON.stringify(schema).replaceAll('<','\\u003c') + '</script>',
      ].join('\n');
      const related = products.filter(p => p.active && p.slug && p.slug !== product.slug && p.category === product.category)
        .slice(0, 3).map(p => '<li><a href="' + escapeHtml(productUrl(p.slug)) + '">' + escapeHtml(p.name) + '</a></li>').join('');
      const intro = '<main style="max-width:54rem;margin:auto;padding:5vw"><a href="/">Saucy Culture</a><h1>' + escapeHtml(product.name) +
        '</h1><img width="350" style="max-width:100%" src="' + escapeHtml(image.href) + '" alt="' + escapeHtml(product.name) +
        '"><p>₹' + Number(product.priceINR).toLocaleString('en-IN') + (available ? ' · In stock' : ' · Out of stock') +
        '</p><p>' + escapeHtml(description) + '</p>' +
        (product.spec && product.spec !== description ? '<p>' + escapeHtml(product.spec) + '</p>' : '') +
        (match ? '<p>Wear it with <a href="' + escapeHtml(productUrl(match.slug)) + '">' + escapeHtml(match.name) + '</a></p>' : '') +
        (related ? '<nav aria-label="More in this category"><h2>More ' + escapeHtml(product.category) + '</h2><ul>' + related + '</ul></nav>' : '') +
        '<noscript>Enable JavaScript to select your size and check out.</noscript></main>';
      const template = await readFile(join(process.cwd(), 'dist', 'index.html'), 'utf8');
      const html = template.replace(/<title>[\s\S]*?<\/script>/, () => meta)
        .replace(/<div id="root">[\s\S]*?<\/div>/, () => '<div id="root">' + intro + '</div>');
      if (!html.includes(meta) || !html.includes(intro)) throw new Error('Missing product template');
      return res.type('html').set('Cache-Control', 'public, max-age=0, s-maxage=30').send(html);
    } catch (err) {
      console.error('Product rendering failed');
      return unavailable(res);
    }
  });

  // Public Storefront Endpoints
  app.get('/api/products', async (_req, res) => {
    try {
      const products = await listProducts(false);
      res.json({ products });
    } catch (err) {
      res.status(500).json({ error: err instanceof StoreInputError ? err.message : 'Failed to load products.' });
    }
  });

  app.get('/api/settings', async (_req, res) => {
    try {
      const settings = await getStoreSettings();
      res.json({ settings: { ...settings, upiId: '', upiMerchantName: '' } });
    } catch (err) {
      res.status(500).json({ error: err instanceof StoreInputError ? err.message : 'Failed to load settings.' });
    }
  });

  app.post('/api/orders', rateLimitMiddleware(RATE_LIMITS.orders), async (req, res) => {
    try {
      if (isHoneypotTriggered(req.body)) {
        res.status(400).json({ error: 'Unable to place order.' });
        return;
      }
      const result = await placeCustomerOrder(req.body);
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Unable to place order.' });
    }
  });

  app.get('/api/track', rateLimitMiddleware(RATE_LIMITS.track), async (req, res) => {
    try {
      const orderNumber = String(req.query.orderNumber ?? '');
      const trackingToken = String(req.query.trackingToken ?? req.query.token ?? '');
      const tracking = await lookupOrderTracking(orderNumber, trackingToken);
      if (!tracking) {
        res.status(404).json({ error: 'Order ID or tracking key is invalid.' });
        return;
      }
      res.json({ tracking });
    } catch {
      res.status(503).json({ error: 'Tracking is temporarily unavailable. Please try again.' });
    }
  });

  app.post('/api/circle', rateLimitMiddleware(RATE_LIMITS.circle), async (req, res) => {
    try {
      if (isHoneypotTriggered(req.body)) {
        res.status(400).json({ error: 'Unable to join Our Circle.' });
        return;
      }
      const result = await joinOurCircle(req.body);
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Unable to join Our Circle.' });
    }
  });

  app.post('/api/leads', rateLimitMiddleware(RATE_LIMITS.leads), async (req, res) => {
    try {
      if (isHoneypotTriggered(req.body)) {
        res.status(400).json({ error: 'Unable to save lead.' });
        return;
      }
      const leadId = await saveCartLead(req.body);
      res.status(201).json({ leadId });
    } catch (err) {
      res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Unable to save lead.' });
    }
  });

  app.post(
    '/api/restock-alerts',
    rateLimitMiddleware(RATE_LIMITS.restockAlerts),
    async (req, res) => {
      try {
        if (isHoneypotTriggered(req.body)) {
          res.status(400).json({ error: 'Unable to save alert.' });
          return;
        }
        const alertId = await saveRestockAlert(req.body);
        res.status(201).json({ alertId });
      } catch (err) {
        res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Unable to save alert.' });
      }
    }
  );

  // Web Push Subscription Endpoints
  app.get('/api/push/public-key', (_req, res) => {
    const status = getWebPushStatus();
    res.json(status);
  });

  app.post(
    '/api/push/subscribe',
    rateLimitMiddleware(RATE_LIMITS.pushSubscribe),
    async (req, res) => {
      try {
        await savePushSubscription(req.body);
        res.status(201).json({ ok: true });
      } catch (err) {
        res
          .status(400)
          .json({ error: err instanceof StoreInputError ? err.message : 'Failed to save push subscription.' });
      }
    }
  );

  // Protected Admin Endpoints
  app.get('/api/admin/me', async (req: AdminRequest, res) => {
    const storage = await getStorageInfo();
    res.json({
      email: req.adminActor!.email,
      role: req.adminActor!.role,
      isOwner: isOwnerEmail(req.adminActor!.email),
      storageMode: storage.mode,
    });
  });

  app.get('/api/admin/dashboard', async (req: AdminRequest, res) => {
    try {
      const [products, settings, dashboard, storage] = await Promise.all([
        listProducts(true),
        getStoreSettings(),
        listAdminDashboardData(),
        getStorageInfo(),
      ]);
      const push = getWebPushStatus();
      res.json({
        ...dashboard,
        products,
        settings,
        storageMode: storage.mode,
        isOwner: isOwnerEmail(req.adminActor!.email),
        webPushConfigured: push.configured,
        cloudinaryConfigured: Boolean(
          process.env.CLOUDINARY_CLOUD_NAME &&
            process.env.CLOUDINARY_API_KEY &&
            process.env.CLOUDINARY_API_SECRET
        ),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof StoreInputError ? err.message : 'Failed to load admin console.' });
    }
  });

  app.post('/api/admin/sync-catalog', async (req: AdminRequest, res) => {
    try {
      const result = await seedDefaultCatalog(req.adminActor!);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof StoreInputError ? err.message : 'Sync failed.' });
    }
  });

  app.post('/api/admin/orders/release-expired', async (req: AdminRequest, res) => {
    try {
      const result = await releaseExpiredReservations(req.adminActor!);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof StoreInputError ? err.message : 'Failed to release expired holds.',
      });
    }
  });

  app.post('/api/admin/products', async (req: AdminRequest, res) => {
    try {
      const isNew = Boolean(req.body?.isNew);
      const { product, restockedSizes } = await saveProductAdmin(req.body, isNew, req.adminActor!);

      let pushDispatch = { sent: 0, failed: 0, configured: false };
      if (restockedSizes.length > 0 && product.active) {
        const settings = await getStoreSettings();
        const subs = await listPushSubscriptions({ topic: 'RESTOCK', productId: product.id });
        if (subs.length > 0) {
          const pitch = buildRestockPitch({
            productName: product.name,
            size: restockedSizes[0],
            promoCode: settings.vipPromoCode,
            discountPercent: settings.vipDiscountPercent,
          });
          const batchResult = await dispatchWebPushBatch(subs, {
            title: pitch.title,
            body: pitch.body,
            url: '/#shop',
            tag: `restock-${product.id}`,
          });
          if (batchResult.expiredEndpoints.length > 0) {
            await deleteExpiredPushEndpoints(batchResult.expiredEndpoints);
          }
          pushDispatch = {
            sent: batchResult.sent,
            failed: batchResult.failed,
            configured: batchResult.configured,
          };
        }
      }

      res.json({ product, restockedSizes, pushDispatch });
    } catch (err) {
      res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Unable to save product.' });
    }
  });

  app.delete('/api/admin/products/:id', async (req: AdminRequest, res) => {
    try {
      await deleteProductAdmin(String(req.params.id), req.adminActor!);
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Delete failed.' });
    }
  });

  app.patch('/api/admin/orders/:id', async (req: AdminRequest, res) => {
    try {
      const updated = await updateOrderStatusAdmin(
        {
          orderId: String(req.params.id),
          nextStatus: req.body.nextStatus,
          courierName: req.body.courierName,
          trackingId: req.body.trackingId,
        },
        req.adminActor!
      );
      res.json({ order: updated });
    } catch (err) {
      res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Order update failed.' });
    }
  });

  app.put('/api/admin/settings', async (req: AdminRequest, res) => {
    try {
      const settings = await updateStoreSettingsAdmin(req.body, req.adminActor!);
      res.json({ settings });
    } catch (err) {
      res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Settings update failed.' });
    }
  });

  app.post('/api/admin/team', async (req: AdminRequest, res) => {
    try {
      await addAdminEmail(String(req.body?.email ?? ''), req.adminActor!);
      res.status(201).json({ ok: true });
    } catch (err) {
      const msg = err instanceof StoreInputError ? err.message : 'Failed to add admin.';
      res.status(msg.includes('Owner') ? 403 : 400).json({ error: msg });
    }
  });

  app.delete('/api/admin/team/:email', async (req: AdminRequest, res) => {
    try {
      await removeAdminEmail(decodeURIComponent(String(req.params.email)), req.adminActor!);
      res.json({ ok: true });
    } catch (err) {
      res.status(403).json({ error: err instanceof StoreInputError ? err.message : 'Failed to remove admin.' });
    }
  });

  app.patch('/api/admin/leads/:id', async (req: AdminRequest, res) => {
    try {
      await updateCartLeadStatusAdmin(
        String(req.params.id),
        req.body.status,
        req.adminActor!
      );
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Update failed.' });
    }
  });

  app.patch('/api/admin/restock-alerts/:id', async (req: AdminRequest, res) => {
    try {
      await updateRestockAlertStatusAdmin(
        String(req.params.id),
        req.body.status,
        req.adminActor!
      );
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Update failed.' });
    }
  });

  // Cloudinary Direct Image Upload Signature
  app.post('/api/admin/cloudinary-signature', (_req: AdminRequest, res) => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || '';
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim() || '';
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || '';

    if (!cloudName || !apiKey || !apiSecret) {
      res.status(400).json({
        configured: false,
        error:
          'Cloudinary env vars (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are not configured yet.',
      });
      return;
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'saucy-culture/products';
    const toSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash('sha1').update(toSign).digest('hex');

    res.json({
      configured: true,
      cloudName,
      apiKey,
      timestamp,
      folder,
      signature,
    });
  });

  // Background Browser Web Push Blast
  app.post('/api/admin/push/blast', async (req: AdminRequest, res) => {
    try {
      const topic = (req.body?.topic as 'CART_ABANDON' | 'RESTOCK' | 'ALL') || 'ALL';
      const title = String(req.body?.title || 'SAUCY CULTURE DROP ALERT').slice(0, 90);
      const body = String(
        req.body?.body || 'Limited sizes are moving fast — tap to lock your fit!'
      ).slice(0, 220);
      const url = String(req.body?.url || '/#shop').slice(0, 200);

      const subs = await listPushSubscriptions({ topic });
      const result = await dispatchWebPushBatch(subs, { title, body, url, tag: `blast-${topic}` });
      if (result.expiredEndpoints.length > 0) {
        await deleteExpiredPushEndpoints(result.expiredEndpoints);
      }

      await recordPushBlastAudit(req.adminActor!, {
        topic,
        title,
        sent: result.sent,
        failed: result.failed,
      });

      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof StoreInputError ? err.message : 'Push blast failed.' });
    }
  });

  // Tamper-Evident Audit Log Endpoints
  app.get('/api/admin/audit-logs', async (_req: AdminRequest, res) => {
    try {
      const data = await getAuditLogsWithVerification();
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof StoreInputError ? err.message : 'Unable to read audit logs.' });
    }
  });

  app.delete('/api/admin/audit-logs', async (req: AdminRequest, res) => {
    try {
      const mode = req.query.mode === 'CLEAR_ALL' ? 'CLEAR_ALL' : 'KEEP_RECENT';
      const result = await pruneAuditLogsOwnerOnly(req.adminActor!, mode);
      res.json(result);
    } catch (err) {
      res.status(403).json({ error: err instanceof StoreInputError ? err.message : 'Forbidden.' });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Unknown API route.' });
  });

  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    if (err.status === 400 || err.status === 413) {
      res.status(err.status).json({ error: 'Invalid request. Please check your details.' });
      return;
    }
    console.error('API request failed', err.message);
    res.status(503).json({ error: 'The store is temporarily unavailable. Please try again.' });
  });

  return app;
}
