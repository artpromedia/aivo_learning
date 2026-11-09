import {NextRequest,NextResponse} from 'next/server';
import Stripe from 'stripe';
import {stripe,db} from '@/lib/commerce';
import {merchandiseOrderId} from '@/lib/platform-contract.mjs';
import {validatePaidSession} from '@/lib/checkout-guards.mjs';
export const runtime='nodejs';
export async function POST(req:NextRequest){
 const secret=process.env.SHOP_STRIPE_WEBHOOK_SECRET;const signature=req.headers.get('stripe-signature');
 if(!secret||!process.env.STRIPE_SECRET_KEY)return NextResponse.json({error:'Webhook not configured'},{status:503});
 if(!signature)return NextResponse.json({error:'Missing signature'},{status:400});
 let event:Stripe.Event;
 try{event=stripe().webhooks.constructEvent(await req.text(),signature,secret);}catch{return NextResponse.json({error:'Invalid signature'},{status:400});}
 if(!['checkout.session.completed','checkout.session.expired'].includes(event.type))return NextResponse.json({received:true});
 const session=event.data.object as Stripe.Checkout.Session;const orderId=merchandiseOrderId(session);
 // A shared Stripe account may deliver events belonging to the learning platform.
 if(!orderId)return NextResponse.json({received:true});
 try{await db().begin(async tx=>{
  const inserted=await tx`INSERT INTO shop_payment_events (id,type) VALUES (${event.id},${event.type}) ON CONFLICT (id) DO NOTHING RETURNING id`;
  if(!inserted.length)return;
  const [order]=await tx`SELECT * FROM shop_orders WHERE id=${orderId} FOR UPDATE`;if(!order)throw new Error('Unknown shop order');
  if(order.stripe_session_id&&order.stripe_session_id!==session.id)throw new Error('Session mismatch');
  if(event.type==='checkout.session.completed'){
   validatePaidSession(session,order);
   if(order.status==='paid')return;
   if(order.status!=='pending')throw new Error('Unexpected order state');
   await tx`UPDATE shop_orders SET status='paid',stripe_session_id=${session.id},stripe_payment_intent=${typeof session.payment_intent==='string'?session.payment_intent:null},total_cents=${session.amount_total},updated_at=now() WHERE id=${orderId}`;
   // Transactional outbox: downstream fulfilment reads this only after commit.
   await tx`INSERT INTO shop_fulfillment_outbox (order_id,stripe_session_id) VALUES (${orderId},${session.id}) ON CONFLICT (order_id) DO NOTHING`;
  }else if(order.status==='pending'){
   const lines=await tx`SELECT variant_id,quantity FROM shop_order_items WHERE order_id=${orderId} ORDER BY variant_id`;
   for(const l of lines)await tx`UPDATE shop_variants SET stock=stock+${l.quantity} WHERE id=${l.variant_id}`;
   await tx`UPDATE shop_orders SET status='expired',stripe_session_id=${session.id},updated_at=now() WHERE id=${orderId}`;
  }
 });return NextResponse.json({received:true});
 }catch{console.error('shop_webhook_processing_failed',{eventId:event.id,orderId});return NextResponse.json({error:'Processing failed; retry required'},{status:500});}
}
