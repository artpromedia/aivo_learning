import postgres from 'postgres';
import {products,variants,palettes} from '../src/lib/catalog.ts';
const databaseUrl=process.env.SHOP_DATABASE_URL||process.env.DATABASE_URL;
if(!databaseUrl)throw new Error('SHOP_DATABASE_URL or DATABASE_URL is required.');
const sql=postgres(databaseUrl,{max:1,ssl:process.env.PGSSLMODE==='disable'?false:'require'});
try{await sql.begin(async tx=>{for(const v of variants){const p=products.find(p=>p.id===v.productId);await tx`INSERT INTO shop_variants (id,name,price_cents,stock,enabled) VALUES (${v.id},${`${p.name} / ${palettes[v.color].name} / ${v.size}`},${v.price},0,false) ON CONFLICT (id) DO NOTHING`;}});console.log(`Seeded up to ${variants.length} catalogue variants, all new rows disabled with zero stock. Existing stock, prices, and enablement were preserved.`);}finally{await sql.end();}
