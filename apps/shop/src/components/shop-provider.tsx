'use client';
import {createContext,useContext,useEffect,useState,ReactNode} from 'react';
import {products,variants} from '@/lib/catalog';
import {normalizeCart,MAX_QUANTITY} from '@/lib/cart-core.mjs';
type Line={variantId:string;quantity:number};
type State={lines:Line[];ready:boolean;add:(id:string,n?:number)=>void;setQuantity:(id:string,n:number)=>void;clear:()=>void;announcement:string};
const Context=createContext<State|null>(null);
const allowed=new Set(variants.map(v=>v.id));
export function ShopProvider({children}:{children:ReactNode}){
 const [lines,setLines]=useState<Line[]>([]);const [ready,setReady]=useState(false);const [announcement,setAnnouncement]=useState('');
 useEffect(()=>{try{setLines(normalizeCart(JSON.parse(localStorage.getItem('aivo-cart-v1')||'[]'),allowed));}catch{}setReady(true);},[]);
 useEffect(()=>{if(ready){try{localStorage.setItem('aivo-cart-v1',JSON.stringify(lines));}catch{}}},[lines,ready]);
 const add=(variantId:string,n=1)=>{setLines(old=>normalizeCart([...old,{variantId,quantity:n}],allowed));const variant=variants.find(v=>v.id===variantId);setAnnouncement(`${products.find(p=>p.id===variant?.productId)?.name||'Item'} added to your bag.`);};
 const setQuantity=(id:string,n:number)=>setLines(old=>n<=0?old.filter(l=>l.variantId!==id):old.map(l=>l.variantId===id?{...l,quantity:Math.min(MAX_QUANTITY,n)}:l));
 return <Context.Provider value={{lines,ready,add,setQuantity,clear:()=>setLines([]),announcement}}>{children}<span className="sr-only" role="status" aria-live="polite">{announcement}</span></Context.Provider>;
}
export function useShop(){const c=useContext(Context);if(!c)throw new Error('ShopProvider missing');return c;}
