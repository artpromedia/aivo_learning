import { connection } from 'next/server';
import { checkoutEnabled } from './commerce';

// The server reads the deployed checkout configuration, never a public flag.
export async function storeIsOpen() {
  if (process.env.AIVO_STATIC_PREVIEW === '1') return false;
  await connection();
  return checkoutEnabled();
}
