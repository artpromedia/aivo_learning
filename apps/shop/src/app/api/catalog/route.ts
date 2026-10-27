import {NextResponse} from 'next/server';
import {products,variants,currency} from '@/lib/catalog';
export const dynamic='force-static';
export function GET(){return NextResponse.json({version:2,currency,checkoutEnabled:false,products,variants,notice:'Review catalogue. Live availability is validated by the checkout service.'});}
