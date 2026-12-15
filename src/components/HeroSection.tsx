import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { HERO_NIGHT_COURT_IMG } from '../data/catalog';
import type { ApparelCategory } from '../types/store';

interface HeroSectionProps {
  heroTitle?: string;
  heroSubtitle?: string;
  onShopDrop: (category?: ApparelCategory) => void;
  onExploreCourt: () => void;
  categories?: ApparelCategory[];
}

type Story = { category?: ApparelCategory; title: string; caption: string; photo: string; alt: string };

export function HeroSection({ heroTitle, heroSubtitle, onShopDrop, onExploreCourt, categories = [] }: HeroSectionProps) {
  const [index, setIndex] = useState(0);
  const start = useRef<[number, number] | null>(null);
  const stories: Story[] = [{
    title: heroTitle?.trim() || 'The New Hoop Era',
    caption: heroSubtitle?.trim() || 'Basketball × Streetwear · All-Star Drop',
    photo: HERO_NIGHT_COURT_IMG, alt: 'Streetball crew under the court lights',
  }];
  if (categories.includes('Hoodies')) stories.push({
    category: 'Hoodies', title: 'After Hours', caption: 'Sauce Archive · Heavyweight hoodies',
    photo: '/assets/aistudio/70995_ef6c6085.jpg', alt: 'Back graphic on the black Sauce Flame hoodie',
  });
  if (categories.includes('Tees')) stories.push({
    category: 'Tees', title: 'City Courts', caption: 'Court Essentials · Oversized tees',
    photo: '/assets/aistudio/71004_cbbfeda8.jpg', alt: 'Saucy Culture crest tees in New Delhi',
  });
  const current = index % stories.length;
  const story = stories[current];
  const step = (change: number) => setIndex((current + change + stories.length) % stories.length);
  const words = story.title.split(/\s+/);
  const split = Math.ceil(words.length / 2);
  return (
    <section id="hero" className="campaign" aria-label="Saucy Culture collections" aria-roledescription="carousel"
      onTouchStart={e => { const p = e.touches[0]; start.current = e.touches.length === 1 ? [p.clientX, p.clientY] : null; }}
      onTouchCancel={() => { start.current = null; }}
      onTouchEnd={e => {
        if (!start.current) return;
        const [x, y] = start.current;
        start.current = null;
        const p = e.changedTouches[0];
        const dx = p.clientX - x;
        if (Math.abs(dx) > 54 && Math.abs(dx) > 1.6 * Math.abs(p.clientY - y)) step(dx > 0 ? -1 : 1);
      }}>
      <div className="campaign-art" data-look={story.category || 'court'}>
        <img key={story.photo} src={story.photo} alt={story.alt} fetchPriority="high" />
      </div>
      <div className="campaign-inset">
        <div className="campaign-location"><span aria-hidden="true" /> New Delhi, India</div>
        <div className="campaign-story" aria-live="polite" aria-atomic="true">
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
          {stories.length > 1 && <div className="campaign-arrows">
            <button type="button" aria-label="Previous collection" onClick={() => step(-1)}><ArrowLeft size={20}/></button>
            <button type="button" aria-label="Next collection" onClick={() => step(1)}><ArrowRight size={20}/></button>
          </div>}
        </div>
      </div>
    </section>
  );
}
