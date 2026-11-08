'use client';
import {useEffect,useState} from 'react';
/**
 * B13 — renders the VERIFIED order status from /api/order-status. The
 * `session_id` in the URL is only an identifier: the server binds it to the
 * persisted order record and the Stripe session before anything is shown,
 * so this component never claims payment completed on its own.
 */
type View={orderRef:string;status:'paid'|'payment_received_pending_confirmation'|'pending'|'expired';paidConfirmed:boolean;totalCents?:number;currency?:string;updatedAt:string|null};
type State={kind:'idle'}|{kind:'checking'}|{kind:'ready';view:View}|{kind:'error';code:string;message:string};
const COPY:Record<View['status'],{title:string;body:string}>={
 paid:{title:'Payment confirmed.',body:'Your order is recorded and paid. A receipt has been sent to the email address entered at checkout.'},
 payment_received_pending_confirmation:{title:'Payment received — confirming your order.',body:'Stripe reports the payment, and our order record is being updated. Refresh in a moment; do not pay again.'},
 pending:{title:'Payment not completed yet.',body:'No payment has been recorded for this order. If you closed checkout, you can return to your bag and try again.'},
 expired:{title:'This checkout expired.',body:'The payment window closed before a payment was recorded. Nothing was charged for this order reference.'},
};
export function OrderStatusLookup(){
 const [state,setState]=useState<State>({kind:'idle'});
 useEffect(()=>{
  const id=new URLSearchParams(window.location.search).get('session_id');
  if(!id){setState({kind:'idle'});return;}
  let cancelled=false;setState({kind:'checking'});
  fetch(`/api/order-status/?session_id=${encodeURIComponent(id)}`,{headers:{accept:'application/json'}}).then(async r=>{
   const type=r.headers.get('content-type')||'';const data=type.includes('application/json')?await r.json():null;
   if(cancelled)return;
   if(!r.ok||!data||data.status!=='success'){setState({kind:'error',code:data?.error?.code||`HTTP_${r.status}`,message:data?.error?.message||'Order status is unavailable right now.'});return;}
   setState({kind:'ready',view:data.data as View});
  }).catch(()=>{if(!cancelled)setState({kind:'error',code:'NETWORK',message:'Order status could not be reached. Check your connection and refresh.'});});
  return()=>{cancelled=true;};
 },[]);
 if(state.kind==='idle')return null;
 if(state.kind==='checking')return <p className="form-message" role="status" data-testid="order-status-checking">Checking your order with our payment record…</p>;
 if(state.kind==='error')return <div className="form-message" role="alert" data-testid="order-status-error" data-code={state.code}><strong>{state.code==='ORDER_NOT_FOUND'?'We could not find an order for this reference.':'Order status is unavailable right now.'}</strong><p>{state.message}</p></div>;
 const copy=COPY[state.view.status];
 return <div className="order-summary" role="status" data-testid="order-status" data-status={state.view.status}><span className="eyebrow">Order {state.view.orderRef}</span><h2>{copy.title}</h2><p>{copy.body}</p>{state.view.paidConfirmed&&typeof state.view.totalCents==='number'?<div><span>Total paid</span><strong>{(state.view.totalCents/100).toLocaleString('en-US',{style:'currency',currency:(state.view.currency||'usd').toUpperCase()})}</strong></div>:null}</div>;
}
