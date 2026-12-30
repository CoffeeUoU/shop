export function formatPrice(cents: number, currencySymbol = "¥"): string {
  const yuan = (cents / 100).toFixed(2);
  return `${currencySymbol}${yuan}`;
}
