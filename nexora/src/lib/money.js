const wholeNumberPattern = /^\d+$/;

export function parsePositiveWholeNumber(value, label) {
  const text = String(value).trim();
  if (!wholeNumberPattern.test(text)) {
    throw new Error(`${label} must be a whole number with no decimals.`);
  }

  const number = Number(text);
  if (!Number.isSafeInteger(number) || number <= 0) {
    throw new Error(`${label} must be greater than zero.`);
  }
  return number;
}

export function parseNonNegativeWholeNumber(value, label) {
  const text = String(value).trim();
  if (!wholeNumberPattern.test(text)) {
    throw new Error(`${label} must be a whole number with no decimals.`);
  }

  const number = Number(text);
  if (!Number.isSafeInteger(number) || number < 0) {
    throw new Error(`${label} cannot be negative.`);
  }
  return number;
}

export function formatRwf(value) {
  return `${new Intl.NumberFormat("en-RW", {
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)} RWF`;
}

export function formatProductName(product) {
  return [product.category, product.size, product.density, product.variant]
    .filter(Boolean)
    .join(" · ");
}
