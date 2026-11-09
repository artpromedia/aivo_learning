import {resolvePlatformCommerceConfig} from '../src/lib/platform-contract.mjs';
const vars=['SHOP_APP_URL','SHOP_DATABASE_URL','STRIPE_SECRET_KEY','SHOP_STRIPE_WEBHOOK_SECRET','SHOP_STRIPE_SHIPPING_RATE_ID','REDIS_URL','RATE_LIMIT_SALT','TRUSTED_CLIENT_IP_HEADER'];
console.log('Aivo Shop configuration presence (values are never printed):');
for(const name of vars)console.log(`${name}: ${process.env[name]?'present':'absent'}${name==='SHOP_DATABASE_URL'&&process.env.DATABASE_URL?' (DATABASE_URL fallback present)':''}`);
if(process.env.AIVO_COMMERCE_LIVE!=='true'){console.log('Review mode: payment capture is disabled.');process.exit(0);}
try{resolvePlatformCommerceConfig(process.env);console.log('Live configuration shape passed; connectivity, Stripe prices, inventory, and fulfilment still need deployment tests.');}catch(e){console.error(e.message);process.exit(1);}
