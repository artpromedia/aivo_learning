import { Cart } from '@/components/cart';
import { checkoutEnabled } from '@/lib/commerce';
import '@/components/inner-pages.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Review & checkout' };

export default function Page() {
  return (
    <main id="main" className="container cart-page shop-inner">
      <Cart checkout checkoutAvailable={checkoutEnabled()} />
    </main>
  );
}
