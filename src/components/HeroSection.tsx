import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { HERO_NIGHT_COURT_IMG } from '../data/catalog';
import type { ApparelCategory, HomeContent } from '../types/store';

export const campaignDefaults = [
  { title: 'The New Hoop Era', caption: 'Basketball × Streetwear · All-Star Drop',
    photo: HERO_NIGHT_COURT_IMG, alt: 'Streetball crew under the court lights', enabled: true },
  { title: 'After Hours', caption: 'Sauce Archive · Heavyweight hoodies',
    photo: '/assets/aistudio/70995_ef6c6085.jpg', alt: 'Back graphic on the black Sauce Flame hoodie', enabled: true },
  { title: 'City Courts', caption: 'Court Essentials · Oversized tees',
    photo: '/assets/aistudio/71004_cbbfeda8.jpg', alt: 'Saucy Culture crest tees in New Delhi', enabled: true },
];

interface HeroSectionProps {
  content?: HomeContent;
  heroTitle?: string;
  heroSubtitle?: string;
  onShopDrop: (category?: ApparelCategory) => void;
  onExploreCourt: () => void;
  categories?: ApparelCategory[];
}

type Story = { category?: ApparelCategory; title: string; caption: string; photo: string; alt: string };

export function HeroSection({ content, heroTitle, heroSubtitle, onShopDrop, onExploreCourt, categories = [] }: HeroSectionProps) {
  const [index, setIndex] = useState(0);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const slides = content?.banners.length === 3 ? content.banners : campaignDefaults;
  const stories: Story[] = [{ ...slides[0], title: heroTitle?.trim() || slides[0].title,
    caption: heroSubtitle?.trim() || slides[0].caption }];
  if (slides[1].enabled && categories.includes('Hoodies')) stories.push({ ...slides[1], category: 'Hoodies' });
  if (slides[2].enabled && categories.includes('Tees')) stories.push({ ...slides[2], category: 'Tees' });
  const current = index % stories.length;
  const story = stories[current];
  const step = (change: number) => setIndex((current + change + stories.length) % stories.length);
  const next = stories[(current + 1) % stories.length];
  const resetDrag = () => { start.current = null; setOffset(0); };
  const words = story.title.split(/\s+/);
  const split = Math.ceil(words.length / 2);
  return (
    <section id="hero" className="campaign" aria-label="Saucy Culture collections" aria-roledescription="carousel"
      tabIndex={stories.length > 1 ? 0 : undefined}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
      onPointerDown={e => {
        if (!e.isPrimary) { resetDrag(); return; }
        if (stories.length < 2 || e.button !== 0 || (e.target as Element).closest('button, a')) return;
        start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        const p = start.current;
        if (!p || e.pointerId !== p.id) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { resetDrag(); return; }
        if (Math.abs(dx) > 4) setOffset(Math.max(-86, Math.min(86, dx * .45)));
      }}
      onPointerCancel={resetDrag} onLostPointerCapture={resetDrag}
      onPointerUp={e => {
        const p = start.current;
        if (!p || e.pointerId !== p.id) return;
        resetDrag();
        const dx = e.clientX - p.x;
        if (Math.abs(dx) > 44 && Math.abs(dx) > 1.35 * Math.abs(e.clientY - p.y)) step(dx > 0 ? -1 : 1);
      }}>
      <div className="campaign-art" data-look={story.category || 'court'}
        style={{transform: 'translateX(' + offset + 'px)', transition: offset ? 'none' : 'transform .35s ease-out'}}>
        <img draggable={false} key={story.photo} src={story.photo} alt={story.alt} fetchPriority="high" />
      </div>
      <div className="campaign-inset">
        <div className="campaign-location"><span aria-hidden="true" /> New Delhi, India</div>
        <div className="campaign-story" style={{transform: 'translateX(' + offset * .4 + 'px)', transition: offset ? 'none' : 'transform .35s ease-out'}} aria-live="polite" aria-atomic="true">
          <div key={story.title} className="campaign-copy">
            <h1 className="font-display" style={story.title.length > 22 ? {fontSize:'clamp(2.7rem,6vw,6.5rem)'} : undefined}>
              {words.slice(0,split).join(' ')}{' '}<span>{words.slice(split).join(' ')}</span>
            </h1>
            <p>{story.caption}</p>
          </div>
          <div className="campaign-actions">
            <button type="button" className="campaign-shop" onClick={() => onShopDrop(story.category)}>
              {story.category ? 'Shop ' + story.category : 'Shop the drop'} <ArrowUpRight size={19} aria-hidden />
            </button>
            <button type="button" className="campaign-look" onClick={onExploreCourt}>Lookbook</button>
          </div>
        </div>
        <div className="campaign-controls">
          <div className="campaign-count" aria-hidden="true">0{current+1}<span><i style={{width: (100 / stories.length) + '%', transform: 'translateX(' + current * 100 + '%)'}} /></span>0{stories.length}</div>
          {stories.length > 1 && <button type="button" className="sc-up-next" aria-label={'Show next collection, ' + next.title} onClick={() => step(1)}>
            <img src={next.photo} key={next.photo} loading="lazy" alt="" draggable={false} />
            <span><small>Swipe next</small><b className="font-display">{next.title}</b></span>
          </button>}
          {stories.length > 1 && <div className="campaign-arrows">
            <button type="button" aria-label="Previous collection" onClick={() => step(-1)}><ArrowLeft size={20}/></button>
            <button type="button" aria-label="Next collection" onClick={() => step(1)}><ArrowRight size={20}/></button>
          </div>}
        </div>
      </div>
    </section>
  );
}
