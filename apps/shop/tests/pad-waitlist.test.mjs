import test from 'node:test';
import assert from 'node:assert/strict';
import { products, variants } from '../src/lib/catalog.ts';
import { normalizeCart } from '../src/lib/cart-core.mjs';
import { parseCheckoutItems } from '../src/lib/checkout-guards.mjs';

test('Pad waitlist has no retail offer, including for a saved bag or direct checkout', () => {
  const allowed = new Set(variants.map((variant) => variant.id));
  const previousPad = { variantId: 'pad:0:Standard', quantity: 1 };
  const stocked = { variantId: variants.find((variant) => variant.productId === 'vest').id, quantity: 1 };
  assert.equal(products.some((product) => product.slug === 'aivo-pad'), false);
  assert.equal(variants.some((variant) => variant.productId === 'pad'), false);
  assert.deepEqual(normalizeCart([previousPad, stocked], allowed), [stocked]);
  assert.throws(() => parseCheckoutItems({ items: [previousPad] }, allowed), /unavailable/);
  assert.deepEqual(parseCheckoutItems({ items: [stocked] }, allowed), [stocked]);
});
