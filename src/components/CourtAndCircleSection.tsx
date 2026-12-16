import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Sparkles } from 'lucide-react';
import { LOOKBOOK_SHOTS } from '../data/catalog';
import { joinOurCircle } from '../lib/api';
import { formatINR, getSizeStock } from '../utils/commerce';
import { APPAREL_SIZES, type ApparelSize, type HomeContent, type Product } from '../types/store';

interface CourtAndCircleSectionProps {
  content?: HomeContent;
  catalog: Product[];
  onShopProduct: (item: Product, size: ApparelSize) => void;
  vipPromoCode: string;
  vipDiscountPercent: number;
  onApplyVipCode?: (code: string) => void;
}

const SIZE_CHART_ROWS = [
  { size: 'S', chest: '42.0"', length: '27.5"', shoulder: '20.5"', fitNote: '5\'5" – 5\'8"' },
  { size: 'M', chest: '44.5"', length: '28.5"', shoulder: '21.5"', fitNote: '5\'8" – 5\'10"' },
  { size: 'L', chest: '47.0"', length: '29.5"', shoulder: '22.5"', fitNote: '5\'10" – 6\'1"' },
  { size: 'XL', chest: '49.5"', length: '30.5"', shoulder: '23.5"', fitNote: '6\'1" – 6\'3"' },
  { size: 'XXL', chest: '52.0"', length: '31.5"', shoulder: '24.5"', fitNote: '6\'3"+ / Extra Boxy' },
];

const productsByShot: Record<string, string[]> = {
  'court-action': ['sc-pro-mesh-basketball-tee', 'sc-bone-stripe-mesh-shorts'],
  'qutub-duo': ['sc-circular-crest-tee-black'],
  'metro-transit': ['sc-circular-crest-tee-black'],
  'archway-fit': ['sc-circular-crest-tee-black'],
  'bone-shorts-hoop': ['sc-bone-stripe-mesh-shorts'],
  'sauce-label': ['sc-pro-mesh-basketball-tee'],
  'after-hours': ['sauce-flame-hoodie-obsidian'],
  'off-duty': ['sauce-flame-hoodie-cream'],
};

export const lookDefaults = [
  LOOKBOOK_SHOTS[0], LOOKBOOK_SHOTS[1],
  { id: 'after-hours', src: '/assets/aistudio/70995_ef6c6085.jpg', caption: 'Flame hoodie in obsidian', location: 'After hours' },
  LOOKBOOK_SHOTS[4], LOOKBOOK_SHOTS[2],
  { id: 'off-duty', src: '/assets/aistudio/70998_ee7af414.jpg', caption: 'Flame hoodie in cream', location: 'Off duty' },
  LOOKBOOK_SHOTS[3], LOOKBOOK_SHOTS[5],
].map(shot => ({ ...shot, slugs: productsByShot[shot.id] }));

