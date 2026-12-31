/** Keep digits only, so "₹5,000" and "5000" both become "5000". */
export function cleanPrice(text: string): string {
  return text.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 7);
}

/** True when both ends are filled in and the maximum is below the minimum. */
export function isRangeReversed(min: string, max: string): boolean {
  return min !== "" && max !== "" && Number(max) < Number(min);
}

/** An empty end means "no limit". A reversed range is ignored until it is corrected. */
export function inPriceRange(price: number, min: string, max: string): boolean {
  if (isRangeReversed(min, max)) return true;
  return (min === "" || price >= Number(min)) && (max === "" || price <= Number(max));
}
