export type BookingGroup = "current" | "upcoming" | "past";

const ON_STAGE = new Set([
  "arrived",
  "arrival_confirmed",
  "performing",
  "finished",
  "venue_verified",
  "in_progress",
  "job_started",
]);
const DONE = new Set(["completed", "cancelled", "declined", "expired"]);
const NEEDS_ACTION = new Set(["rejected", "artist_unavailable"]);

/** Normalize API booking rows (camelCase or snake_case) for the patron ledger. */
export function normalizePatronBooking(raw: any) {
  const artist = raw?.artist ?? {};
  const paymentStatus = String(
    raw?.paymentStatus ?? raw?.payment_status ?? "unpaid",
  ).toLowerCase();
  const workflow_stage = String(raw?.status ?? raw?.workflow_stage ?? "pending");
  const review = raw?.review ?? null;
  const reviewRating = review ? Number(review.rating ?? 0) : 0;
  let display_status = paymentStatus === "paid" ? workflow_stage : "payment_pending";
  let display_status_label =
    paymentStatus === "paid"
      ? workflow_stage.replaceAll("_", " ")
      : "payment pending";
  if (paymentStatus === "paid" && workflow_stage === "artist_unavailable") {
    display_status_label = "artist unavailable · choose again";
  }
  if (paymentStatus === "paid" && workflow_stage === "rejected") {
    display_status_label = "declined · choose again or refund";
  }
  if (paymentStatus === "paid" && workflow_stage === "cancelled") {
    display_status_label = "cancelled · refunded";
  }
  if (paymentStatus === "paid" && workflow_stage === "completed") {
    if (review) {
      display_status = "completed";
      display_status_label = `rated ${reviewRating}/5`;
    } else {
      display_status = "payment_pending";
      display_status_label = "review pending";
    }
  }
  const rawAmount = Number(raw?.amountInr ?? raw?.amount_inr ?? 0);
  const platformFeeInr = Number(
    raw?.platformFeeInr ?? raw?.platform_fee_inr ?? 0,
  );
  const chargeTotal = rawAmount + platformFeeInr;
  const storedPaid = Number(raw?.totalPaidInr ?? raw?.total_paid_inr ?? 0);
  const refundStatus = String(raw?.refundStatus ?? raw?.refund_status ?? "none");
  // Prefer stored total when valid; correct legacy rows that stored artist amount only.
  let totalPaidInr =
    storedPaid > 0
      ? storedPaid
      : Number(raw?.customerPaysInr ?? raw?.customer_pays_inr ?? 0) > 0
        ? Number(raw?.customerPaysInr ?? raw?.customer_pays_inr ?? 0)
        : chargeTotal;
  if (
    refundStatus === "none" &&
    platformFeeInr > 0 &&
    totalPaidInr === rawAmount
  ) {
    totalPaidInr = chargeTotal;
  }
  if (refundStatus === "partial_refunded" && platformFeeInr > 0 && storedPaid === rawAmount) {
    totalPaidInr = chargeTotal;
  }
  const effectiveAmount = refundStatus === "refunded" ? 0 : totalPaidInr;

  return {
    id: String(raw?.id ?? ""),
    artist_name:
      artist.stageName ||
      artist.stage_name ||
      raw?.artist_name ||
      raw?.artistName ||
      "Artist",
    artist_photo: artist.photoUrl || artist.photo_url || raw?.artist_photo || "",
    event_date: String(raw?.eventDate ?? raw?.event_date ?? "").slice(0, 10),
    slot: String(raw?.slot ?? raw?.day ?? ""),
    address: String(raw?.address ?? ""),
    amount_inr: effectiveAmount,
    total_paid_inr: totalPaidInr,
    platform_fee_inr: platformFeeInr,
    refund_status: refundStatus,
    refund_amount_inr: Number(raw?.refundAmountInr ?? raw?.refund_amount_inr ?? 0),
    workflow_stage,
    payment_status: paymentStatus,
    review_rating: review ? reviewRating : null,
    has_review: Boolean(review),
    display_status,
    display_status_label,
    note: raw?.note ?? null,
    guests: raw?.guests ?? null,
  };
}

/**
 * Current = pending invitations + same-day / live work.
 * Past = finished or cancelled / old dates.
 * Else upcoming.
 */
export function bookingGroup(
  b: { event_date?: string; eventDate?: string; workflow_stage?: string; status?: string },
  today: string,
): BookingGroup {
  const stage = String(b.workflow_stage ?? b.status ?? "");
  const date = String(b.event_date ?? b.eventDate ?? "").slice(0, 10);
  if (DONE.has(stage)) return "past";
  // Self-serve / pending invitations stay Current until resolved.
  if (stage === "pending" || NEEDS_ACTION.has(stage)) return "current";
  if (ON_STAGE.has(stage) || (date && date === today)) return "current";
  if (date && date < today) return "past";
  return "upcoming";
}
