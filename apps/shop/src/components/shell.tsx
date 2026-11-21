'use client';
import Link from 'next/link';
import {useState} from 'react';
import {useShop} from './shop-provider';
import {Icon} from './icons';
import {shopBusiness} from '@/lib/shop-policies';
import {MAIN_SITE_URL} from '@/lib/site';
import messages from '@/messages/en.json';

export function Brand() {
  return <a href={MAIN_SITE_URL} className="brand"><img src="/assets/aivo-logo-purple-sm.png" width={104} height={42} alt={messages.nav.logoAlt}/></a>;
}

export function Header() {
  const {lines}=useShop();
  const [open,setOpen]=useState(false);
  const count=lines.reduce((s,l)=>s+l.quantity,0);
  const t=messages.nav;
  const marketing=[
    {label:t.families,path:'/families'},
    {label:t.schools,path:'/institutions'},
    {label:t.pricing,path:'/pricing'},
    {label:t.trust,path:'/trust'},
  ];
  const local=[
    {label:t.shopAll,href:'/#collection'},
    {label:t.art,href:'/?category=Art+%26+Writing#collection'},
    {label:t.comfort,href:'/?category=Comfort+%26+Walking#collection'},
    {label:t.backpacks,href:'/?category=Backpacks#collection'},
    {label:t.pad,href:'/products/aivo-pad/'},
  ];
  return <>
    <div className="announcement">{messages.announcement.notice}<a href={MAIN_SITE_URL}>{messages.announcement.explore} <Icon name="external"/></a></div>
    <header data-aivo-masthead="shop" className="header">
      <div data-aivo-nav-row className="container marketing-header">
        <Brand/>
        <nav aria-label={t.primary} className={open?'marketing-nav is-open':'marketing-nav'}>
          {marketing.map(item=><a key={item.path} href={MAIN_SITE_URL+item.path}>{item.label}</a>)}
        </nav>
        <div className="marketing-actions">
          <a className="login-link" href={MAIN_SITE_URL+'/signin'}>{t.login}</a>
          <a className="button" href={MAIN_SITE_URL+'/signup'}>{t.start}</a>
          <button className="icon-button marketing-menu" aria-label={open?t.close:t.open} aria-expanded={open} onClick={()=>setOpen(!open)}><Icon name={open?'close':'menu'}/></button>
        </div>
      </div>
      <div className="shop-navigation">
        <div className="container header-inner">
          <Link href="/" className="shop-label">{t.shop}</Link>
          <nav aria-label={t.local} className={open?'main-nav is-open':'main-nav'}>
            {local.map(item=><Link key={item.href} onClick={()=>setOpen(false)} href={item.href}>{item.label}</Link>)}
          </nav>
          <div className="header-actions">
            <Link href="/?search=true#collection" aria-label={t.search} className="icon-button"><Icon name="search"/></Link>
            <Link href="/cart/" className="bag-link" aria-label={`${t.bag}, ${count} ${t.items}`}><Icon name="bag"/><span className="bag-count">{count}</span></Link>
          </div>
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
      <div><h3>{t.world}</h3><p>{t.discovery}</p><a href={MAIN_SITE_URL}>{t.visit} <Icon name="external"/></a></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} {shopBusiness.legalName}. {t.rights}</span><span>{t.currency}</span><div className="footer-policy-links"><Link href="/policies/privacy/">{t.shopPrivacy}</Link><Link href="/policies/terms/">{t.shopTerms}</Link>{legal.map(item=><a key={item.path} href={MAIN_SITE_URL+item.path}>{item.label}</a>)}</div></div>
    <p className="review-note">{t.preview}</p>
  </div></footer>;
}
