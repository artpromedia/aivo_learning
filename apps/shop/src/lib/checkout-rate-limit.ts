import Redis from 'ioredis';
import {createHash} from 'node:crypto';
import {CheckoutError} from './checkout-guards.mjs';
let redis:Redis|undefined;
let connecting:Promise<unknown>|undefined;
// Atomic fixed window, shared across app replicas. Redis errors fail closed.
const script=`local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return {n,redis.call('PTTL',KEYS[1])}`;
export async function limitCheckout(ip:string){
 if(!process.env.REDIS_URL||!process.env.RATE_LIMIT_SALT)throw new CheckoutError('Checkout is temporarily unavailable. Your bag is saved.',503);
 let client:Redis|undefined;
 try{
  if(!redis){redis=new Redis(process.env.REDIS_URL,{lazyConnect:true,enableOfflineQueue:false,maxRetriesPerRequest:1,connectTimeout:4000,retryStrategy:()=>null});redis.on('error',()=>{});connecting=redis.connect();}
  client=redis;await connecting;
  if(redis.status!=='ready')throw new Error('Limiter unavailable');
  const hash=createHash('sha256').update(`${process.env.RATE_LIMIT_SALT}:${ip}`).digest('hex');
  const [attempts]=await redis.eval(script,1,`aivo:shop:checkout:${hash}`,'60000') as [number,number];
  if(attempts>5)throw new CheckoutError('Please wait a minute before trying checkout again.',429);
 }catch(e){if(e instanceof CheckoutError)throw e;client?.disconnect();if(redis===client){redis=undefined;connecting=undefined;}throw new CheckoutError('Checkout is temporarily unavailable. Your bag is saved.',503);}
}
