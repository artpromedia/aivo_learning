'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useShop } from './shop-provider';
import { Icon } from './icons';
import { shopBusiness } from '@/lib/shop-policies';
import { MAIN_SITE_URL } from '@/lib/site';
import messages from '@/messages/en.json';

export function Brand() {
  return (
    <a href={MAIN_SITE_URL} className="store-brand">
      <img src="/assets/aivo-logo-purple-sm.png" width={104} height={42} alt={messages.nav.logoAlt} />
    </a>
  );
}

export function Header() {
  const { lines } = useShop();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  const t = messages.nav;
  return (
    <header
      data-aivo-masthead="shop"
      className="store-header"
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="store-top" data-aivo-nav-row>
        <Brand />
        <nav id="store-menu" aria-label={t.primary} data-open={open} onClick={() => setOpen(false)}>
          <a href={MAIN_SITE_URL + '/families'}>{t.families}</a>
          <a href={MAIN_SITE_URL + '/family-experiences'}>Family experiences</a>
          <a href={MAIN_SITE_URL + '/institutions/schools-districts'}>{t.schools}</a>
          <a href={MAIN_SITE_URL + '/families/pricing'}>{t.pricing}</a>
          <a href={MAIN_SITE_URL + '/trust'}>{t.trust}</a>
          <a className="store-narrow" href={MAIN_SITE_URL + '/signin'}>
            Sign in
          </a>
        </nav>
        <div className="store-account">
          <a className="store-wide" href={MAIN_SITE_URL + '/signin'}>
            Sign in
          </a>
          <button
            type="button"
            className="store-narrow"
            ref={toggle}
            aria-label={open ? t.close : t.open}
            aria-expanded={open}
            aria-controls="store-menu"
            onClick={() => setOpen(!open)}
          >
            {open ? 'Close' : 'Menu'}
          </button>
          <a className="button" href={MAIN_SITE_URL + '/signup'}>
            {t.start}
          </a>
        </div>
      </div>
      <nav className="store-bar" aria-label={t.local} onClick={() => setOpen(false)}>
        <Link href="/">{t.shop}</Link>
        <Link href="/cart/" aria-label={t.bag + ', ' + count + ' ' + t.items}>
          Bag ({count})
        </Link>
        <Link href="/order-status/">Order status</Link>
        <Link href="/help/">Shop help</Link>
      </nav>
    </header>
  );
}
export function Footer({ open }: { open: boolean }) {
  const t = messages.footer;
  const legal = [
    { label: t.privacy, path: '/legal/privacy' },
    { label: t.terms, path: '/legal/terms' },
    { label: t.coppa, path: '/legal/coppa' },
    { label: t.ferpa, path: '/legal/ferpa' },
    { label: t.accessibility, path: '/trust/accessibility' },
    { label: t.trust, path: '/trust' },
  ];
  return (
    <footer>
      <div className="container">
        <div className="footer-main">
          <div>
            <Brand />
            <p>{t.tagline}</p>
          </div>
          <div>
            <h3>{t.find}</h3>
            <Link href="/#collection">{messages.nav.shopAll}</Link>
            <Link href="/products/aivo-pad/">{messages.nav.pad}</Link>
            <Link href="/?category=Art+%26+Writing#collection">{t.create}</Link>
          </div>
          <div>
            <h3>{t.help}</h3>
            <Link href="/help/#sizing">{t.fit}</Link>
            <Link href="/policies/delivery/">{t.delivery}</Link>
            <Link href="/policies/returns/">{t.returns}</Link>
            <Link href="/help/#schools">{t.schools}</Link>
            <Link href="/help/#contact">{t.contact}</Link>
          </div>
          <div>
            <h3>{t.world}</h3>
            <p>{t.discovery}</p>
            <a href={MAIN_SITE_URL}>
              {t.visit} <Icon name="external" />
            </a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} {shopBusiness.legalName}. {t.rights}
          </span>
          <span>{t.currency}</span>
          <div className="footer-policy-links">
            <Link href="/policies/privacy/">{t.shopPrivacy}</Link>
            <Link href="/policies/terms/">{t.shopTerms}</Link>
            {legal.map((item) => (
              <a key={item.path} href={MAIN_SITE_URL + item.path}>
                {item.label}
              </a>
            ))}
          </div>
        </div>
        {!open && <p className="review-note">{t.preview}</p>}
      </div>
    </footer>
  );
}
