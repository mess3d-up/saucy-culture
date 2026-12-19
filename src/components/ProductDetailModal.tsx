import React, { useEffect, useRef, useState } from 'react';
import { FitGuide } from './CourtAndCircleSection';
import { BellRing, Check, Heart, Link2, Ruler, ShieldCheck, Truck, X, ZoomIn, ZoomOut } from 'lucide-react';
import { APPAREL_SIZES, type ApparelSize, type Product } from '../types/store';
import { formatINR, getSizeStock } from '../utils/commerce';

interface ProductDetailModalProps {
  product: Product | null;
  outfit?: Product;
  preferredSize?: ApparelSize;
  freeShippingThresholdINR: number;
  upiAvailable: boolean;
  isWishlisted: boolean;
  onClose: () => void;
  onAddToCart: (product: Product, size: ApparelSize) => boolean;
  onToggleWishlist: (product: Product, size: ApparelSize) => void;
  onWishlistOutOfStock: (product: Product, size: ApparelSize) => void;
  onOpenBag: () => void;
  bagCount: number;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  outfit,
  preferredSize,
  freeShippingThresholdINR,
  upiAvailable,
  isWishlisted,
  onClose,
  onAddToCart,
  onToggleWishlist,
  onWishlistOutOfStock,
  onOpenBag,
  bagCount,
}) => {
  const touch = useRef<[number, number] | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState<ApparelSize>('L');
  const [guideOpen, setGuideOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle');
  useEffect(() => {
    if (copyState !== 'copied') return;
    const timer = window.setTimeout(() => setCopyState('idle'), 2500);
    return () => window.clearTimeout(timer);
  }, [copyState]);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!product) return;
    setSelectedImageIdx(0);
    setGuideOpen(false);
    setZoomed(false);
    setCopyState('idle');
    setAdded(false);
    const firstAvailable = APPAREL_SIZES.find((sz) => getSizeStock(product, sz) > 0) ?? 'L';
    setSelectedSize(preferredSize ?? firstAvailable);
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, [product?.id, preferredSize]);

  useEffect(() => { setZoomed(false); }, [selectedImageIdx]);
  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(false), 1500);
    return () => window.clearTimeout(timer);
  }, [added]);
  if (!product) return null;

  const images = Array.from(new Set([product.image, ...(product.gallery || [])])).filter(Boolean);
  const advance = (by: number) => setSelectedImageIdx(idx => (idx + by + images.length) % images.length);
  const activeImg = images[selectedImageIdx] ?? product.image;
  const sizeStock = getSizeStock(product, selectedSize);
  const isOutOfStock = sizeStock <= 0;

  const handlePrimaryAction = () => {
    if (isOutOfStock) {
      onClose();
      onWishlistOutOfStock(product, selectedSize);
      return;
    }
    if (!onAddToCart(product, selectedSize)) return;
    setAdded(true);

  };

  return (
    <div
      className="sc-detail fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={e => {
        if (e.key === 'Escape') { if (zoomed) setZoomed(false); else onClose(); }
        if (e.key === 'ArrowRight') advance(1);
        if (e.key === 'ArrowLeft') advance(-1);
        if (e.key !== 'Tab') return;
        const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])');
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }}
      aria-label={product.name}
    >
      <div className="bg-white border border-neutral-200 sm:rounded-xl max-w-4xl w-full shadow-2xl my-auto text-[#111111]">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-1 px-3 sm:px-5 py-2.5 border-b border-neutral-200 bg-neutral-50 sm:rounded-t-xl">
          <span className="text-xs font-bold uppercase tracking-widest text-neutral-500">
            {product.category} · {product.collection}
          </span>
          <div className="flex items-center gap-1">
            <button type="button" className="p-1.5 rounded hover:bg-neutral-200 cursor-pointer" aria-label="Copy product link" title="Copy product link"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText('https://www.saucyculture.in/products/' + encodeURIComponent(product.slug));
                  setCopyState('copied');
                } catch { setCopyState('manual'); }
              }}>
              {copyState === 'copied' ? <Check size={19} className="text-green-700"/> : <Link2 size={19}/>}
            </button>
            <button
              type="button"
              onClick={() => onToggleWishlist(product, selectedSize)}
              aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
              className="p-1.5 rounded hover:bg-neutral-200 text-neutral-700 transition-colors cursor-pointer"
            >
              <Heart
                className={`w-5 h-5 ${
                  isWishlisted ? 'text-[#e0531f] fill-[#e0531f]' : 'text-neutral-700'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              ref={closeButton}
              aria-label="Close product details"
              className="p-1.5 rounded hover:bg-neutral-200 text-neutral-700 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {copyState !== 'idle' && <p role="status" className="py-2 px-4 bg-orange-50 text-xs break-all">
          {copyState === 'copied' ? 'Product link copied' : 'Copy this link — https://www.saucyculture.in/products/' + encodeURIComponent(product.slug)}
        </p>}
        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left Minimal Studio Gallery */}
          <div className="md:col-span-7 bg-[#f7f7f7] p-3 sm:p-6 flex flex-col gap-3 min-w-0">
            <div onTouchStart={e => {const p = e.touches[0]; touch.current = e.touches.length === 1 ? [p.clientX, p.clientY] : null;}}
              onTouchEnd={e => {
                if (!touch.current) return;
                const [x,y] = touch.current;
                touch.current = null;
                const p = e.changedTouches[0];
                const dx = p.clientX - x;
                if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(p.clientY - y)) advance(dx > 0 ? -1 : 1);
              }}
              className="sc-gallery relative aspect-[4/3.6] w-full rounded-lg overflow-hidden bg-white border border-neutral-200">
              <button type="button" className="sc-zoom" aria-pressed={zoomed}
                aria-label={zoomed ? 'Zoom out' : 'Zoom product photo'}
                onClick={event => {
                  if (!zoomed) {
                    const rect = event.currentTarget.getBoundingClientRect();
                    const x = event.detail ? (event.clientX - rect.left) / rect.width : .5;
                    const y = event.detail ? (event.clientY - rect.top) / rect.height : .5;
                    event.currentTarget.style.setProperty('--zoom-point', (100 * x) + '% ' + (100 * y) + '%');
                  }
                  setZoomed(z => !z);
                }}
                onPointerMove={e => {
                  if (!zoomed || e.pointerType !== 'mouse') return;
                  const r = e.currentTarget.getBoundingClientRect();
                  e.currentTarget.style.setProperty('--zoom-point', ((e.clientX-r.left)*100/r.width) + '% ' + ((e.clientY-r.top)*100/r.height) + '%');
                }}>
                <span className="sc-zoom-layer"><img key={activeImg} src={activeImg} alt={product.name} referrerPolicy="no-referrer" className="w-full h-full object-contain p-2"/></span>
                <span className="sc-zoom-indicator">{zoomed ? <ZoomOut size={17}/> : <ZoomIn size={17}/>}</span>
              </button>
              {images.length > 1 && <span className="sc-image-count">{selectedImageIdx + 1} / {images.length}</span>}
            </div>

            {images.length > 1 && (
              <div className="grid grid-cols-6 gap-2">
                {images.map((imgUrl, idx) => (
                  <button
                    key={imgUrl + idx}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    aria-pressed={idx === selectedImageIdx}
                    aria-label={`View image ${idx + 1}`}
                    className={`aspect-square rounded overflow-hidden border bg-white transition-colors cursor-pointer ${
                      idx === selectedImageIdx
                        ? 'border-[#111111]'
                        : 'border-neutral-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name} angle ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Purchase Column */}
          <div className="md:col-span-5 min-w-0 p-5 sm:p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              {product.badge && (
                <p className="text-xs font-bold uppercase tracking-wider text-[#e0531f]">
                  {product.badge}
                </p>
              )}

              <h2 className="font-display text-3xl uppercase text-[#111111] leading-none">
                {product.name}
              </h2>

              <div className="flex items-baseline gap-3 tabular-nums">
                <span className="text-2xl font-bold text-[#111111]">
                  {formatINR(product.priceINR)}
                </span>
                {product.compareAtINR && product.compareAtINR > product.priceINR && (
                  <span className="text-sm text-neutral-400 line-through">
                    {formatINR(product.compareAtINR)}
                  </span>
                )}
              </div>

              <p className="text-sm text-neutral-700 leading-relaxed">{product.description}</p>
              <p className="text-xs text-neutral-500 pt-2 border-t border-neutral-200">
                {product.spec}
              </p>

              {/* Clickable Size Selector (including sold-out sizes for Restock Wishlist) */}
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wider text-[#111111]">
                    Size ·{' '}
                    <span className="text-neutral-500 font-normal tabular-nums">
                      {sizeStock > 0 ? `${sizeStock} in stock` : 'Sold out — tap Notify Me'}
                    </span>
                  </span>
                  {product.category !== 'Shorts' && <button
                    type="button" aria-expanded={guideOpen} aria-controls="product-guide"
                    onClick={() => setGuideOpen(value => !value)}
                    className="inline-flex items-center gap-1 text-[#b44212] hover:underline font-semibold cursor-pointer py-2"
                  >
                    <Ruler className="w-3.5 h-3.5" />{guideOpen ? 'Hide guide' : 'Size guide'}
                  </button>}
                </div>
                {guideOpen && product.category !== 'Shorts' && <div id="product-guide">
                  <FitGuide size={selectedSize} onChoose={size => { setSelectedSize(size); setAdded(false); }} />
                </div>}

                <div className="grid grid-cols-5 gap-2">
                  {APPAREL_SIZES.map((sz) => {
                    const qty = getSizeStock(product, sz);
                    const active = selectedSize === sz;
                    const soldOut = qty <= 0;
                    return (
                      <button
                        key={sz}
                        type="button"
                        aria-pressed={selectedSize === sz} onClick={() => { setSelectedSize(sz); setAdded(false); }}
                        className={`py-2 text-xs font-bold rounded border transition-colors cursor-pointer ${
                          soldOut && active
                            ? 'bg-orange-50 border-[#e0531f] text-[#e0531f] line-through'
                            : soldOut
                            ? 'bg-neutral-100 border-neutral-200 text-neutral-400 line-through hover:border-neutral-400'
                            : active
                            ? 'bg-[#111111] border-[#111111] text-white'
                            : 'bg-white border-neutral-200 text-neutral-800 hover:border-[#111111]'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className={`w-full py-3.5 px-6 rounded font-bold text-xs sm:text-sm uppercase tracking-wider transition-colors cursor-pointer inline-flex items-center justify-center gap-2 ${
                  isOutOfStock
                    ? 'bg-white border-2 border-[#111111] text-[#111111] hover:bg-[#111111] hover:text-white'
                    : added
                    ? 'bg-emerald-700 text-white'
                    : 'bg-[#111111] hover:bg-[#e0531f] text-white'
                }`}
              >
                {isOutOfStock ? (
                  <>
                    <BellRing className="w-4 h-4 text-[#e0531f]" />
                    Add to Wishlist · Notify Back in Stock
                  </>
                ) : added ? (
                  `Added ${selectedSize} to Bag`
                ) : (
                  `Add to Bag · ${formatINR(product.priceINR)}`
                )}
              </button>

              {outfit && (
                <aside className="border-t border-neutral-200 pt-3 text-sm text-neutral-700">
                  <span className="block mb-1 text-[11px] font-bold uppercase tracking-widest">Wear it with</span>
                  <a className="inline-flex min-h-10 items-center gap-2 underline underline-offset-4 hover:text-[#b93b10]" href={'/products/' + encodeURIComponent(outfit.slug)}>
                    {outfit.name} · {formatINR(outfit.priceINR)} <span aria-hidden="true">→</span>
                  </a>
                </aside>
              )}
              {bagCount > 0 && <button type="button" className="sc-bag-link" onClick={onOpenBag}>View bag ({bagCount}) →</button>}
              <div className="flex flex-col gap-1.5 text-[11px] text-neutral-600">
                <span className="inline-flex items-center gap-2">
                  <Truck className="w-3.5 h-3.5 text-[#e0531f]" />
                  Free pan-India delivery from {formatINR(freeShippingThresholdINR)}
                </span>
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#e0531f]" />
                  {upiAvailable ? 'Cash on Delivery and Direct UPI accepted' : 'Cash on Delivery available'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
