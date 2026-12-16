import { useState, type Dispatch, type SetStateAction } from 'react';
import type { HomeContent, Product, StoreSettings } from '../types/store';
import { UPLOADED_IMAGE_LIBRARY } from '../data/catalog';
import { campaignDefaults } from './HeroSection';
import { lookDefaults } from './CourtAndCircleSection';

interface Props {
  value: StoreSettings;
  change: Dispatch<SetStateAction<StoreSettings>>;
  products: Product[];
  upload: (file: File) => Promise<string>;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}
const field = 'block w-full bg-[#090b0a] border border-[#35453c] rounded-md p-2.5 mt-1 text-sm text-[#f4efe6] focus:border-[#fb844f]';
const action = 'rounded-md border border-[#43574b] px-3 py-2 text-xs font-semibold hover:border-[#fb844f] disabled:opacity-40';
const on = ' bg-[#f4efe6] text-[#101612]';
const labels = ['Main drop', 'Hoodies', 'Tees'];
const defaults: HomeContent = { banners: campaignDefaults, looks: lookDefaults };

export function StoreStudio({ value, change, products, upload, busy, setBusy }: Props) {
  const [mode, setMode] = useState<'banners' | 'looks'>('banners');
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');
  const home = value.homepage ?? defaults;
  const banner = mode === 'banners';
  const slide = home.banners[index];
  const look = home.looks[index];
  const image = banner ? slide.photo : look.src;
  const title = banner ? (index ? slide.title : value.heroTitle) : look.location;
  const caption = banner ? (index ? slide.caption : value.heroSubtitle) : look.caption;
  function patch(b: Partial<HomeContent['banners'][number]>, l: Partial<HomeContent['looks'][number]>) {
    change(prev => {
      const live = prev.homepage ?? defaults;
      if (!banner) return { ...prev, homepage: { ...live, looks: live.looks.map((x,i) => i === index ? { ...x, ...l } : x) } };
      const banners = live.banners.map((x,i) => i === index ? { ...x, ...b } : x);
      return { ...prev, homepage: { ...live, banners },
        ...(index === 0 ? { heroTitle: b.title ?? prev.heroTitle, heroSubtitle: b.caption ?? prev.heroSubtitle } : {}) };
    });
  }
  function photo(url: string) { setError(''); patch({ photo: url }, { src: url }); }
  async function add(file: File) {
    setBusy(true); setError('');
    try { photo(await upload(file)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Try another photo.'); }
    finally { setBusy(false); }
  }
  function move(to: number) {
    const looks = [...home.looks];
    [looks[index], looks[to]] = [looks[to], looks[index]];
    change({ ...value, homepage: { ...home, looks } }); setIndex(to);
  }
  return (
    <fieldset disabled={busy} className="space-y-4 min-w-0 text-[#f4efe6] text-xs">
      <legend className="sr-only">Homepage editor</legend>
      <div className="flex flex-wrap gap-2">
        {(['banners','looks'] as const).map(m => <button type="button" key={m} aria-pressed={mode === m}
          onClick={() => { setMode(m); setIndex(0); setError(''); }} className={action + (mode === m ? on : '')}>
          {m === 'banners' ? 'Banners' : 'Shop the look'}
        </button>)}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {home[mode].map((x,i) => <button type="button" key={i} aria-pressed={index === i}
          className={'relative shrink-0 overflow-hidden rounded-lg border-2 ' + (index === i ? 'border-[#ff8049]' : 'border-transparent opacity-70')}
          aria-label={banner ? labels[i] : 'Look ' + (i+1)} onClick={() => { setIndex(i); setError(''); }}>
          <img src={'photo' in x ? x.photo : x.src} alt="" referrerPolicy="no-referrer" className="w-14 h-16 object-cover" />
          <span className="absolute bottom-0 left-0 bg-black/80 px-1.5 py-0.5 font-bold">{i+1}</span>
        </button>)}
      </div>
      <figure className="relative rounded-xl bg-black overflow-hidden">
        <img key={image} src={image} referrerPolicy="no-referrer" alt={banner ? slide.alt : look.caption}
          onError={() => setError('Preview unavailable. Choose another photo before publishing.')}
          className="w-full h-64 object-cover" />
        <span className="absolute left-3 top-3 bg-black/80 text-white px-2 py-1 uppercase font-bold tracking-wider rounded">
          Preview · {banner ? labels[index] : 'Look ' + (index+1)}
        </span>
        <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent px-4 pt-12 pb-4 break-words">
          <span className="font-display text-3xl uppercase block leading-tight">{title}</span>{caption}
        </figcaption>
      </figure>
      <div className="flex flex-wrap gap-2 items-center">
        <label className={action + ' cursor-pointer bg-[#c44413] text-white focus-within:ring-2'}>
          {busy ? 'Working…' : 'Upload photo'}
          <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={e => {
            const file = e.target.files?.[0]; e.target.value = ''; if (file) void add(file);
          }} />
        </label>
        <select aria-label="Choose an existing photo" className="bg-[#090b0a] p-2 rounded max-w-full min-w-0 flex-1 border border-[#43574b]"
          value="" onChange={e => photo(e.target.value)}>
          <option disabled value="">Choose a photo…</option>
          <optgroup label="Catalog">{products.map(p => <option key={p.id} value={p.image}>{p.name}</option>)}</optgroup>
          <optgroup label="Shoot library">{UPLOADED_IMAGE_LIBRARY.map(p => <option key={p.path} value={p.path}>{p.label}</option>)}</optgroup>
          <optgroup label="Originals">{[...campaignDefaults, ...lookDefaults].map((p,i) => <option key={i} value={'photo' in p ? p.photo : p.src}>{p.caption}</option>)}</optgroup>
        </select>
      </div>
      <p className="text-[#b1c2b6]">JPEG, PNG or WebP up to 15 MB. Uploads get a public image URL immediately. Use only photos cleared for the store. Changes appear on the homepage after publishing.</p>
      {error && <p role="alert" className="text-[#ff977c]">{error}</p>}
      <label className="block">{banner ? 'Headline' : 'Location or collection'}
        <input className={field} required maxLength={60} value={title} onChange={e => patch({ title: e.target.value }, { location: e.target.value })} />
      </label>
      <label className="block">{banner ? 'Subtitle' : 'Photo caption'}
        <input className={field} required maxLength={banner ? 100 : 150} value={caption} onChange={e => patch({ caption: e.target.value }, { caption: e.target.value })} />
      </label>
      {banner ? <>
        <label className="block">Image description for screen readers
          <input className={field} required maxLength={160} value={slide.alt} onChange={e => patch({ alt: e.target.value }, {})} />
        </label>
        {index > 0 && <label className="flex items-center gap-2"><input type="checkbox" checked={slide.enabled}
          onChange={e => patch({ enabled: e.target.checked }, {})} /> Show when {labels[index].toLowerCase()} are available</label>}
      </> : <>
        <div className="flex gap-2"><button type="button" className={action} disabled={!index} onClick={() => move(index-1)}>← Move earlier</button>
          <button type="button" className={action} disabled={index === home.looks.length-1} onClick={() => move(index+1)}>Move later →</button></div>
        <p className="font-bold">Shop this look · {look.slugs.length} of 4 linked</p>
        <div className="max-h-52 overflow-y-auto space-y-1">
          {[...new Set([...look.slugs, ...products.filter(p => p.active).map(p => p.slug)])].map(slug => {
            const p = products.find(p => p.slug === slug);
            const checked = look.slugs.includes(slug);
            return <label key={slug} className="flex items-center gap-3 bg-[#0a100c] rounded-md p-2">
              <input type="checkbox" checked={checked} disabled={!checked && look.slugs.length >= 4}
                onChange={() => patch({}, { slugs: checked ? look.slugs.filter(s => s !== slug) : [...look.slugs, slug] })} />
              {p && <img className="rounded w-9 h-10 object-cover" src={p.image} referrerPolicy="no-referrer" alt="" />}
              {p?.name ?? slug}{!p?.active && ' (unavailable)'}
            </label>;
          })}
        </div>
      </>}
    </fieldset>
  );
}
