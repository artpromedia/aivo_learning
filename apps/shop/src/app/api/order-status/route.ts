import {NextRequest,NextResponse} from 'next/server';
import {assertStoreOrigin,CheckoutError} from '@/lib/checkout-guards.mjs';
import {liveConfig,stripe,db,limitCheckout} from '@/lib/commerce';
import {platformSuccess,platformFailure,trustedClientIp,merchandiseOrderId,orderStatusView,isCheckoutSessionId} from '@/lib/platform-contract.mjs';
export const runtime='nodejs';
/**
 * B13 — read-only order status for the post-checkout return page.
 *
 * `session_id` is an IDENTIFIER, not authorization and not payment proof:
 * the route retrieves the Checkout Session from Stripe (so only a session
 * that really belongs to this account resolves), binds it to the persisted
 * shop_orders row through the session's own merchandise metadata, and
 * reports the PERSISTED status the webhook wrote. A Stripe `paid` the
 * webhook has not yet recorded is reported as pending confirmation, never
 * as a confirmed order. No customer data leaves this route — status, an
 * order reference and the paid total only.
 */
export async function GET(req:NextRequest){
 try{
  const config=liveConfig();
  const origin=req.headers.get('origin');if(origin)assertStoreOrigin(origin,config.origin);
  const ip=trustedClientIp(req.headers.get(process.env.TRUSTED_CLIENT_IP_HEADER!));if(!ip)throw new CheckoutError('Order status could not verify this request.',403);
  await limitCheckout(ip);
  const sessionId=req.nextUrl.searchParams.get('session_id');
  if(!isCheckoutSessionId(sessionId))throw new CheckoutError('Invalid order reference.',400);
  let session;
  try{session=await stripe().checkout.sessions.retrieve(sessionId as string);}
  catch(e){const code=(e as {statusCode?:number})?.statusCode;if(code===404)throw new CheckoutError('No order matches this reference.',404);throw e;}
  const orderId=merchandiseOrderId(session);if(!orderId)throw new CheckoutError('No order matches this reference.',404);
  const [order]=await db()`SELECT id,status,total_cents,currency,stripe_session_id,updated_at FROM shop_orders WHERE id=${orderId}`;
  if(!order||order.stripe_session_id!==session.id)throw new CheckoutError('No order matches this reference.',404);
  return NextResponse.json(platformSuccess(orderStatusView(order,session)),{headers:{'Cache-Control':'no-store'}});
 }catch(e){
  const status=e instanceof CheckoutError?e.status:503;
  const code=status===429?'RATE_LIMITED':status===404?'ORDER_NOT_FOUND':status===400?'ORDER_REFERENCE_INVALID':status===403?'ORDER_STATUS_FORBIDDEN':status===503?'ORDER_STATUS_UNAVAILABLE':'ORDER_STATUS_REJECTED';
  return NextResponse.json(platformFailure(code,e instanceof CheckoutError?e.message:'Order status is unavailable right now.',status),{status,headers:{'Cache-Control':'no-store',...(status===429?{'Retry-After':'60'}:{})}});
 }
}
