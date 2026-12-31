import React, { useState, useRef } from 'react';
import { Heart, Menu, Search, ShoppingBag, X, UserRound, ArrowUpRight, Package, Mail } from 'lucide-react';
import { MASCOT_GORILLA_IMG } from '../data/catalog';

interface NavbarProps {
  announcementText: string;
  onOffer?: () => void;
  offerCode: string;
  applied: boolean;
  supportEmail: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
  onOpenTrackOrder: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  announcementText, onOffer, offerCode, applied, supportEmail,
  searchQuery,
  onSearchChange,
  cartCount,
  wishlistCount,
  onOpenCart,
  onOpenWishlist,
  onOpenTrackOrder,
  onNavigateSection,
}) => {
  const sheet = useRef<HTMLDialogElement>(null);
  const [panel,setPanel] = useState<'menu'|'profile'|null>(null);
  const [query,setQuery] = useState('');
  const menu = panel === 'menu';
  const open = (kind: 'menu'|'profile') => {
    setPanel(kind);
    setQuery(searchQuery);
  };
  React.useEffect(() => {
    if (panel) {
      sheet.current?.showModal();
      sheet.current?.scrollTo(0,0);
    }
  },[panel]);
  const close = () => sheet.current?.close();
  const follow = (action: () => void) => { close(); action(); };
  return <>
    <style>{`
.sc-offer{background:#FDB600;color:#111;text-align:center;line-height:1.45;font-size:clamp(11px,1vw,14px);letter-spacing:.025em;font-weight:800;text-wrap:balance}
.sc-offer>*{display:block;width:100%;padding:10px 12px;min-height:38px}
.sc-offer button{min-height:44px;cursor:pointer}
.sc-offer button:hover{text-decoration:underline;text-underline-offset:4px}
.sc-mast{position:sticky;top:0;z-index:40;background:white;color:#111;border-bottom:1px solid #1112;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:6px clamp(8px,3vw,52px);min-height:64px}
.sc-mast .sc-tools{display:flex;justify-self:end;gap:clamp(0px,.5vw,12px)}
.sc-tool{display:grid;place-items:center;min-height:46px;min-width:46px;cursor:pointer;position:relative;border-radius:50%;justify-self:start}
.sc-tool:hover{background:#FFE79C}
.sc-mast .sc-logo{justify-self:center;cursor:pointer;display:block;width:clamp(52px,5vw,66px);aspect-ratio:1}
.sc-mast .sc-logo img{width:100%;height:100%;border-radius:50%;object-fit:cover}
.sc-tool b{position:absolute;right:-1px;top:0;min-width:20px;background:#FDB600;border:1px solid #111;color:#111;border-radius:20px;text-align:center;font-size:11px;font-weight:800;padding:1px 4px}
.sc-sheet{position:fixed;inset:0 auto 0 0;margin:0;border:0;padding:0;width:min(90vw,420px);max-width:100vw;height:100vh;height:100dvh;max-height:none;background:white;color:#111;overscroll-behavior:contain;overflow-y:auto;--entry:-100%}
.sc-sheet[data-side=right]{left:auto;right:0;--entry:100%}
.sc-sheet::backdrop{background:rgb(9 9 9 / .55)}
body:has(.sc-sheet[open]){overflow:hidden}
.sc-sheet .sc-pad{padding:20px clamp(20px,3vw,36px) max(32px,env(safe-area-inset-bottom));min-height:100%;display:flex;flex-direction:column;gap:20px}
.sc-sheet h2{font-size:34px;text-transform:uppercase;line-height:1.15}
.sc-sheet .sc-find{display:flex;border-bottom:2px solid #111;align-items:center;background:#faf9f6;color:#111}
.sc-find input{flex:1;min-width:0;width:100%;padding:13px 12px;font-size:16px;color:#111;background:transparent}
.sc-sheet nav button{display:flex;align-items:center;gap:12px;min-height:52px;width:100%;font-size:17px;font-weight:700;border-bottom:1px solid #1113;cursor:pointer;text-align:left;padding:8px 4px}
.sc-sheet nav button:hover{background:#FFE79C}
.sc-sheet nav svg:last-child{margin-left:auto}
.sc-sheet .sc-contact{margin-top:auto;padding-top:28px;display:grid;gap:6px;font-size:14px;font-weight:700}
.sc-contact a{display:flex;align-items:center;gap:8px;text-decoration:underline;text-underline-offset:4px;min-height:44px;overflow-wrap:anywhere}
.sc-sheet :focus-visible,.sc-mast button:focus-visible,.sc-offer button:focus-visible{outline:3px solid #111;outline-offset:-3px}
.storefront #shop,.storefront #the-court,.storefront #our-circle{scroll-margin-top:82px}
.storefront #shop .shop-categories button[aria-pressed=true],.storefront .sc-layout button[aria-pressed=true]{background:#111;color:#FDB600;border-color:#111}

@media(prefers-reduced-motion:no-preference){.sc-sheet[open]{animation:sc-enter .24s cubic-bezier(.2,.75,.24,1) both}@keyframes sc-enter{from{transform:translateX(var(--entry))}to{transform:translateX(0)}}}
`}</style>
    <div className="sc-offer" aria-live="polite">
      {onOffer ? <button type="button" onClick={onOffer} title={'Apply ' + offerCode + ' to your bag'}>
        {announcementText}{applied && <span> · {offerCode} added to bag ✓</span>}
      </button> : <p>{announcementText}</p>}
    </div>
    <header className="sc-mast">
      <button className="sc-tool" type="button" aria-label="Open menu" aria-haspopup="dialog" aria-controls="sc-panel" aria-expanded={menu} onClick={()=>open('menu')}><Menu size={27}/></button>
      <button type="button" className="sc-logo" aria-label="Saucy Culture home" onClick={()=>window.scrollTo({top:0,behavior:'instant'})}>
        <img src={MASCOT_GORILLA_IMG} width="64" height="64" alt="Saucy Culture"/>
      </button>
      <div className="sc-tools">
        <button className="sc-tool" type="button" aria-label="Open profile" aria-haspopup="dialog" aria-controls="sc-panel" aria-expanded={panel==='profile'} onClick={()=>open('profile')}><UserRound size={23}/></button>
        <button className="sc-tool" type="button" aria-label={'Shopping bag, ' + cartCount + ' items'} onClick={onOpenCart}><ShoppingBag size={23}/>{cartCount>0 && <b>{cartCount}</b>}</button>
      </div>
    </header>
    <dialog id="sc-panel" ref={sheet} className="sc-sheet" data-side={menu ? 'left' : 'right'} aria-labelledby="sc-panel-heading" onClose={()=>setPanel(null)} onClick={e=>{if(e.target===e.currentTarget)close()}}>
      <div className="sc-pad">
        <div className="flex items-center justify-between gap-4">
          <h2 id="sc-panel-heading" className="font-display">{menu ? 'Menu' : 'My profile'}</h2>
          <button className="sc-tool" type="button" aria-label="Close panel" onClick={close}><X size={24}/></button>
        </div>
        {menu && <form className="sc-find" role="search" onSubmit={event=>{
          event.preventDefault();
          follow(()=>query.trim() ? onSearchChange(query.trim()) : onNavigateSection('shop'));
        }}>
          <input aria-label="Search the collection" type="search" placeholder="Search styles, colours, fits" value={query} onChange={e=>setQuery(e.target.value)}/>
          <button className="sc-tool" type="submit" aria-label="Search"><Search size={21}/></button>
        </form>}
        <nav aria-label={menu ? 'Store' : 'My profile'}>
          {menu && [['shop','Shop'],['collections','Collections'],['the-court','The Court'],['our-circle','Our Circle']].map(([id,label])=>
            <button type="button" key={id} onClick={()=>follow(()=>onNavigateSection(id))}>{label}<ArrowUpRight size={19} aria-hidden/></button>)}
          <button type="button" onClick={()=>follow(onOpenTrackOrder)}><Package size={20}/>Track Order<ArrowUpRight size={19} aria-hidden/></button>
          <button type="button" onClick={()=>follow(onOpenWishlist)}><Heart size={20}/>{menu?'Wishlist':'Saved items'} ({wishlistCount})<ArrowUpRight size={19} aria-hidden/></button>
        </nav>
        <div className="sc-contact">
          <strong className="uppercase tracking-widest text-xs">Contact</strong>
          <a href={'mailto:'+supportEmail}><Mail size={18} aria-hidden/>{supportEmail}</a>
          <a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer"><ArrowUpRight size={18} aria-hidden/>Instagram</a>
        </div>
      </div>
    </dialog>
  </>;
};
