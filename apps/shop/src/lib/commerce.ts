import postgres from 'postgres';
import Stripe from 'stripe';
import {randomUUID} from 'node:crypto';
import {resolvePlatformCommerceConfig} from './platform-contract.mjs';
export {limitCheckout} from './checkout-rate-limit';
import {CheckoutError} from './checkout-guards.mjs';
type VariantRow={id:string;name:string;price_cents:number;stripe_price_id:string;stock:number;enabled:boolean};
let database:ReturnType<typeof postgres>|undefined;
export function db(){const url=process.env.SHOP_DATABASE_URL||process.env.DATABASE_URL;if(!url)throw new CheckoutError('Checkout is not open yet. Your bag is saved.',503);return database??=postgres(url,{max:5,prepare:false,ssl:process.env.PGSSLMODE==='disable'?false:'require'});}
export function liveConfig(){return resolvePlatformCommerceConfig(process.env);}
export function checkoutEnabled() {
  try {
    liveConfig();
    return true;
  } catch (error) {
    if (error instanceof CheckoutError) return false;
    throw error;
  }
}
export function stripe(){if(!process.env.STRIPE_SECRET_KEY)throw new CheckoutError('Checkout is not configured.',503);return new Stripe(process.env.STRIPE_SECRET_KEY,{maxNetworkRetries:2});}
export async function reserveOrder(items:{variantId:string;quantity:number}[]){
 const sql=db();const id=randomUUID();
 return sql.begin(async tx=>{
  const selected:(VariantRow & {quantity:number})[]=[];let subtotal=0;
  for(const item of items){
   const [v]=await tx<VariantRow[]>`SELECT * FROM shop_variants WHERE id=${item.variantId} FOR UPDATE`;
   if(!v||!v.enabled||!v.stripe_price_id)throw new CheckoutError('One of the selected product options is not available yet.',409);
   if(v.stock<item.quantity)throw new CheckoutError(`There is not enough stock for ${v.name}. Please change the quantity.`,409);
   await tx`UPDATE shop_variants SET stock=stock-${item.quantity} WHERE id=${item.variantId}`;
   subtotal+=v.price_cents*item.quantity;selected.push({...v,quantity:item.quantity});
  }
  await tx`INSERT INTO shop_orders (id,status,subtotal_cents,currency) VALUES (${id},'pending',${subtotal},'usd')`;
  for(const v of selected)await tx`INSERT INTO shop_order_items (order_id,variant_id,quantity,unit_price_cents,name) VALUES (${id},${v.id},${v.quantity},${v.price_cents},${v.name})`;
  return {id,subtotal,selected};
 });
}
export async function releaseOrder(id:string){const sql=db();await sql.begin(async tx=>{
 const [order]=await tx`SELECT status FROM shop_orders WHERE id=${id} FOR UPDATE`;if(!order||order.status!=='pending')return;
 const items=await tx`SELECT variant_id,quantity FROM shop_order_items WHERE order_id=${id} ORDER BY variant_id`;
 for(const l of items)await tx`UPDATE shop_variants SET stock=stock+${l.quantity} WHERE id=${l.variant_id}`;
 await tx`UPDATE shop_orders SET status='expired',updated_at=now() WHERE id=${id}`;
});}
