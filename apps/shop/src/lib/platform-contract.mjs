/** Conventions reviewed from artpromedia/AIVO-LEARNING-ENTERPRISE-READY. */
import {CheckoutError} from './checkout-guards.mjs';
export const PLATFORM_REPOSITORY='https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY';
export const SHOP_CATALOG_VERSION='aivo-shop-2026-10-v2';
export const PURCHASE_KIND='merchandise';
export function platformSuccess(data){return {status:'success',data};}
export function platformFailure(code,message,status){return {status:'error',error:{code,message,ref:`AIVO-${status}-${code}`}};}
export function merchandiseMetadata(orderId){return {aivo_purchase_kind:PURCHASE_KIND,aivo_catalog_version:SHOP_CATALOG_VERSION,aivo_order_id:orderId,source:'aivo-shop'};}
export function merchandiseOrderId(session){
 if(session.mode!=='payment'||session.metadata?.aivo_purchase_kind!==PURCHASE_KIND)return null;
 const id=session.metadata.aivo_order_id;
 if(typeof id!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i).test(id))return null;
 return id;
}
/** A Stripe Checkout Session id shape; anything else is refused before Stripe is called. */
export function isCheckoutSessionId(value){return typeof value==='string'&&/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(value);}
/**
 * B13 — the learner-safe order status view. The PERSISTED row (written by
 * the Stripe webhook) is authoritative for `paid`/`expired`; a Stripe session
 * that reports paid before the webhook landed is `payment_received_pending_confirmation`
 * — a real signal, but never a confirmed order. Carries no customer fields.
 */
export function orderStatusView(order,session){
 const persisted=order.status;
 let status;
 if(persisted==='paid')status='paid';
 else if(persisted==='expired')status='expired';
 else if(session?.payment_status==='paid')status='payment_received_pending_confirmation';
 else if(session?.status==='expired')status='expired';
 else status='pending';
 const paidConfirmed=status==='paid';
 return {
  orderRef:String(order.id).slice(0,8).toUpperCase(),
  status,
  paidConfirmed,
  // Totals only once payment is confirmed by the persisted record.
  ...(paidConfirmed&&typeof order.total_cents==='number'?{totalCents:order.total_cents,currency:order.currency}:{}),
  updatedAt:order.updated_at instanceof Date?order.updated_at.toISOString():(order.updated_at??null),
  source:'persisted_order_record',
 };
}
export function trustedClientIp(value){return typeof value==='string'?value.split(',').map(s=>s.trim()).filter(Boolean).at(-1)||null:null;}
export function resolvePlatformCommerceConfig(env){
 const databaseUrl=env.SHOP_DATABASE_URL||env.DATABASE_URL;
 const originValue=env.SHOP_APP_URL||env.SHOP_ORIGIN;
 const required=[databaseUrl,originValue,env.STRIPE_SECRET_KEY,env.SHOP_STRIPE_WEBHOOK_SECRET,env.SHOP_STRIPE_SHIPPING_RATE_ID,env.TRUSTED_CLIENT_IP_HEADER,env.RATE_LIMIT_SALT,env.REDIS_URL];
 if(env.AIVO_COMMERCE_LIVE!=='true'||required.some(v=>typeof v!=='string'||!v.trim()))throw new CheckoutError('Checkout is not open yet. Your bag is saved for later.',503);
 let origin;try{origin=new URL(originValue);}catch{throw new CheckoutError('Checkout configuration requires a valid shop address.',503);}
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.search||origin.hash||!['','/'].includes(origin.pathname))throw new CheckoutError('Checkout configuration requires a secure shop origin.',503);
 const key=env.STRIPE_SECRET_KEY.trim();
 if(!/^(sk|rk)_(live|test)_/.test(key))throw new CheckoutError('The payment provider needs configuring.',503);
 if(env.NODE_ENV==='production'&&!/^(sk|rk)_live_/.test(key))throw new CheckoutError('The production payment provider needs configuring.',503);
 if(!env.SHOP_STRIPE_WEBHOOK_SECRET.startsWith('whsec_')||!env.SHOP_STRIPE_SHIPPING_RATE_ID.startsWith('shr_'))throw new CheckoutError('Shipping and payment confirmation need configuring.',503);
 const countries=(env.SHIPPING_COUNTRIES||'US').split(',').map(c=>c.trim().toUpperCase()).filter(Boolean);
 if(!countries.length||countries.some(c=>!/^[A-Z]{2}$/.test(c)))throw new CheckoutError('Shipping destinations need configuring.',503);
 return {origin:origin.origin,databaseUrl,webhookSecret:env.SHOP_STRIPE_WEBHOOK_SECRET,shippingRateId:env.SHOP_STRIPE_SHIPPING_RATE_ID,countries};
}
