import { analyticsAvailable, savedConsent, setMeasurement, trackPage, trackBag, trackLayout } from './lib/storeAnalytics';
import { ArrowLeft, ArrowRight, GalleryHorizontalEnd, Grid2X2 } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { CourtAndCircleSection } from './components/CourtAndCircleSection';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HeroSection, storyCollection } from './components/HeroSection';
import { LeadNotificationSystem } from './components/LeadNotificationSystem';
import { Navbar } from './components/Navbar';
import { PolicyModal, type PolicyTopic } from './components/PolicyModal';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { TrackOrderModal } from './components/TrackOrderModal';
import { WishlistRestockModal } from './components/WishlistRestockModal';
import { DEFAULT_STORE_SETTINGS, MASCOT_GORILLA_IMG } from './data/catalog';
import { fetchProducts, fetchStoreSettings } from './lib/api';
import { ensureServiceWorkerRegistered } from './lib/pushClient';
import {
  APPAREL_CATEGORIES,
  APPAREL_SIZES,
  type ApparelCategory,
  type ApparelSize,
  type CartItem,
  type Product,
  type StoreSettings,
  type WishlistItem,
} from './types/store';
import { formatINR, getSizeStock, isUpiAvailable, merchantPolicies, outfitMatch, productSearchCopy, searchWords, storefrontProduct } from './utils/commerce';

const AdminDashboard = lazy(() => import('./components/AdminDashboard').then((module) => ({
  default: module.AdminDashboard,
})));

const CART_STORAGE_KEY = 'saucy_culture_bag_v1';
const WISHLIST_STORAGE_KEY = 'saucy_culture_wishlist_v1';

function readSavedItems(key: string): (CartItem | WishlistItem)[] {
  try {
    const entries = JSON.parse(window.localStorage.getItem(key) || '[]');
    if (!Array.isArray(entries)) return [];
    return entries.filter((item) =>
      item && typeof item.productId === 'string' && item.productId &&
      typeof item.name === 'string' && typeof item.image === 'string' &&
      APPAREL_SIZES.includes(item.size) && Number.isFinite(item.priceINR) &&
      (key !== CART_STORAGE_KEY || (Number.isSafeInteger(item.qty) && item.qty > 0))
    );
  } catch {
    return [];
  }
}

function publicSupportAddress(value?: string) {
  const email = value?.trim() ?? '';
  return /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) && !/^admin(?:\+[^@]*)?@/i.test(email)
    ? email : 'support@saucyculture.in';
}

