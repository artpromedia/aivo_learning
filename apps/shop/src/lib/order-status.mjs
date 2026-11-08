import {createHmac,timingSafeEqual} from 'node:crypto';

export const ORDER_COOKIE='aivo_shop_order';
export const ORDER_COOKIE_MAX_AGE=60*60*24*30;
// One cookie per checkout, so starting a second checkout never hides the
// return page of an earlier one that was paid in another tab.
/** @param {string} orderId */
export function orderCookieName(orderId){return `${ORDER_COOKIE}_${orderId.slice(0,8)}`;}
/** @param {string} name */
export function isOrderCookie(name){return name===ORDER_COOKIE||name.startsWith(`${ORDER_COOKIE}_`);}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The status key is derived from the server-only Stripe secret, so the order
// cookie can only be minted by this store's checkout route. No key → no status.
function statusKey(env){const s=env.STRIPE_SECRET_KEY;return s?createHmac('sha256',s).update('aivo-shop-order-status-v1').digest():null;}
function sign(key,orderId){return createHmac('sha256',key).update(orderId).digest('base64url');}

/** @param {string} orderId @param {Record<string,string|undefined>} [env] @returns {string|null} */
export function sealOrderToken(orderId,env=process.env){
 const key=statusKey(env);if(!key||!UUID.test(orderId))return null;
 return `${orderId}.${sign(key,orderId)}`;
}

/** The order id this browser was issued at checkout, or null if absent/forged/unconfigured. */
/** @param {string|undefined} token @param {Record<string,string|undefined>} [env] @returns {string|null} */
export function openOrderToken(token,env=process.env){
 const key=statusKey(env);if(!key||typeof token!=='string')return null;
 const [orderId,sig,...rest]=token.split('.');if(rest.length||!orderId||!sig||!UUID.test(orderId))return null;
 const want=Buffer.from(sign(key,orderId));const got=Buffer.from(sig);
 return want.length===got.length&&timingSafeEqual(want,got)?orderId:null;
}

/**
 * Which of this browser's orders a return refers to: the one Stripe's
 * ?session_id names, else the most recently updated. Null when the session
 * matches none of them.
 * @param {any[]} rows @param {string|undefined} sessionId
 */
export function selectOrderRow(rows,sessionId){
 if(sessionId)return rows.find((r)=>r&&r.stripe_session_id===sessionId)??null;
 return [...rows].filter(Boolean).sort((a,b)=>new Date(b.updated_at??0).getTime()-new Date(a.updated_at??0).getTime())[0]??null;
}

/**
 * The return page's state. Payment is only ever read from the order row the
 * signature-verified webhook writes · the ?session_id on the URL is just a
 * cross-check that this return belongs to the order this browser created.
 *
 * @param {{orderId:string|null,sessionId?:string,row?:any,lookupFailed?:boolean}} input
 * @returns {{kind:'unverified'|'unavailable'|'unknown'}|{kind:'paid',fulfillment:'queued'|'released',orderRef:string,totalCents:number}|{kind:'expired'|'confirming',orderRef:string,totalCents:number}}
 */
export function orderStatusView({orderId,sessionId,row,lookupFailed}){
 if(!orderId)return {kind:'unverified'};
 if(lookupFailed)return {kind:'unavailable'};
 if(!row||row.id!==orderId)return {kind:'unknown'};
 if(sessionId&&row.stripe_session_id!==sessionId)return {kind:'unknown'};
 const base={orderRef:String(row.id).slice(0,8).toUpperCase(),totalCents:row.total_cents??row.subtotal_cents};
 if(row.status==='paid')return {...base,kind:'paid',fulfillment:row.fulfillment_processed_at?'released':'queued'};
 if(row.status==='expired')return {...base,kind:'expired'};
 return {...base,kind:'confirming'};
}
