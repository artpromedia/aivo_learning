import {NextRequest,NextResponse} from 'next/server';
import {variants} from '@/lib/catalog';
import {parseCheckoutItems,assertStoreOrigin,CheckoutError} from '@/lib/checkout-guards.mjs';
import {liveConfig,stripe,db,limitCheckout,reserveOrder,releaseOrder} from '@/lib/commerce';
import {merchandiseMetadata,platformSuccess,platformFailure,trustedClientIp} from '@/lib/platform-contract.mjs';
import {ORDER_COOKIE_MAX_AGE,orderCookieName,sealOrderToken} from '@/lib/order-status.mjs';
export const runtime='nodejs';
export async function POST(req:NextRequest){
 let reservationId:string|undefined;let sessionCreated=false;let sessionAttempted=false;
 try{
  const config=liveConfig();assertStoreOrigin(req.headers.get('origin'),config.origin);
  if(Number(req.headers.get('content-length')||0)>16000)throw new CheckoutError('The bag is too large.',413);
  if(!req.headers.get('content-type')?.includes('application/json'))throw new CheckoutError('Invalid checkout request.');
  const ip=trustedClientIp(req.headers.get(process.env.TRUSTED_CLIENT_IP_HEADER!));if(!ip)throw new CheckoutError('Checkout could not verify this request.',403);
  await limitCheckout(ip);
  const raw=await req.text();if(raw.length>16000)throw new CheckoutError('The bag is too large.',413);
  let body;try{body=JSON.parse(raw);}catch{throw new CheckoutError('Invalid checkout request.');}
  const items=parseCheckoutItems(body,new Set(variants.map(v=>v.id)));
  const stripeClient=stripe();
  const reservation=await reserveOrder(items);reservationId=reservation.id;
  // Reject stale/mismatched Stripe price mappings before a payment can be created.
  for(const item of reservation.selected){const price=await stripeClient.prices.retrieve(item.stripe_price_id);if(!price.active||price.currency!=='usd'||price.unit_amount!==item.price_cents||price.type!=='one_time'||price.billing_scheme!=='per_unit'||price.custom_unit_amount||price.transform_quantity)throw new CheckoutError('A product price needs updating. Please try again later.',409);}
  sessionAttempted=true;
  const session=await stripeClient.checkout.sessions.create({
   mode:'payment',payment_method_types:['card'],line_items:reservation.selected.map(v=>({price:v.stripe_price_id,quantity:v.quantity})),
   // Subscription billing interprets client_reference_id as a tenant.
   // Merchandise carries only order metadata, never learner or plan identity.
   metadata:merchandiseMetadata(reservation.id),
   success_url:`${config.origin}/order-status/?session_id={CHECKOUT_SESSION_ID}`,
   cancel_url:`${config.origin}/cart/?checkout=cancelled`,
   automatic_tax:{enabled:true},billing_address_collection:'required',
   shipping_address_collection:{allowed_countries:config.countries as StripeCountries},
   shipping_options:[{shipping_rate:config.shippingRateId}],
   expires_at:Math.floor(Date.now()/1000)+1800,
  },{idempotencyKey:`aivo-order-${reservation.id}`});
  sessionCreated=true;
  await db()`UPDATE shop_orders SET stripe_session_id=${session.id},updated_at=now() WHERE id=${reservation.id}`;
  if(!session.url)throw new CheckoutError('Checkout could not be opened. Please try again.',503);
  const res=NextResponse.json(platformSuccess({checkoutUrl:session.url,orderId:reservation.id}),{headers:{'Cache-Control':'no-store'}});
  // Binds the return page to the order THIS browser created; the status itself is read from the webhook-written row.
  const orderToken=sealOrderToken(reservation.id);
  if(orderToken)res.cookies.set(orderCookieName(reservation.id),orderToken,{httpOnly:true,sameSite:'lax',secure:true,path:'/order-status',maxAge:ORDER_COOKIE_MAX_AGE});
  return res;
 }catch(e){
  // Network timeouts can leave an existing Stripe session. Keep the reservation
  // until reconciliation rather than releasing stock that might still be purchased.
  const stripeType=(e as {type?:string})?.type;
  const definitiveRejection=['StripeInvalidRequestError','StripeAuthenticationError','StripePermissionError'].includes(stripeType||'');
  const ambiguous=sessionAttempted&&!definitiveRejection;
  if(reservationId&&!sessionCreated&&!ambiguous){try{await releaseOrder(reservationId);}catch{console.error('checkout_reservation_release_failed',{orderId:reservationId});}}
  if(reservationId&&(sessionCreated||ambiguous))console.error('checkout_requires_reconciliation',{orderId:reservationId});
  const status=e instanceof CheckoutError?e.status:503;const code=status===429?'RATE_LIMITED':status===503?'CHECKOUT_UNCONFIGURED':'CHECKOUT_REJECTED';
  return NextResponse.json(platformFailure(code,e instanceof CheckoutError?e.message:'Checkout could not be started. Please try again later.',status),{status,headers:{'Cache-Control':'no-store',...(status===429?{'Retry-After':'60'}:{})}});
 }
}
type StripeCountries=NonNullable<import('stripe').default.Checkout.SessionCreateParams.ShippingAddressCollection['allowed_countries']>;
