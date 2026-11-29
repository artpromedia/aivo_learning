'use client';
import Link from 'next/link';
import {useState} from 'react';
import {products,variants,palettes,money} from '@/lib/catalog';
import {cartSubtotal} from '@/lib/cart-core.mjs';
import {useShop} from './shop-provider';
import {ProductArt} from './product-card';
import {productHref} from '@/lib/product-media';
import {Icon} from './icons';
export function Cart({checkout=false,checkoutAvailable=false}:{checkout?:boolean;checkoutAvailable?:boolean}){const {lines,ready,setQuantity}=useShop();const [error,setError]=useState('');const [busy,setBusy]=useState(false);const total=cartSubtotal(lines,(id:string)=>variants.find(v=>v.id===id)?.price||0);
 async function beginCheckout(){setBusy(true);setError('');try{const r=await fetch('/api/checkout/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:lines})});const type=r.headers.get('content-type')||'';if(!type.includes('application/json'))throw new Error('Checkout is temporarily unavailable. Your bag is saved for later.');const data=await r.json();if(!r.ok)throw new Error(data.error?.message||'Checkout could not be started. Please try again.');const url=new URL(data.data?.checkoutUrl);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Checkout returned an invalid destination.');window.location.assign(url.toString());}catch(e){setError(e instanceof Error?e.message:'Unable to start checkout.');setBusy(false);}}
 if(!ready)return <div className="empty-state" role="status">Loading your bag…</div>;
 if(!lines.length)return <div className="empty-state"><span className="empty-icon"><Icon name="bag" width="40" height="40"/></span><h1>A little room for possibility.</h1><p>Your bag is waiting for their next favourite thing.</p><Link className="button" href="/#collection">Explore the collection <Icon name="arrow"/></Link></div>;
  return <><div className="page-heading"><span className="eyebrow">{checkout?'ONE MORE LITTLE STEP':'Your Aivo collection'}</span><h1>{checkout?'Review your bag.':'Good things in the bag.'}</h1><p>{checkout?'Review the items in your bag.':`${lines.reduce((s,l)=>s+l.quantity,0)} little possibilities, ready to explore.`}</p></div><div className="cart-layout"><div className="cart-lines">{lines.map(l=>{const v=variants.find(v=>v.id===l.variantId)!;const p=products.find(p=>p.id===v.productId)!;return <article className="cart-line" key={l.variantId}><Link href={productHref(p.slug,v.color)} className="cart-image"><ProductArt product={p} color={v.color}/></Link><div className="cart-line-details"><span className="eyebrow small">{p.category}</span><h2><Link href={productHref(p.slug,v.color)}>{p.name}</Link></h2><p>{palettes[v.color].name}{v.size!=='Standard'?` / ${v.size}`:''}</p><div className="line-controls"><div className="quantity"><button aria-label={`Decrease ${p.name} quantity`} onClick={()=>setQuantity(l.variantId,l.quantity-1)}><Icon name="minus" width="14"/></button><span>{l.quantity}</span><button aria-label={`Increase ${p.name} quantity`} disabled={l.quantity>=10} onClick={()=>setQuantity(l.variantId,l.quantity+1)}><Icon name="plus" width="14"/></button></div><button className="remove-button" onClick={()=>setQuantity(l.variantId,0)}>Remove</button></div></div><strong>{money(p.price*l.quantity)}</strong></article>})}<Link className="text-link continue" href="/#collection">← Keep exploring</Link></div><aside className="order-summary"><span className="eyebrow">A LITTLE LOOK AT YOUR ORDER</span><h2>Order summary</h2><div><span>Subtotal</span><strong>{money(total)}</strong></div><div><span>Delivery</span><span>At checkout</span></div><div><span>Taxes</span><span>At checkout</span></div><div className="subtotal"><strong>Subtotal · USD</strong><strong>{money(total)}</strong></div>{checkout && checkoutAvailable && (
      <>
        <p>Stripe shows delivery charges and taxes before payment.</p>
        <button className="button full-width" onClick={beginCheckout} disabled={busy}>
          {busy ? 'Opening checkout…' : 'Continue to secure checkout'} <Icon name="lock" width="18"/>
        </button>
      </>
    )}
    {checkout && !checkoutAvailable && <p role="status">Checkout is currently closed. Your bag is saved for later.</p>}
    {!checkout && <Link className="button full-width" href="/checkout/">Review bag <Icon name="arrow"/></Link>}{error&&<p className="form-message" role="alert">{error}</p>}<p className="review-checkout">Saving items in your bag does not reserve stock until payment is confirmed.</p><div className="checkout-policy-links"><Link href="/policies/delivery/">Delivery</Link><Link href="/policies/returns/">Returns & refunds</Link><Link href="/policies/terms/">Store terms</Link></div></aside></div></>;
}
