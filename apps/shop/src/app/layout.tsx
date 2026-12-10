import type { Metadata } from 'next';
import { storeIsOpen } from '@/lib/store-status';
import localFont from 'next/font/local';
import '@aivo/design-tokens/tokens.css';
import { ShopProvider } from '@/components/shop-provider';
import { Header, Footer } from '@/components/shell';
import './globals.css';
import '@aivo/design-tokens/approved-frontend.css';
import './store.css';
const manrope = localFont({
  src: './fonts/manrope.woff2',
  weight: '200 800',
  display: 'swap',
  variable: '--font-manrope',
});
const dmSans = localFont({
  src: './fonts/dm-sans.woff2',
  weight: '100 1000',
  display: 'swap',
  variable: '--font-dm-sans',
});
export const metadata: Metadata = {
  title: { default: 'Aivo Shop | Ideas for the school day', template: '%s | Aivo Shop' },
  description:
    'Explore Aivo Pad, comfort wear, backpacks, and creative essentials for children and families.',
  robots: { index: false, follow: false },
};
export default async function Layout({ children }: { children: React.ReactNode }) {
  const open = await storeIsOpen();
  return (
    <html
      data-aivo-app="shop"
      lang="en"
      data-workspace-theme="warm"
      className={`${manrope.variable} ${dmSans.variable}`}
    >
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <ShopProvider>
          <Header />
          {children}
          <Footer open={open} />
        </ShopProvider>
      </body>
    </html>
  );
}
