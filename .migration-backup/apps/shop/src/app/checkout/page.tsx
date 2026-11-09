import {Cart} from '@/components/cart';
import '@/components/inner-pages.css';
export const metadata={title:'Review & checkout'};
export default function Page(){return <main id="main" className="container cart-page shop-inner"><Cart checkout/></main>}
