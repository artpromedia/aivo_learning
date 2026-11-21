import Link from 'next/link';
import {Icon} from '@/components/icons';
import {cookies} from 'next/headers';
import {shopBusiness} from '@/lib/shop-policies';
import {db} from '@/lib/commerce';
import {isOrderCookie,openOrderToken,orderStatusView,selectOrderRow} from '@/lib/order-status.mjs';
import '@/components/inner-pages.css';
export const metadata={title:'Payment status',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';

type View=ReturnType<typeof orderStatusView>;
const money=(c:number)=>`$${(c/100).toFixed(2)}`;

async function readView(sessionId:string|undefined):Promise<View>{
 const ids=[...new Set((await cookies()).getAll().filter((c)=>isOrderCookie(c.name)).map((c)=>openOrderToken(c.value)).filter((id):id is string=>Boolean(id)))];
 if(!ids.length)return orderStatusView({orderId:null,sessionId});
 try{
  const sql=db();
  const rows=await sql`SELECT o.id,o.status,o.subtotal_cents,o.total_cents,o.stripe_session_id,o.updated_at,f.processed_at AS fulfillment_processed_at FROM shop_orders o LEFT JOIN shop_fulfillment_outbox f ON f.order_id=o.id WHERE o.id IN ${sql(ids)}`;
  const row=selectOrderRow(rows,sessionId);
  return orderStatusView({orderId:row?.id??ids[0],sessionId,row});
 }catch{return orderStatusView({orderId:ids[0],sessionId,lookupFailed:true});}
}

export default async function Page({searchParams}:{searchParams:Promise<{session_id?:string}>}){
 const {session_id}=await searchParams;
 const sessionId=typeof session_id==='string'&&/^cs_[A-Za-z0-9_]{1,200}$/.test(session_id)?session_id:undefined;
 const view=await readView(sessionId);
 const refresh=`/order-status/${sessionId?`?session_id=${encodeURIComponent(sessionId)}`:''}`;
 const support=<a href={'mailto:'+shopBusiness.supportEmail}>{shopBusiness.supportEmail}</a>;
 const ref='orderRef' in view?<p>Order reference: <strong>{view.orderRef}</strong>{view.totalCents?<> · Total {money(view.totalCents)}</>:null}</p>:null;
 let body;
 switch(view.kind){
  case 'paid':body=<><h1>Payment received</h1>{ref}<p>{view.fulfillment==='released'?'Your order has been sent for packing. Shipping updates go to the email address entered at checkout.':'Your payment is confirmed and your order is queued for packing. Shipping updates go to the email address entered at checkout.'}</p></>;break;
  case 'confirming':body=<><h1>Confirming your payment</h1>{ref}<p>We haven&apos;t received confirmation from the payment processor yet. This usually takes a minute. Please don&apos;t pay again · refresh this page to check.</p><Link className="button" href={refresh}>Refresh status</Link></>;break;
  case 'expired':body=<><h1>Checkout expired</h1>{ref}<p>This checkout closed before payment completed, so no payment was taken for it. Your bag is still saved on this browser if you want to try again.</p><Link className="button" href="/cart/">Return to your bag →</Link></>;break;
  case 'unavailable':body=<><h1>We can&apos;t check your order right now</h1><p>Order status is temporarily unavailable. Please don&apos;t pay again · try again in a few minutes, or contact {support} with your receipt email.</p><Link className="button" href={refresh}>Try again</Link></>;break;
  case 'unknown':body=<><h1>We couldn&apos;t find that order</h1><p>This link doesn&apos;t match an order placed from this browser. If you completed a payment, check the email address entered at checkout for your receipt, or contact {support}.</p><Link className="button" href="/cart/">Return to your bag →</Link></>;break;
  default:body=<><h1>Checking your order?</h1><p>We can only show order status on the browser that started checkout. Reaching this page alone does not confirm that payment completed · check the email address entered at checkout for your receipt.</p><p>If you are unsure about a charge, contact {support} with the available order reference before trying the same purchase again. Do not email payment card details or confidential information about a child.</p><Link className="button" href="/cart/">Return to your bag →</Link></>;
 }
 const tone=view.kind==='paid'?'success':view.kind==='confirming'?'warning':'critical';
 return <main id="main" className="container narrow-page shop-inner" data-order-status={view.kind}><div className={`status-notice status-${tone}`} role="status"><Icon name={tone==='success'?'success':tone==='warning'?'pending':'warning'}/><span className="eyebrow">Your Aivo order</span>{body}</div><p>The bag remains saved on this browser. Removing an item from it does not cancel a paid order or issue a refund.</p></main>;
}
