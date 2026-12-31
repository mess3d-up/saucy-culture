import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { HERO_NIGHT_COURT_IMG } from '../data/catalog';
import type { HomeContent, Product } from '../types/store';

export const campaignDefaults = [
  { title: 'The New Hoop Era', caption: 'Basketball × Streetwear · All-Star Drop',
    photo: HERO_NIGHT_COURT_IMG, alt: 'Streetball crew under the court lights', enabled: true },
  { title: 'After Hours', caption: 'Sauce Archive · Heavyweight hoodies',
    photo: '/assets/aistudio/70995_ef6c6085.jpg', alt: 'Back graphic on the black Sauce Flame hoodie', enabled: true },
  { title: 'City Courts', caption: 'Court Essentials · Oversized tees',
    photo: '/assets/aistudio/71004_cbbfeda8.jpg', alt: 'Saucy Culture crest tees in New Delhi', enabled: true },
];

const stories = [
  {
    "title": "God First",
    "strap": "Built on Faith. Driven by Purpose.",
    "paragraphs": [
      "At Saucy Culture, we believe every gift, opportunity and achievement begins with God’s grace.",
      "The God First collection is a reflection of faith and purpose — a reminder to keep God at the centre of every ambition, achievement and journey."
    ],
    "sign": "Compete with passion. Live with purpose. Walk by faith.",
    "motto": "FAITH IS THE FOUNDATION",
    "tone": "#FFE79C",
    "photo": 0
  },
  {
    "title": "Zero",
    "strap": "The Power of Nothing. The Possibility of Everything.",
    "paragraphs": [
      "Born from one of India's greatest contributions to the world.",
      "The ZERO collection celebrates Indian innovation, individuality and the courage to create something meaningful from nothing. It represents the mindset of starting with a blank canvas, finding your own direction and building an identity that cannot be copied."
    ],
    "sign": "A reminder that nothing can become everything.",
    "motto": "NOTHING TO PROVE. EVERYTHING TO EXPRESS.",
    "tone": "#FFCD69",
    "photo": 2
  },
  {
    "title": "Sauce",
    "strap": "Sauce is a symbol of individuality, creativity, confidence, and authentic self-expression.",
    "paragraphs": [
      "Rooted in basketball and driven by street culture, it represents the mindset of those who create their own identity and define their own style."
    ],
    "sign": "More than a game, it’s a lifestyle — where sport, fashion, and culture come together.",
    "motto": "Acquire the Sauce. Own Your Culture.",
    "tone": "#FDB600",
    "photo": 1
  }
];

// An explicit collection in Studio takes precedence over the original drop.
export function storyCollection(item: Product) {
  const actual = stories.find(s => s.title.toLowerCase() === (item.collection || '').trim().toLowerCase());
  if (actual) return actual.title;
  if (!['All-Star Drop', 'Court Essentials', 'Sauce Archive'].includes(item.collection)) return item.collection;
  if (item.slug === 'in-gods-name-i-play-tee') return 'God First';
  if (item.slug?.startsWith('sc-circular-crest-tee-')) return 'Zero';
  if (['sc-pro-mesh-basketball-tee','sc-bone-stripe-mesh-shorts','99-all-star-camo-jersey','sauce-flame-hoodie-obsidian','sauce-flame-hoodie-cream'].includes(item.slug)) return 'Sauce';
  return item.collection;
}

interface HeroSectionProps {
  content?: HomeContent;
  items: Product[];
  onShop: (collection: string) => void;
}