function ShopTheLook({ catalog, onShopProduct, content }: Pick<CourtAndCircleSectionProps, 'catalog' | 'onShopProduct' | 'content'>) {
  const shots = content?.looks.length === 8 ? content.looks : lookDefaults;
  const [frame, setFrame] = useState(0);
  const strip = React.useRef<HTMLDivElement>(null);
  const touch = React.useRef<[number, number] | null>(null);
  const shot = shots[frame];
  const pieces = shot.slugs.map(slug => catalog.find(p => p.active && p.slug === slug))
    .filter((p): p is Product => !!p);
  const show = (index: number) => {
    const next = (index + shots.length) % shots.length;
    setFrame(next);
    const rail = strip.current;
    const thumb = rail?.children[next] as HTMLElement | undefined;
    if (rail && thumb) rail.scrollTo({ left: thumb.offsetLeft - (rail.clientWidth - thumb.offsetWidth) / 2 });
  };
  return (
    <section id="the-court" aria-label="Shop the look" className="sc-edit" aria-roledescription="carousel"
      onKeyDown={e => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const next = (frame + (e.key === 'ArrowRight' ? 1 : -1) + shots.length) % shots.length;
          if (strip.current?.contains(e.target as Node)) (strip.current.children[next] as HTMLElement)?.focus({preventScroll:true});
          show(next);
        }
      }}>
      <div className="sc-edit-inner">
        <div className="sc-frame"
          onTouchStart={e => { const p = e.touches[0]; touch.current = e.touches.length === 1 ? [p.clientX,p.clientY] : null; }}
          onTouchCancel={() => {touch.current = null;}}
          onTouchEnd={e => {
            if (!touch.current) return;
            const [x,y] = touch.current;
            touch.current = null;
            const p = e.changedTouches[0];
            const d = p.clientX - x;
            if (Math.abs(d) > 52 && Math.abs(d) > 1.5 * Math.abs(p.clientY - y)) show(frame + (d > 0 ? -1 : 1));
          }}>
          <img key={shot.id} src={shot.src} alt={shot.caption} loading="lazy" />
          <span className="sc-location">{shot.location}</span>
          <div className="sc-frame-controls">
            <button type="button" aria-label="Previous look" onClick={() => show(frame-1)}><ArrowLeft size={19}/></button>
            <span aria-live="polite" aria-atomic="true">0{frame+1} / 0{shots.length}</span>
            <button type="button" aria-label="Next look" onClick={() => show(frame+1)}><ArrowRight size={19}/></button>
          </div>
        </div>
        <div className="sc-edit-info">
          <p className="sc-kicker">The Court &nbsp; / &nbsp; Delhi lookbook</p>
          <h2 className="font-display">Shop the look<span>.</span></h2>
          <div className="sc-pieces" aria-live="polite" aria-atomic="true">
            <p key={shot.id} className="sc-caption">{shot.caption}</p>
            {pieces.map(p => {
              const size = APPAREL_SIZES.find(sz => getSizeStock(p,sz) > 0);
              return <a key={p.id} href={'/products/' + encodeURIComponent(p.slug)} onClick={e => {
                if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault(); onShopProduct(p,size || 'L');
              }}>
                <img src={p.image} alt="" loading="lazy"/>
                <span><strong>{p.name}</strong><small>{formatINR(p.priceINR)} &nbsp; · &nbsp; {size ? 'Choose size' : 'Sold out'}</small></span>
                <ArrowUpRight aria-hidden size={20}/>
              </a>;
            })}
            {!pieces.length && <a href="#shop">Browse the current drop <ArrowUpRight size={18}/></a>}
          </div>
          <div ref={strip} className="sc-frames" role="group" aria-label="Choose a look">
            {shots.map((item,i) => <button key={item.id} type="button" aria-label={'Look ' + (i+1) + ' — ' + item.caption}
              aria-pressed={i === frame} onClick={() => show(i)}><img alt="" src={item.src} loading="lazy"/></button>)}
          </div>
        </div>
      </div>
    </section>
  );
}

export function FitGuide({ size, onChoose }: { size?: ApparelSize; onChoose?: (size: ApparelSize) => void }) {
  const [metric,setMetric] = useState(false);
  const convert = (v: string) => (parseFloat(v) * (metric ? 2.54 : 1)).toFixed(1);
  return <div className="sc-guide">
    <div className="sc-guide-head">
      <strong>Oversized tops</strong>
      <div role="group" aria-label="Measurement units">
        <button type="button" aria-pressed={!metric} onClick={() => setMetric(false)}>Inches</button>
        <button type="button" aria-pressed={metric} onClick={() => setMetric(true)}>CM</button>
      </div>
    </div>
    <p>Compare these garment measurements with a top you own.{onChoose && ' Tap a row to select a size.'}</p>
    <div className="sc-fit-row sc-fit-head"><span>Size</span><span>Chest</span><span>Length</span><span>Shoulder</span>{!onChoose && <span>Height guide</span>}</div>
    {SIZE_CHART_ROWS.map(row => {
      const cells = <><strong>{row.size}</strong><span>{convert(row.chest)}</span><span>{convert(row.length)}</span><span>{convert(row.shoulder)}</span></>;
      return onChoose ? <button type="button" key={row.size} className="sc-fit-row" aria-pressed={row.size === size}
        onClick={() => onChoose(row.size as ApparelSize)}>{cells}</button>
        : <div className="sc-fit-row" key={row.size}>{cells}<span>{row.fitNote}</span></div>;
    })}
  </div>;
}

