export class CheckoutError extends Error {
 constructor(message,status=400){super(message);this.status=status;}
}
export function parseCheckoutItems(body,allowedIds){
 if(!body||!Array.isArray(body.items)||body.items.length===0||body.items.length>50)throw new CheckoutError('Choose between 1 and 50 items.');
 const map=new Map();
 for(const item of body.items){
  if(!item||typeof item.variantId!=='string'||!allowedIds.has(item.variantId))throw new CheckoutError('One of the selected products is unavailable.');
  if(!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>10)throw new CheckoutError('Choose a quantity between 1 and 10.');
  const q=(map.get(item.variantId)||0)+item.quantity;
  if(q>10)throw new CheckoutError('The maximum quantity per option is 10.');
  map.set(item.variantId,q);
 }
 return [...map].sort(([a],[b])=>a.localeCompare(b)).map(([variantId,quantity])=>({variantId,quantity}));
}
export function assertStoreOrigin(requestOrigin,storeOrigin){
 let actual,expected;
 try{actual=new URL(requestOrigin);expected=new URL(storeOrigin);}catch{throw new CheckoutError('Invalid checkout origin.',403);}
 if(actual.origin!==expected.origin||expected.protocol!=='https:')throw new CheckoutError('Checkout must start from the Aivo shop.',403);
}
export function validatePaidSession(session,order){
 if(session.payment_status!=='paid'||session.mode!=='payment'||session.currency!=='usd')throw new CheckoutError('The payment is not confirmed.',409);
 if(session.amount_subtotal!==order.subtotal_cents)throw new CheckoutError('Payment amount does not match the order.',409);
 if(order.stripe_session_id&&order.stripe_session_id!==session.id)throw new CheckoutError('The checkout session does not match the order.',409);
}