function StorefrontApp() {
  const [viewMode, setViewMode] = useState<'store' | 'admin'>(() =>
    ['/admin','/admin/'].includes(window.location.pathname) ? 'admin' : 'store'
  );

  const [products, setProducts] = useState<Product[]>([]);
  const [storeStatus, setStoreStatus] = useState<'loading' | 'ready' | 'offline'>('loading');
  const currentRequest = useRef<AbortController | null>(null);
  const [bagNotice, setBagNotice] = useState('');
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  const [searchQuery, setSearchQuery] = useState('');
  const [sizeFilter, setSizeFilter] = useState<ApparelSize | ''>('');
  const [sortOrder, setSortOrder] = useState('featured');
  const [activeCategory, setActiveCategory] = useState<'All' | ApparelCategory>('All');
  const [activeCollection, setActiveCollection] = useState<string>('All Drops');

  const [cartItems, setCartItems] = useState<CartItem[]>(() => readSavedItems(CART_STORAGE_KEY) as CartItem[]);
  const [wishlist, setWishlist] = useState<WishlistItem[]>(() => readSavedItems(WISHLIST_STORAGE_KEY) as WishlistItem[]);
  const [promoCode, setPromoCode] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [wishlistFocusItem, setWishlistFocusItem] = useState<{
    product: Product;
    size: ApparelSize;
  } | null>(null);
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [detailSize, setDetailSize] = useState<ApparelSize | undefined>();
  const [productPath, setProductPath] = useState(() => window.location.pathname);
  const selectedProduct = products.find(p => p.active && productPath === '/products/' + encodeURIComponent(p.slug)) ?? null;

  const openProduct = (item: Product, size: ApparelSize) => {
    const path = '/products/' + encodeURIComponent(item.slug);
    window.history.pushState({ fromShop: true, size }, '', path);
    setDetailSize(size);
    setProductPath(path);
  };
  const closeProduct = () => {
    if (window.history.state?.fromShop) window.history.back();
    else window.history.replaceState({}, '', '/');
    setProductPath('/');
    setDetailSize(undefined);
  };

  // Keep titles and canonical links in sync with in-page navigation and Back/Forward.
  useEffect(() => {
    if (productPath.startsWith('/products/') && !selectedProduct) return;
    const copy = selectedProduct ? productSearchCopy(selectedProduct) : null;
    const title = copy?.title ?? 'Saucy Culture India | Basketball Jerseys & Streetwear';
    const url = 'https://www.saucyculture.in' + (selectedProduct ? productPath : '/');
    document.title = viewMode === 'admin' ? 'Store admin | Saucy Culture' : title;
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
    const detail = selectedProduct ? (selectedProduct.description || selectedProduct.spec || selectedProduct.name).replace(/\s+/g, ' ').trim() : '';
    const description = copy?.summary ?? 'Shop Saucy Culture basketball jerseys, mesh shorts, heavyweight hoodies and oversized tees from New Delhi. Cash on delivery across India.';
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    const preview = {
      title, url, description, type: selectedProduct ? 'product' : 'website',
      image: new URL(selectedProduct?.image || '/src/assets/images/hero_night_court_1794886205130.jpg', 'https://www.saucyculture.in/').href,
      'image:alt': selectedProduct?.name || 'The Saucy Culture night court collection',
    };
    for (const [key, value] of Object.entries(preview)) {
      document.querySelector('meta[property="og:' + key + '"]')?.setAttribute('content', value);
    }
    const schema = document.getElementById('page-schema');
    if (schema) schema.textContent = JSON.stringify(selectedProduct ? [{
      '@context':'https://schema.org', '@type':'BreadcrumbList', itemListElement:[
        {'@type':'ListItem', position:1, name:'Saucy Culture', item:'https://www.saucyculture.in/'},
        {'@type':'ListItem', position:2, name:selectedProduct.name, item:url},
      ],
    }, {
      '@context':'https://schema.org', '@type':'Product', name:selectedProduct.name,
      url, description:detail, image:[preview.image], category:selectedProduct.category,
      brand:{'@type':'Brand',name:'Saucy Culture'},
      offers:{'@type':'Offer', url, price:selectedProduct.priceINR, priceCurrency:'INR',
        ...merchantPolicies(selectedProduct.priceINR, settings),
        seller:{'@type':'OnlineStore','@id':'https://www.saucyculture.in/#store',name:'Saucy Culture',url:'https://www.saucyculture.in/'},
        availability: 'https://schema.org/' + (APPAREL_SIZES.some(size => getSizeStock(selectedProduct, size) > 0) ? 'InStock' : 'OutOfStock')},
    }] : { '@context':'https://schema.org', '@type':'WebSite', name:'Saucy Culture', url, inLanguage:'en-IN',
      publisher:{'@type':'OnlineStore','@id':url+'#store',name:'Saucy Culture',areaServed:'IN',url,logo:'https://www.saucyculture.in/src/assets/images/mascot_sc_gorilla_1794886206502.jpg'} });
  }, [productPath, selectedProduct, viewMode, settings]);
  const [trackModalOpen, setTrackModalOpen] = useState(false);
  const [trackOrderPrefill, setTrackOrderPrefill] = useState('');
  const [trackTokenPrefill, setTrackTokenPrefill] = useState('');
  const [policyTopic, setPolicyTopic] = useState<PolicyTopic>(null);
  const [consent, setConsent] = useState(savedConsent);
  const [showChoice, setShowChoice] = useState(!consent);
  const chooseCookies = (choice: 'allow' | 'decline') => {
    setMeasurement(choice);
    setConsent(choice);
    setShowChoice(false);
  };
  useEffect(() => {
    if (viewMode !== 'store' || storeStatus !== 'ready' || settings.maintenanceMode) return;
    setMeasurement(consent);
    if (consent === 'allow') trackPage(selectedProduct);
  }, [consent, viewMode, storeStatus, settings.maintenanceMode, productPath, selectedProduct]);
  const bagWasOpen = useRef(false);
  useEffect(() => {
    if (cartOpen && !bagWasOpen.current && cartItems.length) trackBag('view_cart', cartItems);
    bagWasOpen.current = cartOpen;
  }, [cartOpen, cartItems]);
  const showAnalytics = analyticsAvailable && showChoice && storeStatus === 'ready' && !cartOpen && !wishlistOpen &&
    !selectedProduct && !policyTopic && !trackModalOpen && !leadModalOpen;


  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const trackId = params.get('track');
    const trackKey = params.get('key');
    if (trackId) {
      setTrackOrderPrefill(trackId.toUpperCase());
      if (trackKey) setTrackTokenPrefill(trackKey.toUpperCase());
      setTrackModalOpen(true);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setProductPath(window.location.pathname);
      setDetailSize(window.history.state?.size);
      setViewMode(['/admin','/admin/'].includes(window.location.pathname) ? 'admin' : 'store');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshStorefront = useCallback(async () => {
    currentRequest.current?.abort();
    const controller = new AbortController();
    currentRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const [prods, cfg] = await Promise.all([
        fetchProducts(controller.signal), fetchStoreSettings(controller.signal),
      ]);
      if (currentRequest.current !== controller) return;
      setProducts(prods.map(storefrontProduct).map(item => ({ ...item, collection: storyCollection(item) })));
      setSettings({
        ...cfg,
        supportEmail: publicSupportAddress(cfg.supportEmail),
        announcementText: /upi/i.test(cfg.announcementText)
          ? 'Cash on delivery · ' + (cfg.freeShippingThresholdINR > 0 ? 'Free shipping from ₹' + cfg.freeShippingThresholdINR.toLocaleString('en-IN') : 'Pan-India shipping')
          : cfg.announcementText,
      });
      setStoreStatus('ready');
    } catch {
      if (currentRequest.current === controller) setStoreStatus('offline');
    } finally {
      window.clearTimeout(timeout);
      if (currentRequest.current === controller) currentRequest.current = null;
    }
  }, []);

  useEffect(() => {
    void refreshStorefront();
    void ensureServiceWorkerRegistered();
    const refreshIfVisible = () => {
      if (!document.hidden && !currentRequest.current) void refreshStorefront();
    };
    const interval = window.setInterval(refreshIfVisible, 30000);
    window.addEventListener('focus', refreshIfVisible);
    window.addEventListener('online', refreshIfVisible);
    return () => {
      currentRequest.current?.abort();
      currentRequest.current = null;
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshIfVisible);
      window.removeEventListener('online', refreshIfVisible);
    };
  }, [refreshStorefront]);

  useEffect(() => {
    if (!bagNotice) return;
    const timer = window.setTimeout(() => setBagNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [bagNotice]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Storage unavailable
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    } catch {
      // Storage unavailable
    }
  }, [wishlist]);

  const navigateMode = (mode: 'store' | 'admin') => {
    setViewMode(mode);
    setProductPath('/');
    const targetPath = mode === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const scrollToSection = (sectionId: string) => {
    if (viewMode !== 'store') {
      navigateMode('store');
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'auto' });
      }, 100);
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'auto' });
  };

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);

  // Keep only the last four product IDs in memory. Prices and size choices come from current inventory.
  const [recentIds, setRecentIds] = useState<string[]>([]);
  useEffect(() => {
    const id = selectedProduct?.id;
    if (id) setRecentIds(ids => [id, ...ids.filter(prev => prev !== id)].slice(0,4));
  }, [selectedProduct?.id]);
  const recentItems = recentIds.map(id => activeProducts.find(p => p.id === id)).filter((p): p is Product => !!p);

  const collectionNames = useMemo(() => {
    const unique = Array.from(new Set(activeProducts.map((p) => p.collection)));
    return ['All Drops', ...unique];
  }, [activeProducts]);

  const browse = (category: ApparelCategory | 'All' = 'All') => {
    setSearchQuery('');
    setSizeFilter('');
    setSortOrder('featured');
    setActiveCollection('All Drops');
    setActiveCategory(category);
    scrollToSection('shop');
  };

  const filteredProducts = useMemo(() => {
    const terms = searchWords(searchQuery);
    return activeProducts.filter((p) => {
      if (activeCategory !== 'All' && p.category !== activeCategory) return false;
      if (activeCollection !== 'All Drops' && p.collection !== activeCollection) return false;
      if (sizeFilter && getSizeStock(p, sizeFilter) < 1) return false;
      if (terms.length) {
        const hay = searchWords([p.name, p.category, p.collection, p.spec, p.description, productSearchCopy(p).label].join(' ')).join(' ');
        if (!terms.every(term => hay.includes(term))) return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortOrder === 'low') return a.priceINR - b.priceINR;
      if (sortOrder === 'high') return b.priceINR - a.priceINR;
      return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
    });
  }, [activeProducts, activeCategory, activeCollection, searchQuery, sizeFilter, sortOrder]);

  const [swipeView, setSwipeView] = useState(true);
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; left: number; moved: boolean } | null>(null);
  const [progress, setProgress] = useState({ fraction: 0, visible: 1 });
  const useRail = swipeView && filteredProducts.length > 1;
  const layoutKey = filteredProducts.map(item => item.id).join('|') + sizeFilter;
  const readRail = useCallback(() => {
    const node = rail.current;
    if (!node || !node.clientWidth) return;
    const range = node.scrollWidth - node.clientWidth;
    const fraction = range > 1 ? Math.max(0, Math.min(1, node.scrollLeft / range)) : 0;
    setProgress({ fraction, visible: node.clientWidth / node.scrollWidth });
  }, []);
  useEffect(() => {
    const node = rail.current;
    if (!useRail || !node) return;
    node.scrollLeft = 0;
    readRail();
    const observer = new ResizeObserver(readRail);
    observer.observe(node);
    return () => { observer.disconnect(); drag.current = null; };
  }, [useRail, layoutKey, readRail, storeStatus]);
  const moveRail = (amount: number) => {
    const node = rail.current;
    if (!node || node.children.length < 2) return;
    const stride = (node.children[1] as HTMLElement).offsetLeft - (node.children[0] as HTMLElement).offsetLeft;
    node.scrollBy({ left: stride * amount, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  const stopDrag = () => {
    rail.current?.removeAttribute('data-dragging');
    drag.current = null;
  };

  const handleAddToCart = (product: Product, size: ApparelSize) => {
    const live = activeProducts.find((p) => p.id === product.id);
    const limit = live ? Math.min(10, getSizeStock(live, size)) : 0;
    const item = cartItems.find((i) => i.productId === product.id && i.size === size);
    if (storeStatus !== 'ready' || !live || !limit) {
      setBagNotice('This size is currently unavailable. Refresh inventory and try again.');
      return false;
    }
    if ((item?.qty ?? 0) >= limit || (!item && cartItems.length >= 30)) {
      setBagNotice(item ? `Your bag already has the maximum of ${limit} in size ${size}.` : 'Up to 30 different items fit in one order.');
      return false;
    }
    trackBag('add_to_cart', [{ productId: live.id, name: live.name, size, priceINR: live.priceINR, qty: 1 }]);
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.size === size);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: Math.min(limit, next[idx].qty + 1) };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          image: product.image,
          size,
          qty: 1,
          priceINR: product.priceINR,
        },
      ];
    });
    return true;
  };

  const handleUpdateCartQty = (productId: string, size: ApparelSize, delta: number) => {
    const live = activeProducts.find((p) => p.id === productId);
    const limit = live ? Math.min(10, getSizeStock(live, size)) : 0;
    const row = cartItems.find(item => item.productId === productId && item.size === size);
    if (row && (delta < 0 || row.qty < limit)) {
      trackBag(delta > 0 ? 'add_to_cart' : 'remove_from_cart', [{...row, qty: 1, priceINR: live?.priceINR ?? row.priceINR}]);
    }
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.size === size
            ? { ...item, qty: delta > 0 ? Math.min(limit, item.qty + delta) : item.qty + delta }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const handleRemoveCartItem = (productId: string, size: ApparelSize) => {
    const row = cartItems.find(item => item.productId === productId && item.size === size);
    if (row) trackBag('remove_from_cart', [row]);
    setCartItems((prev) =>
      prev.filter((item) => !(item.productId === productId && item.size === size))
    );
  };

  const upsertWishlistItem = (product: Product, size: ApparelSize) => {
    const isOos = getSizeStock(product, size) <= 0;
    setWishlist((prev) => {
      if (prev.some((w) => w.productId === product.id && w.size === size)) {
        return prev;
      }
      return [
        {
          productId: product.id,
          name: product.name,
          image: product.image,
          size,
          priceINR: product.priceINR,
          addedAt: Date.now(),
          wasOutOfStock: isOos,
        },
        ...prev,
      ];
    });
  };

  const handleToggleWishlist = (product: Product, size: ApparelSize) => {
    const exists = wishlist.some((w) => w.productId === product.id);
    if (exists) {
      setWishlist((prev) => prev.filter((w) => w.productId !== product.id));
    } else {
      upsertWishlistItem(product, size);
    }
  };

  const handleWishlistOutOfStock = (product: Product, size: ApparelSize) => {
    upsertWishlistItem(product, size);
    setWishlistFocusItem({ product, size });
    setWishlistOpen(true);
  };

  const handleRemoveWishlistItem = (productId: string, size: ApparelSize) => {
    setWishlist((prev) => prev.filter((w) => !(w.productId === productId && w.size === size)));
  };

  const totalBagCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.qty, 0),
    [cartItems]
  );

  if (viewMode === 'admin') {
    return (
      <Suspense fallback={<p role="status" className="p-6">Loading admin…</p>}>
      <AdminDashboard
        products={products}
        settings={settings}
        onCatalogOrSettingsChanged={() => void refreshStorefront()}
        onExitAdmin={() => {
          void refreshStorefront();
          navigateMode('store');
        }}
      />
      </Suspense>
    );
  }

  const supportAddress = publicSupportAddress(settings.supportEmail);
  const emailSupport = 'mailto:' + supportAddress;
  const orderHelp = emailSupport + '?subject=' + encodeURIComponent('Saucy Culture order help') +
    '&body=' + encodeURIComponent('Order ID (if available): \nMy question: ');

  if (settings.maintenanceMode) {
    return (
      <div className="min-h-screen bg-[#0c0d10] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full space-y-6">
          <img
            src={MASCOT_GORILLA_IMG}
            alt="Saucy Culture"
            referrerPolicy="no-referrer"
            className="w-20 h-20 mx-auto rounded-xl object-cover border-2 border-[#e0531f]"
          />
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#e0531f]">
              Saucy Culture India
            </p>
            <h1 className="font-display text-5xl uppercase tracking-wide">
              NEXT DROP LOADING
            </h1>
            <p className="text-sm text-neutral-300 leading-relaxed">
              We&apos;re locking in fresh inventory right now. Existing orders remain trackable
              below.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setTrackOrderPrefill('');
                setTrackTokenPrefill('');
                setTrackModalOpen(true);
              }}
              className="px-5 py-2.5 rounded bg-[#e0531f] hover:bg-[#c84617] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Track Existing Order
            </button>
            <a href={orderHelp} className="px-5 py-2.5 rounded border border-neutral-600 text-xs font-bold uppercase tracking-wider hover:border-white">
              Email order support
            </a>
          </div>
        </div>
        <TrackOrderModal
          open={trackModalOpen}
          initialOrderNumber={trackOrderPrefill}
          initialTrackingToken={trackTokenPrefill}
          onClose={() => setTrackModalOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="storefront min-h-screen overflow-x-clip bg-white text-[#111111] flex flex-col">
      <Navbar
        announcementText={storeStatus === 'offline' ? 'Inventory temporarily unavailable' :
          [settings.vipPromoCode && settings.vipDiscountPercent > 0 ? settings.vipDiscountPercent + '% off your first purchase' : '',
            settings.freeShippingThresholdINR > 0 ? 'Free shipping on orders above ' + formatINR(settings.freeShippingThresholdINR) : 'Free shipping across India'].filter(Boolean).join(' / ')}
        supportEmail={supportAddress}
        onOffer={storeStatus === 'ready' && settings.vipPromoCode && settings.vipDiscountPercent > 0 ? () => setPromoCode(settings.vipPromoCode) : undefined}
        offerCode={settings.vipPromoCode}
        applied={Boolean(promoCode && promoCode === settings.vipPromoCode)}
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          if (val.trim()) {
            setActiveCategory('All');
            setActiveCollection('All Drops');
            setSizeFilter('');
          }
          if (val.trim()) {
            document.getElementById('shop')?.scrollIntoView({ behavior: 'auto', block: 'start' });
          }
        }}
        cartCount={totalBagCount}
        wishlistCount={wishlist.length}
        onOpenCart={() => setCartOpen(true)}
        onOpenWishlist={() => {
          setWishlistFocusItem(null);
          setWishlistOpen(true);
        }}
        onOpenTrackOrder={() => {
          setTrackOrderPrefill('');
          setTrackTokenPrefill('');
          setTrackModalOpen(true);
        }}
        onNavigateSection={id => id === 'shop' ? browse() : scrollToSection(id)}
      />

      <main className="flex-1">
        <HeroSection content={settings.homepage} items={activeProducts} onShop={name => {
          browse();
          setActiveCollection(name);
        }} />

        {showAnalytics && (
          <aside id="analytics-choice" tabIndex={-1} aria-label="Analytics preferences" className="bg-[#f6f5f1] text-neutral-900 border-b border-neutral-200">
            <div className="max-w-[1450px] mx-auto px-4 sm:px-6 lg:px-12 py-4 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
              <div>
                <h2 className="font-bold text-sm mb-1">Analytics cookies</h2>
                <p className="text-xs leading-relaxed text-neutral-700">Allow Google Analytics to measure visits, product views, bag activity and orders? You can change your choice in Cookie settings.</p>
              </div>
              <div className="flex gap-2 shrink-0 text-xs font-bold">
                <button type="button" className="flex-1 md:flex-none min-h-10 px-3 border border-neutral-400 cursor-pointer rounded" onClick={() => chooseCookies('decline')}>Decline</button>
                <button type="button" className="flex-1 md:flex-none min-h-10 px-3 bg-neutral-900 text-white cursor-pointer rounded" onClick={() => chooseCookies('allow')}>Allow analytics</button>
              </div>
            </div>
          </aside>
        )}
        <section id="shop" className="py-10 md:py-16 bg-white" aria-labelledby="shop-title">
          <div id="drop-products" className="max-w-[1450px] mx-auto px-3.5 sm:px-6 lg:px-12 space-y-5 md:space-y-7">
            <div className="flex items-end justify-between gap-3">
              <h2 id="shop-title" className="font-display text-4xl md:text-6xl uppercase tracking-tight">
                {searchQuery.trim() ? 'Search results' : activeCategory !== 'All' ? activeCategory : activeCollection !== 'All Drops' ? activeCollection : 'Shop the drop'}<span className="text-[#DA3F40]">.</span>
              </h2>
              <div className="sc-layout-tools">
                <span role="status" className="text-xs font-bold text-neutral-600 whitespace-nowrap">
                  {storeStatus === 'ready' && filteredProducts.length + (filteredProducts.length === 1 ? ' style' : ' styles')}
                </span>
                {filteredProducts.length > 1 && <div className="sc-layout" role="group" aria-label="Product layout">
                  <button type="button" aria-pressed={!swipeView} onClick={() => { if (swipeView) trackLayout(false); setSwipeView(false); }}><Grid2X2 size={15} aria-hidden />Grid</button>
                  <button type="button" aria-pressed={swipeView} onClick={() => { if (!swipeView) trackLayout(true); setSwipeView(true); }}><GalleryHorizontalEnd size={16} aria-hidden />Swipe</button>
                </div>}
              </div>
            </div>
            {!searchQuery.trim() && activeCollection === 'All Drops' && filteredProducts.length > 0 && (
              <p className="max-w-2xl text-sm leading-relaxed text-neutral-700">
                {activeCategory === 'All' ? 'Basketball streetwear from New Delhi. Pair a mesh jersey with court shorts or layer a heavyweight hoodie over a boxy T-shirt.'
                  : activeCategory === 'Jerseys' ? 'Compare the mesh, neckline and fit. For a court look, match the trim on your jersey to your shorts.'
                  : activeCategory === 'Shorts' ? 'Start with the hem and pocket details. A plain tee keeps the focus on the side graphics.'
                  : activeCategory === 'Hoodies' ? 'Check the fabric weight and shoulder cut before you layer up. GSM tells you how much a square metre of fabric weighs.'
                  : activeCategory === 'Tees' ? 'For a boxy fit, compare the chest measurement and length of a favourite T-shirt with the size guide.' : null}
              </p>
            )}
            <div className="shop-toolbar">
              <div className="shop-categories" role="group" aria-label="Filter by apparel category">
                {(['All', ...APPAREL_CATEGORIES] as const).map(cat => (
                  <button key={cat} type="button" aria-pressed={activeCategory === cat} onClick={() => setActiveCategory(cat)}>{cat}</button>
                ))}
              </div>
              <div className="shop-filters">
                <select aria-label="Filter by collection" id="collection-select" value={activeCollection} onChange={e => setActiveCollection(e.target.value)}>
                  {collectionNames.map(col => <option key={col} value={col}>{col}</option>)}
                </select>
                <select aria-label="Available size" value={sizeFilter} onChange={e => setSizeFilter(e.target.value as ApparelSize | '')}>
                  <option value="">All sizes</option>
                  {APPAREL_SIZES.map(size => <option key={size} value={size}>Size {size}</option>)}
                </select>
                <select aria-label="Sort styles" value={sortOrder} onChange={e => setSortOrder(e.target.value)}>
                  <option value="featured">Featured</option>
                  <option value="low">Price ↑</option>
                  <option value="high">Price ↓</option>
                </select>
              </div>
            </div>
            {(searchQuery.trim() || sizeFilter || activeCategory !== 'All' || activeCollection !== 'All Drops' || sortOrder !== 'featured') && (
              <div className="flex flex-wrap items-center gap-4 text-xs">
                {searchQuery.trim() && <span className="break-all">Results for “{searchQuery.trim()}”</span>}
                {sizeFilter && <span>In stock in {sizeFilter}</span>}
                <button type="button" className="font-bold underline underline-offset-4 cursor-pointer" onClick={() => browse()}>Clear filters</button>
              </div>
            )}

            {storeStatus === 'loading' ? (
              <p role="status" className="py-12 text-center">Loading the collection…</p>
            ) : storeStatus === 'offline' ? (
              <div role="alert" className="py-10 text-center space-y-4">
                <p>We couldn’t check the latest prices and sizes. Your bag is saved.</p>
                <button type="button" onClick={() => void refreshStorefront()} className="px-5 py-3 bg-black text-white rounded">Retry</button>
                <p className="text-sm"><a className="underline underline-offset-4" href={orderHelp}>Need help with an existing order?</a></p>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-12 text-center space-y-3">
                <p className="font-display text-2xl uppercase text-[#111111]">
                  No matching styles
                </p>
                <p className="text-sm text-neutral-600">
                  Try another size, collection or search term.
                </p>
                <button
                  type="button"
                  onClick={() => browse()}
                  className="px-5 py-2 rounded bg-[#111111] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <>
              {useRail && <div className="sc-rail-tools">
                <span>Swipe the drop</span>
                <div aria-hidden="true"><i style={{width: progress.visible * 100 + '%', left: progress.fraction * (1 - progress.visible) * 100 + '%'}} /></div>
                <button type="button" aria-label="Previous styles" disabled={progress.fraction < .002} onClick={() => moveRail(-1)}><ArrowLeft size={18}/></button>
                <button type="button" aria-label="Next styles" disabled={progress.visible >= 1 || progress.fraction > .998} onClick={() => moveRail(1)}><ArrowRight size={18}/></button>
              </div>}
              <div className={useRail ? 'shop-grid sc-rail' : 'shop-grid'} ref={rail}
                tabIndex={useRail ? 0 : undefined} role={useRail ? 'region' : undefined}
                aria-label={useRail ? 'Swipe through products' : undefined}
                onScroll={useRail ? readRail : undefined}
                onKeyDown={e => {
                  if (!useRail || e.target !== e.currentTarget) return;
                  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                    e.preventDefault(); moveRail(e.key === 'ArrowRight' ? 1 : -1);
                  }
                }}
                onDragStart={e => { if (useRail) e.preventDefault(); }}
                onPointerDown={e => {
                  if (!useRail || e.pointerType !== 'mouse' || e.button !== 0 || (e.target as Element).closest('button')) return;
                  drag.current = { id: e.pointerId, x: e.clientX, left: e.currentTarget.scrollLeft, moved: false };
                }}
                onPointerMove={e => {
                  const p = drag.current;
                  if (!p || p.id !== e.pointerId || !e.buttons) return;
                  const distance = e.clientX - p.x;
                  if (!p.moved && Math.abs(distance) < 7) return;
                  p.moved = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.currentTarget.dataset.dragging = 'true';
                  e.currentTarget.scrollLeft = p.left - distance;
                }}
                onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}
                onPointerLeave={() => { if (!drag.current?.moved) stopDrag(); }}>
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id + sizeFilter}
                    preferredSize={sizeFilter}
                    product={product}
                    isWishlisted={wishlist.some((w) => w.productId === product.id)}
                    onSelectProduct={openProduct}
                    onAddToCart={handleAddToCart}
                    onToggleWishlist={handleToggleWishlist}
                    onWishlistOutOfStock={handleWishlistOutOfStock}
                  />
                ))}
              </div>
              </>
            )}
          </div>
        </section>

        <CourtAndCircleSection
          content={settings.homepage}
          catalog={activeProducts}
          onShopProduct={openProduct}
          vipPromoCode={settings.vipPromoCode}
          vipDiscountPercent={settings.vipDiscountPercent}
          onApplyVipCode={(code) => setPromoCode(code)}
        />
        {recentItems.length > 0 && (
          <section className="sc-recent" aria-labelledby="recent-title">
            <div className="flex items-center justify-between gap-3 mb-5">
              <h2 id="recent-title" className="font-display uppercase text-3xl md:text-4xl">Recently viewed</h2>
              <button type="button" className="text-xs font-bold underline underline-offset-4 cursor-pointer p-2" onClick={() => setRecentIds([])}>Clear history</button>
            </div>
            <div className="sc-recent-list">
              {recentItems.map(item => {
                const available = APPAREL_SIZES.find(size => getSizeStock(item,size) > 0);
                return <a key={item.id} href={'/products/' + encodeURIComponent(item.slug)} onClick={e => {
                  if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.button !== 0) return;
                  e.preventDefault(); openProduct(item,available || 'L');
                }}>
                  <img src={item.image} alt="" loading="lazy" />
                  <span><strong>{item.name}</strong><small>{available ? formatINR(item.priceINR) : 'Sold out'}</small></span>
                </a>;
              })}
            </div>
          </section>
        )}
      </main>

      {/* Clean Grounded Storefront Footer */}
      <footer className="bg-[#111111] text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src={MASCOT_GORILLA_IMG}
                alt="Saucy Culture"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded object-cover border border-neutral-700"
              />
              <span className="font-graffiti text-xl text-white">SAUCY CULTURE</span>
            </div>
            <p className="text-xs text-neutral-400 leading-relaxed max-w-sm">
              India-born basketball × streetwear label. Crafted in New Delhi with heavyweight cotton
              fleece, pro-mesh knits, and fearless court graphics.
            </p>
            <p className="text-xs font-bold uppercase tracking-wider text-white">Customer care</p>
            <p className="text-sm text-neutral-300 break-words">
              <a className="underline underline-offset-4 hover:text-white" href={emailSupport}>{supportAddress}</a>
              <span> · <a className="underline underline-offset-4" href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer">Instagram</a></span>
            </p>
          </div>

          <div className="md:col-span-4 grid grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <p className="font-bold uppercase tracking-wider text-white">Explore</p>
              <button
                type="button"
                onClick={() => browse()}
                className="block text-neutral-400 hover:text-[#FDB600] cursor-pointer"
              >
                Shop all styles
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('the-court')}
                className="block text-neutral-400 hover:text-[#FDB600] cursor-pointer"
              >
                Shop the Look
              </button>
              <button
                type="button"
                onClick={() => {
                  setTrackOrderPrefill('');
                  setTrackModalOpen(true);
                }}
                className="block text-neutral-400 hover:text-[#FDB600] cursor-pointer"
              >
                Track Order
              </button>
              <a href={orderHelp} className="block text-neutral-300 hover:text-[#e0531f]">Email order support</a>
            </div>

            <div className="space-y-2">
              <p className="font-bold uppercase tracking-wider text-white">Policies</p>
              <button
                type="button"
                onClick={() => setPolicyTopic('shipping')}
                className="block text-neutral-400 hover:text-[#FDB600] cursor-pointer"
              >
                Pan-India Shipping
              </button>
              <button
                type="button"
                onClick={() => setPolicyTopic('returns')}
                className="block text-neutral-400 hover:text-[#FDB600] cursor-pointer"
              >
                7-Day Exchange
              </button>
              <button
                type="button"
                onClick={() => setPolicyTopic('privacy')}
                className="block text-neutral-400 hover:text-[#FDB600] cursor-pointer"
              >
                Privacy &amp; Terms
              </button>
              {analyticsAvailable && <button type="button" className="block text-neutral-400 hover:text-[#FDB600] cursor-pointer" onClick={() => {
                setShowChoice(true);
                window.requestAnimationFrame(() => {
                  const panel = document.getElementById('analytics-choice');
                  panel?.focus({ preventScroll: true });
                  panel?.scrollIntoView({ block: 'center' });
                });
              }}>Cookie settings</button>}
            </div>
          </div>

          <div className="md:col-span-3 md:text-right space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-white">
              Saucy Culture
            </p>
            <p className="text-[11px] text-neutral-500">
              © {new Date().getFullYear()} Saucy Culture India. All rights reserved.
            </p>
          </div>
        </div>
      </footer>


      {bagNotice && <p role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[80] rounded-lg bg-[#111] text-white text-sm py-3 px-5 shadow-lg w-max max-w-[90vw]">{bagNotice}</p>}
      <ProductDetailModal
        product={selectedProduct}
        outfit={selectedProduct ? outfitMatch(selectedProduct, activeProducts) : undefined}
        preferredSize={detailSize}
        upiAvailable={storeStatus === 'ready' && isUpiAvailable(settings.upiId)}
        freeShippingThresholdINR={settings.freeShippingThresholdINR}
        isWishlisted={Boolean(
          selectedProduct && wishlist.some((w) => w.productId === selectedProduct.id)
        )}
        onClose={closeProduct}
        onAddToCart={handleAddToCart}
        onToggleWishlist={handleToggleWishlist}
        onWishlistOutOfStock={handleWishlistOutOfStock}
        onOpenBag={() => { closeProduct(); setCartOpen(true); }}
        bagCount={totalBagCount}
      />

      <WishlistRestockModal
        open={wishlistOpen}
        wishlist={wishlist}
        catalog={activeProducts}
        focusItem={wishlistFocusItem}
        vipPromoCode={settings.vipPromoCode}
        vipDiscountPercent={settings.vipDiscountPercent}
        onClose={() => setWishlistOpen(false)}
        onRemoveWishlistItem={handleRemoveWishlistItem}
        onMoveToCart={handleAddToCart}
        onApplyVipCode={(code) => setPromoCode(code)}
        onOpenCart={() => setCartOpen(true)}
      />

      <LeadNotificationSystem
        paused={cartOpen || wishlistOpen || Boolean(selectedProduct || policyTopic) || trackModalOpen || storeStatus !== 'ready'}
        cartItems={cartItems}
        catalog={activeProducts}
        wishlist={wishlist}
        settings={settings}
        externalOpen={leadModalOpen}
        onCloseExternal={() => setLeadModalOpen(false)}
        onApplyVipCode={(code) => setPromoCode(code)}
        onOpenCart={() => setCartOpen(true)}
        onAddToCart={handleAddToCart}
      />

      <CartCheckoutDrawer
        inventoryReady={storeStatus === 'ready'}
        onRefresh={() => void refreshStorefront()}
        open={cartOpen}
        items={cartItems}
        catalog={activeProducts}
        settings={settings}
        promoCode={promoCode}
        onPromoCodeChange={setPromoCode}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={() => setCartItems([])}
        onClose={() => setCartOpen(false)}
        onTrackOrder={(orderNum, token) => {
          setTrackOrderPrefill(orderNum);
          setTrackTokenPrefill(token ?? '');
          setTrackModalOpen(true);
        }}
        onOrderPlaced={() => void refreshStorefront()}
        onOpenLeadAlerts={() => setLeadModalOpen(true)}
      />

      <TrackOrderModal
        open={trackModalOpen}
        initialOrderNumber={trackOrderPrefill}
        initialTrackingToken={trackTokenPrefill}
        onClose={() => setTrackModalOpen(false)}
      />

      <PolicyModal topic={policyTopic} settings={settings} onClose={() => setPolicyTopic(null)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StorefrontApp />
    </ErrorBoundary>
  );
}
