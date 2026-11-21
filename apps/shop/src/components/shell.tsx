'use client';
import Link from 'next/link';
import {Suspense,useRef,useState} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';
import {useShop} from './shop-provider';
import {Icon} from './icons';
import {shopBusiness} from '@/lib/shop-policies';
import {MAIN_SITE_URL} from '@/lib/site';
import messages from '@/messages/en.json';

export function Brand() {
  return <Link href="/" className="brand"><img src="/assets/aivo-logo-purple-sm.png" width={104} height={42} alt={messages.nav.logoAlt}/></Link>;
}

export function Header() {
  return <Suspense><ShopHeader/></Suspense>;
}

function ShopHeader() {
  const {lines}=useShop();
  const [open,setOpen]=useState(false);
  const menuButton=useRef<HTMLButtonElement>(null);
  const pathname=usePathname();
  const params=useSearchParams();
  const count=lines.reduce((s,l)=>s+l.quantity,0);
  const t=messages.nav;
  const local=[
    {label:t.shopAll,href:'/#collection'},
    {label:t.art,href:'/?category=Art+%26+Writing#collection'},
    {label:t.comfort,href:'/?category=Comfort+%26+Walking#collection'},
    {label:t.backpacks,href:'/?category=Backpacks#collection'},
    {label:t.pad,href:'/products/aivo-pad/'},
    {label:t.help,href:'/help/'},
  ];
  return <>
    <div className="announcement">{messages.announcement.notice}<a href={MAIN_SITE_URL}>{messages.announcement.explore} <Icon name="external"/></a></div>
    <header className="header">
        <div className="container header-inner" onKeyDown={event=>{if(event.key==='Escape'&&open){setOpen(false);menuButton.current?.focus();}}}>
          <div className="header-brand"><Brand/><span className="shop-label">{t.shop}</span></div>
          <nav id="shop-menu" aria-label={t.local} className={open?'main-nav is-open':'main-nav'}>
            {local.map(item=>{const url=new URL(item.href,'https://shop.example');const active=pathname===url.pathname&&params.get('category')===url.searchParams.get('category');return <Link key={item.href} aria-current={active?'page':undefined} onClick={()=>setOpen(false)} href={item.href}>{item.label}</Link>;})}
            <a className="compact-back" href={MAIN_SITE_URL}>{t.back}</a>
          </nav>
          <div className="header-actions">
            <Link href="/?search=true#collection" aria-label={t.search} className="icon-button"><Icon name="search"/></Link>
            <Link href="/cart/" className="bag-link" aria-label={`${t.bag}, ${count} ${t.items}`}><Icon name="bag"/><span className="bag-count">{count}</span></Link>
            <a className="desktop-back" href={MAIN_SITE_URL}>{t.back}</a>
            <button ref={menuButton} className="mobile-menu" aria-expanded={open} aria-controls="shop-menu" onClick={()=>setOpen(!open)}><Icon name={open?'close':'menu'}/>{t.menu}</button>
          </div>
        </div>
    </header>
  </>;
}

export function Footer() {
  const t=messages.footer;
  const legal=[
    {label:t.privacy,path:'/legal/privacy'},
    {label:t.terms,path:'/legal/terms'},
    {label:t.coppa,path:'/legal/coppa'},
    {label:t.ferpa,path:'/legal/ferpa'},
    {label:t.accessibility,path:'/trust/accessibility'},
    {label:t.trust,path:'/trust'},
  ];
  return <footer><div className="container">
    <div className="footer-main">
      <div><Brand/><p>{t.tagline}</p></div>
      <div><h3>{t.find}</h3><Link href="/#collection">{messages.nav.shopAll}</Link><Link href="/products/aivo-pad/">{messages.nav.pad}</Link><Link href="/?category=Art+%26+Writing#collection">{t.create}</Link></div>
      <div><h3>{t.help}</h3><Link href="/help/#sizing">{t.fit}</Link><Link href="/policies/delivery/">{t.delivery}</Link><Link href="/policies/returns/">{t.returns}</Link><Link href="/help/#schools">{t.schools}</Link><Link href="/help/#contact">{t.contact}</Link></div>
      <div><h3>{t.world}</h3><p>{t.discovery}</p><a href={MAIN_SITE_URL}>{t.visit} <Icon name="external"/></a>{[{label:messages.nav.families,path:'/families'},{label:messages.nav.schools,path:'/institutions'},{label:messages.nav.pricing,path:'/pricing'},{label:messages.nav.trust,path:'/trust'},{label:messages.nav.login,path:'/signin'}].map(item=><a key={item.path} href={MAIN_SITE_URL+item.path}>{item.label}</a>)}</div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} {shopBusiness.legalName}. {t.rights}</span><span>{t.currency}</span><div className="footer-policy-links"><Link href="/policies/privacy/">{t.shopPrivacy}</Link><Link href="/policies/terms/">{t.shopTerms}</Link>{legal.map(item=><a key={item.path} href={MAIN_SITE_URL+item.path}>{item.label}</a>)}</div></div>
    <p className="review-note">{t.preview}</p>
  </div></footer>;
}