export function HeroSection({ content, items, onShop }: HeroSectionProps) {
  const [index, setIndex] = useState(0);
  const start = useRef<{x:number; y:number} | null>(null);
  const story = stories[index];
  const move = (by: number) => setIndex(i => (i + by + stories.length) % stories.length);
  const featured = items.find(item => storyCollection(item) === story.title);
  const override = content?.banners?.[story.photo];
  const original = campaignDefaults[story.photo];
  const custom = override?.enabled && override.photo && override.photo !== original.photo;
  const image = custom ? override.photo : featured?.image || original.photo;
  const alt = custom ? override.alt : featured?.name || original.alt;
  return (
    <section id="collections" className="sc-stories" aria-roledescription="carousel" aria-labelledby="collection-title"
      onKeyDown={e => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault(); move(e.key === 'ArrowRight' ? 1 : -1);
        }
      }}>
      <style>{`
#collections.sc-stories{color:#111;background:#fff;scroll-margin-top:72px;padding:clamp(18px,2.6vw,44px) clamp(14px,4vw,72px) clamp(14px,2vw,36px)}
.sc-stories .sc-stage{max-width:1440px;margin:auto}
.sc-stories h1{font-size:clamp(1.8rem,3.5vw,3.8rem);line-height:1.12;text-transform:uppercase;text-align:center;letter-spacing:-.02em;margin:0 0 16px}
.sc-stories .sc-picks{display:flex;justify-content:center;gap:clamp(3px,1.5vw,22px);margin-bottom:18px}
.sc-picks button{padding:0 clamp(10px,2.4vw,36px);height:44px;text-transform:uppercase;font-size:clamp(11px,1.25vw,15px);font-weight:800;letter-spacing:.06em;cursor:pointer;border-bottom:3px solid transparent}
.sc-picks button[aria-pressed=true]{background:#111;color:#FDB600;border-color:#FF2914}
.sc-picks button:hover:not([aria-pressed=true]){background:#FFE79C}
.sc-story{position:relative;display:grid;grid-template-columns:1fr 1fr;touch-action:pan-y pinch-zoom;isolation:isolate;overflow:hidden}
.sc-story-art{position:relative;min-height:clamp(460px,42vw,640px);background:#161616;overflow:hidden}
.sc-story-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.sc-story-art:after{content:'';position:absolute;inset:0;background:linear-gradient(transparent 48%,rgba(0,0,0,.82))}
.sc-story-art h2{position:absolute;left:6%;bottom:7%;right:5%;margin:0;z-index:1;font-size:clamp(3.6rem,8.6vw,9rem);text-transform:uppercase;line-height:1;color:white;letter-spacing:-.025em;text-shadow:0 2px 20px #0007}
.sc-story-words{display:flex;flex-direction:column;justify-content:center;gap:15px;padding:clamp(28px,4vw,75px);line-height:1.58;font-size:clamp(15px,1.1vw,18px)}
.sc-story-words .sc-lead{font-size:clamp(21px,2vw,32px);letter-spacing:-.03em;line-height:1.19;font-weight:800;text-wrap:balance}
.sc-story-words .sc-sign{font-weight:700}
.sc-story-words .sc-motto{font-weight:800;font-size:12px;letter-spacing:.09em;border-left:4px solid #DA3F40;padding-left:12px}
.sc-story-go{display:flex;align-items:center;justify-content:space-between;gap:20px;align-self:flex-start;background:#111;color:white;min-height:48px;font-size:14px;font-weight:800;padding:13px 21px;cursor:pointer;margin-top:5px}
.sc-story-go:hover{color:#FDB600}
.sc-step{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:12px}
.sc-step button{display:grid;place-items:center;height:44px;width:44px;border-radius:50%;border:1px solid #111;cursor:pointer}
.sc-step button:hover{background:#FDB600}
.sc-step span{font-size:13px;letter-spacing:.1em;font-weight:800;font-variant-numeric:tabular-nums}
.sc-stories button:focus-visible{outline:3px solid #111;outline-offset:3px;box-shadow:0 0 0 3px white}
@media(max-width:760px){.sc-story{grid-template-columns:1fr}.sc-story-art{min-height:clamp(225px,70vw,360px)}.sc-story-art h2{font-size:clamp(50px,15vw,86px)}.sc-story-words{padding:23px 19px;gap:12px;font-size:15px}.sc-story-go{width:100%}.sc-stories .sc-picks{margin-bottom:12px}.sc-stories h1{margin-bottom:10px}}
@media(prefers-reduced-motion:no-preference){.sc-story-art img,.sc-story-words{animation:sc-story-in .32s ease-out both}@keyframes sc-story-in{from{opacity:.5;transform:translateX(10px)}to{opacity:1;transform:none}}}
`}</style>
      <div className="sc-stage">
        <h1 id="collection-title" className="font-display">Shop by collection</h1>
        <div className="sc-picks" role="group" aria-label="Choose a collection">
          {stories.map((s, i) => <button type="button" key={s.title} aria-pressed={i === index} aria-controls="collection-story" onClick={() => setIndex(i)}>{s.title}</button>)}
        </div>
        <article id="collection-story" className="sc-story" style={{backgroundColor:story.tone}}
          onTouchStart={e => { const t = e.touches[0]; start.current = e.touches.length === 1 ? {x:t.clientX,y:t.clientY} : null; }}
          onTouchCancel={() => {start.current = null;}}
          onTouchEnd={e => {
            const point = start.current; start.current = null;
            if (!point || e.touches.length) return;
            const dx = e.changedTouches[0].clientX - point.x;
            const dy = e.changedTouches[0].clientY - point.y;
            if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.35) move(dx < 0 ? 1 : -1);
          }}>
          <div className="sc-story-art">
            <img key={image} src={image} alt={alt} draggable={false} fetchPriority="high" onError={e=>{if(e.currentTarget.getAttribute('src')!==original.photo)e.currentTarget.src=original.photo;}}/>
            <h2 className="font-display" aria-live="polite" aria-atomic="true">{story.title}</h2>
          </div>
          <div className="sc-story-words" key={story.title}>
            <p className="sc-lead">{story.strap}</p>
            {story.paragraphs.map(p => <p key={p}>{p}</p>)}
            <p className="sc-sign">{story.sign}</p>
            <p className="sc-motto">{story.motto}</p>
            <button className="sc-story-go" type="button" onClick={() => onShop(featured ? story.title : 'All Drops')}>
              {featured ? 'Shop ' + story.title : 'Shop all styles'} <ArrowUpRight size={20} aria-hidden />
            </button>
          </div>
        </article>
        <div className="sc-step">
          <button type="button" aria-label="Previous collection" onClick={()=>move(-1)}><ArrowLeft size={20}/></button>
          <span>0{index + 1} / 03</span>
          <button type="button" aria-label="Next collection" onClick={()=>move(1)}><ArrowRight size={20}/></button>
        </div>
      </div>
    </section>
  );
}
