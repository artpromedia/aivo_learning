export const MAX_QUANTITY = 10;
export function normalizeCart(input, allowedIds) {
 if (!Array.isArray(input)) return [];
 const found = new Map();
 for (const item of input.slice(0,100)) {
  if (!item || typeof item.variantId !== 'string' || !allowedIds.has(item.variantId) || !Number.isInteger(item.quantity) || item.quantity < 1) continue;
  found.set(item.variantId,Math.min(MAX_QUANTITY,(found.get(item.variantId)||0)+item.quantity));
 }
 return [...found].map(([variantId,quantity]) => ({variantId,quantity}));
}
export function cartSubtotal(lines, priceFor) {
 return lines.reduce((sum,line) => sum + priceFor(line.variantId)*line.quantity,0);
}
