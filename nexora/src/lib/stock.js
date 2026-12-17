const nonMattressCategory = /\b(topper|other|pillow|cushion|sponge|flake)\b/i;

export const LOW_STOCK_THRESHOLD = 3;

export function isMattressProduct(product) {
  return !nonMattressCategory.test(product.category || "");
}
