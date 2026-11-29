// Kalzo service fee charged to the customer on top of performance + travel + stay.
export function serviceFee(orderAmountInr: number): number {
  if (!Number.isFinite(orderAmountInr) || orderAmountInr < 1) return 0;
  if (orderAmountInr <= 2499) return 99;
  if (orderAmountInr <= 4999) return 199;
  if (orderAmountInr <= 7499) return 299;
  return 500;
}
export const FEE_TIERS = [
  { label: "₹1 – ₹2,499", fee: 99, max: 2499 },
  { label: "₹2,500 – ₹4,999", fee: 199, max: 4999 },
  { label: "₹5,000 – ₹7,499", fee: 299, max: 7499 },
  { label: "₹7,500 and above", fee: 500, max: Infinity },
];
export const ADVANCE_SHARE = 0.25;
export function bookingMoney(subtotal: number, _rate?: number) {
  const fee = serviceFee(subtotal);
  const advance = Math.round(subtotal * ADVANCE_SHARE);
  return {
    fee,
    patronPays: subtotal + fee,
    /** Artist receives full subtotal (fee is customer-only). */
    net: subtotal,
    advance,
    balance: subtotal - advance,
    kalzoKeeps: fee,
  };
}
