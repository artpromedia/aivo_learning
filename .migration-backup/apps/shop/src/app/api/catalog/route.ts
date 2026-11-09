import {NextResponse} from 'next/server';
import {products,variants,currency} from '@/lib/catalog';
import {liveConfig} from '@/lib/commerce';
export const dynamic='force-dynamic';
function checkoutEnabled(){try{liveConfig();return true;}catch{return false;}}
export function GET(){return NextResponse.json({version:2,currency,checkoutEnabled:checkoutEnabled(),products,variants,notice:'Review catalogue. Live availability is validated by the checkout service.'});}