export const CourtAndCircleSection: React.FC<CourtAndCircleSectionProps> = ({
  catalog,
  content,
  onShopProduct,
  vipPromoCode,
  vipDiscountPercent,
  onApplyVipCode,
}) => {
  const [nickname, setNickname] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [preferredSize, setPreferredSize] = useState<ApparelSize>('L');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [vipResult, setVipResult] = useState<{ code: string; alreadyJoined: boolean } | null>(null);

  const handleJoinCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = nickname.trim();
    const cleanPhone = whatsappPhone.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Enter your court nickname (at least 2 characters).');
      return;
    }
    if (!/^[6-9][0-9]{9}$/.test(cleanPhone)) {
      setErrorMsg('Enter a valid 10-digit Indian WhatsApp number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await joinOurCircle({
        nickname: cleanName,
        whatsappPhone: cleanPhone,
        preferredSize,
        vipCode: vipPromoCode,
      });
      setVipResult({ code: res.vipCode, alreadyJoined: res.alreadyJoined });
      onApplyVipCode?.(res.vipCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <ShopTheLook content={content} catalog={catalog} onShopProduct={onShopProduct} />
      <section id="size-chart" className="mx-auto max-w-4xl px-4 py-12 sm:py-16" aria-labelledby="chart-title">
        <h2 id="chart-title" className="font-display text-3xl sm:text-5xl uppercase mb-5">Court fit guide</h2>
        <FitGuide />
      </section>

      {/* OUR CIRCLE: VIP Community & Instant Promo Unlock */}
      <section
        id="our-circle"
        className="py-16 sm:py-20 border-t border-neutral-200 bg-[#f7f7f7]"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <div className="bg-white border border-neutral-200 rounded-xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-sm">
            <div className="lg:col-span-6 space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#e0531f]">
                Our Circle · VIP Roster
              </p>
              <h2 className="font-display text-4xl sm:text-5xl uppercase text-[#111111] leading-[0.96]">
                GET FIRST ACCESS TO LIMITED DROPS
              </h2>
              <p className="text-sm text-neutral-600 leading-relaxed">
                Join the Saucy Culture WhatsApp roster for early drop links, secret pickup-game
                invitations, and an instant{' '}
                <strong className="text-[#111111]">{vipDiscountPercent}% OFF</strong> code for
                today&apos;s bag.
              </p>
            </div>

            <div className="lg:col-span-6">
              {vipResult ? (
                <div className="bg-neutral-50 border border-[#e0531f] rounded-lg p-6 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-700 text-sm font-bold uppercase tracking-wider">
                    <Check className="w-4 h-4" />
                    {vipResult.alreadyJoined
                      ? 'Already on the VIP Roster'
                      : 'Welcome to Our Circle'}
                  </div>
                  <p className="text-xs text-neutral-600">
                    Use this code at checkout for {vipDiscountPercent}% off your drop:
                  </p>
                  <div className="flex items-center justify-between bg-white border border-neutral-200 rounded px-4 py-3">
                    <span className="font-display text-2xl tracking-wider text-[#111111]">
                      {vipResult.code}
                    </span>
                    <span className="text-xs font-bold text-[#e0531f] inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Auto-Applied
                    </span>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleJoinCircle} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="circle-nickname"
                      className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1"
                    >
                      Court Nickname
                    </label>
                    <input
                      id="circle-nickname"
                      type="text"
                      required
                      maxLength={50}
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="e.g. Kabir / Bucket99"
                      className="w-full px-3.5 py-2.5 rounded bg-neutral-50 border border-neutral-300 focus:border-[#111111] focus:bg-white focus:outline-none text-sm text-[#111111]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="circle-whatsapp"
                        className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1"
                      >
                        WhatsApp Number
                      </label>
                      <input
                        id="circle-whatsapp"
                        type="tel"
                        required
                        maxLength={10}
                        value={whatsappPhone}
                        onChange={(e) =>
                          setWhatsappPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))
                        }
                        placeholder="9876543210"
                        className="w-full px-3.5 py-2.5 rounded bg-neutral-50 border border-neutral-300 focus:border-[#111111] focus:bg-white focus:outline-none text-sm text-[#111111] tabular-nums"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="circle-size"
                        className="block text-xs font-bold uppercase tracking-wider text-neutral-700 mb-1"
                      >
                        Fit Size
                      </label>
                      <select
                        id="circle-size"
                        value={preferredSize}
                        onChange={(e) => setPreferredSize(e.target.value as ApparelSize)}
                        className="w-full px-3 py-2.5 rounded bg-neutral-50 border border-neutral-300 focus:border-[#111111] focus:bg-white focus:outline-none text-sm text-[#111111]"
                      >
                        {APPAREL_SIZES.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {errorMsg && <p className="text-xs text-red-600 font-medium">{errorMsg}</p>}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 px-5 rounded bg-[#111111] hover:bg-[#e0531f] disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    {submitting ? 'Registering...' : `Join Our Circle & Unlock ${vipPromoCode}`}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
