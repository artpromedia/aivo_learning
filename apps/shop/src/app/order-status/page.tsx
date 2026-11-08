import Link from 'next/link';
import {shopBusiness} from '@/lib/shop-policies';
import {OrderStatusLookup} from '@/components/order-status-lookup';
import '@/components/inner-pages.css';
export const metadata={title:'Payment status'};
export default function Page(){return <main id="main" className="container narrow-page shop-inner"><span className="eyebrow">Your Aivo order</span><h1>Checking your order?</h1><OrderStatusLookup/><p>After a completed payment, check the email address entered at checkout for the receipt and order communications. Reaching this page alone does not confirm that payment completed.</p><p>If you are unsure about a charge, contact <a href={'mailto:'+shopBusiness.supportEmail}>{shopBusiness.supportEmail}</a> with the available order reference before trying the same purchase again. Do not email payment card details or confidential information about a child.</p><p>The bag remains saved on this browser. Removing an item from it does not cancel a paid order or issue a refund.</p><Link className="button" href="/cart/">Return to your bag →</Link></main>}
