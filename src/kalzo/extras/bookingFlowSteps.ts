/** Product booking journey — matches the House of Kalzo 6-step promise. */
export const BOOKING_FLOW_STEPS = [
  { key: "paid", label: "Book & pay", badge: "Protected payment" },
  { key: "accepted", label: "Artist accepts", badge: "Request sent" },
  { key: "arrived", label: "Arrives · OTP", badge: "Arrival OTP" },
  { key: "performing", label: "Live check-in", badge: "Proof saved" },
  { key: "finished", label: "Show ends · OTP", badge: "Closing OTP" },
  { key: "completed", label: "Payment released", badge: "Within 48 hrs" },
] as const;

/** Map live booking status onto the 6-step progress index (0–5). */
export function bookingFlowIndex(status: string, paymentStatus: string): number {
  if (paymentStatus !== "paid") return 0;
  switch (status) {
    case "pending":
      return 0;
    case "accepted":
      return 1;
    case "arrived":
    case "arrival_confirmed":
      return 2;
    case "performing":
    case "job_started":
      return 3;
    case "finished":
      return 4;
    case "completed":
      return 5;
    case "rejected":
    case "artist_unavailable":
    case "cancelled":
      return -1;
    default:
      return 0;
  }
}

export function statusDisplayLabel(status: string): string {
  const map: Record<string, string> = {
    pending: "awaiting artist",
    accepted: "accepted",
    rejected: "artist declined",
    artist_unavailable: "artist unavailable",
    cancelled: "cancelled · refunded",
    arrived: "arrived · share OTP",
    arrival_confirmed: "arrival confirmed",
    performing: "live performance",
    job_started: "live performance",
    finished: "finished · closing OTP",
    completed: "completed",
  };
  return map[status] ?? status.replace(/_/g, " ");
}
