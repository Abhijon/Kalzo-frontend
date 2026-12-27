import { Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { CalendarDays, Info, MapPin, NotebookPen, Users } from "lucide-react";
import { api, unwrapData } from "@/lib/api";
import flourishTop from "@/assets/invitation-flourish-top.png.asset.json";
import flourishBottom from "@/assets/invitation-flourish-bottom.png.asset.json";
import { BookingCodeCard } from "./BookingCodeCard";
import { BookingFlowStepper } from "./BookingFlowStepper";
import { statusDisplayLabel } from "./bookingFlowSteps";
import "./artist/invitation-card.css";
import "./booking-flow.css";

const FLOURISH_TOP = `https://kalzo.in${flourishTop.url}`;
const FLOURISH_BOTTOM = `https://kalzo.in${flourishBottom.url}`;

export type BookingReview = {
  id: string;
  rating: number;
  body: string;
  tags: string[];
  createdAt: string;
  /** Backend: true while the 15-day edit window is open. */
  canEdit: boolean;
  editDeadlineAt: string | null;
};

/** Edit button shows only while the backend allows it and the deadline hasn't passed on this open page. */
export function reviewIsEditable(r: BookingReview | null | undefined): boolean {
  if (!r || !r.canEdit) return false;
  if (!r.editDeadlineAt) return true;
  const deadline = Date.parse(r.editDeadlineAt);
  return Number.isNaN(deadline) || Date.now() < deadline;
}

export type BookingDto = {
  id: string;
  eventDate: string;
  day?: string;
  address: string;
  guests: string | null;
  note: string | null;
  amountInr: number;
  platformFeeInr?: number;
  customerPaysInr?: number;
  totalPaidInr?: number;
  status: string;
  paymentStatus: string;
  reassignmentCount?: number;
  refundStatus?: string;
  refundAmountInr?: number;
  refundRazorpayId?: string | null;
  refundProcessedAt?: string | null;
  refundError?: string | null;
  codeReveal?: "none" | "arrival" | "closing";
  arrivalCode?: string | null;
  closingCode?: string | null;
  payoutStatus?: string;
  hasVenueVideo?: boolean;
  review: BookingReview | null;
  artist?: { stageName?: string | null; photoUrl?: string | null };
  customer?: {
    fullName?: string | null;
    email?: string | null;
    mobileNumber?: string | null;
    phone?: string | null;
  };
};

/** Normalize GET /bookings/:id so camelCase / snake_case customer fields are usable. */
export function normalizeBookingDetail(raw: any): BookingDto | null {
  if (!raw || typeof raw !== "object") return null;
  const customer = raw.customer ?? {};
  const artist = raw.artist ?? {};
  return {
    id: String(raw.id ?? ""),
    eventDate: String(raw.eventDate ?? raw.event_date ?? ""),
    day: raw.day ?? undefined,
    address: String(raw.address ?? ""),
    guests: raw.guests ?? null,
    note: raw.note ?? null,
    amountInr: Number(raw.amountInr ?? raw.amount_inr ?? 0),
    platformFeeInr: Number(raw.platformFeeInr ?? raw.platform_fee_inr ?? 0),
    customerPaysInr: (() => {
      const amount = Number(raw.amountInr ?? raw.amount_inr ?? 0);
      const fee = Number(raw.platformFeeInr ?? raw.platform_fee_inr ?? 0);
      const charge = amount + fee;
      const rawPays = Number(raw.customerPaysInr ?? raw.customer_pays_inr ?? 0);
      // Never trust a patron-charge that equals artist amount when fee exists.
      if (fee > 0 && rawPays > 0 && rawPays === amount) return charge;
      return rawPays > 0 ? rawPays : charge;
    })(),
    totalPaidInr: (() => {
      const amount = Number(raw.amountInr ?? raw.amount_inr ?? 0);
      const fee = Number(raw.platformFeeInr ?? raw.platform_fee_inr ?? 0);
      const charge = amount + fee;
      const refundStatus = String(raw.refundStatus ?? raw.refund_status ?? "none");
      const rawPaid = Number(
        raw.totalPaidInr ??
          raw.total_paid_inr ??
          raw.customerPaysInr ??
          raw.customer_pays_inr ??
          0,
      );
      if (refundStatus === "refunded") return 0;
      if (refundStatus === "partial_refunded" && rawPaid > 0) {
        // Still correct legacy partial rows that omitted fee.
        if (fee > 0 && rawPaid === amount) return charge;
        return rawPaid;
      }
      if (fee > 0 && rawPaid > 0 && rawPaid === amount) return charge;
      if (rawPaid > charge) return rawPaid;
      return charge;
    })(),
    status: String(raw.status ?? "pending"),
    paymentStatus: String(raw.paymentStatus ?? raw.payment_status ?? "unpaid").toLowerCase(),
    reassignmentCount: Number(raw.reassignmentCount ?? raw.reassignment_count ?? 0),
    refundStatus: String(raw.refundStatus ?? raw.refund_status ?? "none"),
    refundAmountInr: Number(raw.refundAmountInr ?? raw.refund_amount_inr ?? 0),
    refundRazorpayId: raw.refundRazorpayId ?? raw.refund_razorpay_id ?? null,
    refundProcessedAt: raw.refundProcessedAt ?? raw.refund_processed_at ?? null,
    refundError: raw.refundError ?? raw.refund_error ?? null,
    codeReveal:
      raw.codeReveal === "arrival" || raw.codeReveal === "closing" ? raw.codeReveal : "none",
    arrivalCode: raw.arrivalCode ?? raw.arrival_code ?? null,
    closingCode: raw.closingCode ?? raw.closing_code ?? null,
    payoutStatus: raw.payoutStatus ?? raw.payout_status ?? "not_applicable",
    hasVenueVideo: Boolean(raw.hasVenueVideo ?? raw.has_venue_video),
    review: raw.review
      ? {
          id: String(raw.review.id ?? ""),
          rating: Number(raw.review.rating ?? 0),
          body: String(raw.review.body ?? ""),
          tags: Array.isArray(raw.review.tags)
            ? raw.review.tags.map((t: unknown) => String(t)).filter(Boolean)
            : [],
          createdAt: String(raw.review.createdAt ?? raw.review.created_at ?? ""),
          canEdit: Boolean(raw.review.canEdit ?? raw.review.can_edit),
          editDeadlineAt:
            raw.review.editDeadlineAt ?? raw.review.edit_deadline_at
              ? String(raw.review.editDeadlineAt ?? raw.review.edit_deadline_at)
              : null,
        }
      : null,
    artist: {
      stageName: artist.stageName ?? artist.stage_name ?? null,
      photoUrl: artist.photoUrl ?? artist.photo_url ?? null,
    },
    customer: {
      fullName: customer.fullName ?? customer.full_name ?? null,
      email: customer.email ?? null,
      mobileNumber:
        customer.mobileNumber ??
        customer.mobile_number ??
        customer.phone ??
        null,
      phone: customer.phone ?? customer.mobileNumber ?? customer.mobile_number ?? null,
    },
  };
}

const PATRON_NOTES: Record<string, string> = {
  payment_pending: "Payment is pending. Complete payment to send this invitation to the artist.",
  pending:
    "Waiting for the artist to accept your request. Your payment stays protected — switch artists or claim a full refund anytime below.",
  accepted: "Your artist accepted. On the day, they will confirm arrival and ask for your OTP.",
  rejected:
    "This artist declined. Your payment stays secured — pick another artist or take an instant full refund below.",
  artist_unavailable:
    "Another patron was accepted for this date. Your payment stays secured — pick another artist or take an instant full refund below.",
  cancelled: "This booking was cancelled. If a refund was issued, banks typically credit within 5–7 working days.",
  arrived: "Your artist has arrived. Share the arrival OTP below so they can check in.",
  arrival_confirmed: "Arrival confirmed. The artist is recording a short venue check-in video.",
  performing: "The performance is underway. Keep this screen ready for the closing OTP.",
  job_started: "The performance is underway. Keep this screen ready for the closing OTP.",
  finished: "The show has ended. Share the closing OTP below to confirm completion.",
  completed: "Show complete. Thank you for booking with Kalzo!",
};

const ARTIST_NOTES: Record<string, string> = {
  pending: "A patron has requested this booking. Review the details, then accept or reject.",
  accepted: "You accepted. On the day, mark arrival only when you are at the venue.",
  rejected: "You rejected this booking request.",
  arrived: "Ask the patron for the arrival OTP, then record your venue check-in.",
  arrival_confirmed: "Arrival OTP confirmed. Record the live venue check-in video next.",
  performing: "Venue proof saved. When the show ends, mark finished and collect the closing OTP.",
  job_started: "Venue proof saved. When the show ends, mark finished and collect the closing OTP.",
  finished: "Ask the patron for the closing OTP to complete the booking.",
  completed: "Closing OTP confirmed. Payment awaits admin release.",
};

export function formatBookingDate(raw: string) {
  const m = String(raw || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return raw;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dt.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function statusLabel(status: string) {
  return statusDisplayLabel(status);
}

function patronBadge(b: BookingDto) {
  if (b.paymentStatus !== "paid") {
    return { classKey: "payment_pending", label: "payment pending" };
  }
  if (b.status === "completed" && b.review) {
    return { classKey: "completed", label: `rated ${b.review.rating}/5` };
  }
  if (b.status === "completed" && !b.review) {
    return { classKey: "payment_pending", label: "review pending" };
  }
  return { classKey: b.status, label: statusLabel(b.status) };
}

/** Load one booking via GET /bookings/:id — same payload for patron and artist. */
export function useBookingById(bookingId: string) {
  const [b, setB] = useState<BookingDto | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const res = await api.bookings.getById(bookingId);
    if (res.error) {
      setErr(res.error.message);
      setLoading(false);
      return;
    }
    const data = unwrapData(res.data) as { booking?: BookingDto };
    setB(normalizeBookingDetail(data?.booking ?? data) ?? null);
    setErr("");
    setLoading(false);
  };

  useEffect(() => {
    setLoading(true);
    void load();
  }, [bookingId]);

  return { b, err, loading, reload: load, setErr };
}

export function BookingDetailView({
  booking: b,
  audience,
  actions,
  foot,
  onEditReview,
  reviewEditor,
}: {
  booking: BookingDto;
  audience: "patron" | "artist";
  actions?: ReactNode;
  /** Patron only: shows "Edit review" while the edit window is open. */
  onEditReview?: () => void;
  /** When set, replaces the saved review (the edit form). */
  reviewEditor?: ReactNode;
  /** Pass `null` to hide the footer. Artist back links live above the card. */
  foot?: ReactNode | null;
}) {
  const notes = audience === "patron" ? PATRON_NOTES : ARTIST_NOTES;
  const badge = audience === "patron" ? patronBadge(b) : { classKey: b.status, label: statusLabel(b.status) };
  const leadKey =
    audience === "patron" && b.paymentStatus !== "paid" ? "payment_pending" : b.status;
  const paid = b.paymentStatus === "paid";
  const footer =
    foot !== undefined
      ? foot
      : audience === "patron"
        ? (
            <Link to="/" className="kb-detail-link">
              Back to home
            </Link>
          )
        : null;
  const title =
    audience === "patron"
      ? b.artist?.stageName || "Artist"
      : b.customer?.fullName || "Patron";
  const customerPhone = b.customer?.mobileNumber || b.customer?.phone || "";
  const customerEmail = b.customer?.email || "";
  const photo = audience === "patron" ? b.artist?.photoUrl || "" : "";
  const occasion = b.note?.replace(/^Occasion:\s*/i, "").trim() || "";
  const artistEarnings = Number(b.amountInr || 0);
  const fee = Number(b.platformFeeInr || 0);
  // Fare breakdown total is always the visible rows: artist + fee.
  const chargeTotal = artistEarnings + fee;
  const patronTotal =
    b.refundStatus === "refunded"
      ? 0
      : Number(b.totalPaidInr || 0) > chargeTotal
        ? Number(b.totalPaidInr)
        : chargeTotal;
  const amountLabel =
    audience === "patron"
      ? `₹${patronTotal.toLocaleString("en-IN")}`
      : `₹${artistEarnings.toLocaleString("en-IN")}`;
  const fareTotalLabel = `₹${(b.refundStatus === "refunded" ? 0 : chargeTotal).toLocaleString("en-IN")}`;
  // Patrons have no profile photo — artist review header is text-only.
  const showPhoto = audience === "patron";

  const detail = (
    <article className="kb-detail" aria-labelledby="kb-detail-title">
      <header className={showPhoto ? "kb-detail-head" : "kb-detail-head kb-detail-head-solo"}>
        {showPhoto ? (
          photo ? (
            <img className="kb-detail-photo" src={photo} alt="" width={72} height={72} />
          ) : (
            <div className="kb-detail-photo kb-detail-photo-empty" aria-hidden />
          )
        ) : null}
        <div className="kb-detail-intro">
          <p className="kb-detail-eyebrow">Booking invitation</p>
          <h2 id="kb-detail-title" className="kb-detail-name">
            {title}
          </h2>
          {audience === "artist" && (customerPhone || customerEmail) ? (
            <p className="kb-detail-contact">
              {customerPhone ? <span>Phone number : {customerPhone}</span> : null}
              {customerPhone && customerEmail ? <span className="kb-detail-sep">·</span> : null}
              {customerEmail ? (
                <span>
                  Email : <a href={`mailto:${customerEmail}`}>{customerEmail}</a>
                </span>
              ) : null}
            </p>
          ) : null}
          <span className={`kb-detail-status kb-status-${badge.classKey}`}>{badge.label}</span>
        </div>
      </header>

      {b.status !== "rejected" &&
      b.status !== "artist_unavailable" &&
      b.status !== "cancelled" ? (
        <BookingFlowStepper status={b.status} paymentStatus={b.paymentStatus} />
      ) : null}

      <p className="kb-detail-lead">{notes[leadKey] ?? "This booking is in progress."}</p>

      {audience === "patron" &&
      paid &&
      (b.status === "artist_unavailable" || b.status === "rejected") &&
      b.refundStatus !== "refunded" &&
      b.status !== "cancelled" ? (
        <div className="kb-unavailable-banner" role="status">
          <div className="kb-unavailable-banner-seal" aria-hidden="true">
            <span>K</span>
          </div>
          <div className="kb-unavailable-banner-content">
            <strong>
              {b.status === "rejected" ? "Artist declined" : "Artist unavailable for this date"}
            </strong>
            <p>
              Your paid balance of{" "}
              <strong>₹{patronTotal.toLocaleString("en-IN")}</strong>{" "}
              remains protected under Kalzo policy. Pick another available artist below, or cancel for
              a full refund.
            </p>
            {b.refundStatus === "partial_refunded" && Number(b.refundAmountInr || 0) > 0 ? (
              <p style={{ margin: "4px 0 0", fontSize: "13px", opacity: 0.9, fontStyle: "italic" }}>
                Prior price difference of ₹{Number(b.refundAmountInr).toLocaleString("en-IN")} was already returned to your payment method via Razorpay.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {audience === "patron" && b.refundStatus === "refunded" ? (
        <div className="kb-refund-seal" role="status">
          <strong>Booking cancelled · refunded</strong>
          <p>
            Total refunded:{" "}
            <strong>
              ₹{Number(b.refundAmountInr || 0).toLocaleString("en-IN")}
            </strong>
            {b.refundRazorpayId ? (
              <>
                {" "}
                · Ref: <code>{b.refundRazorpayId}</code>
              </>
            ) : null}
          </p>
          <p className="kb-refund-seal-note">
            Razorpay has dispatched the full refund. Banks typically credit within 5–7 working days.
          </p>
        </div>
      ) : null}

      {audience === "patron" &&
      b.refundStatus === "partial_refunded" &&
      b.status !== "artist_unavailable" &&
      b.status !== "rejected" &&
      b.status !== "cancelled" ? (
        <div className="kb-refund-seal" role="status">
          <strong>Difference refunded · booking transferred</strong>
          <p>
            Refund amount:{" "}
            <strong>
              ₹{Number(b.refundAmountInr || 0).toLocaleString("en-IN")}
            </strong>
            {b.refundRazorpayId ? (
              <>
                {" "}
                · Ref: <code>{b.refundRazorpayId}</code>
              </>
            ) : null}
          </p>
          <p className="kb-refund-seal-note">
            Razorpay has dispatched the refund. Banks typically credit within 5–7 working days.
          </p>
        </div>
      ) : null}

      {audience === "patron" && b.refundStatus === "failed" ? (
        <div className="kb-unavailable-banner" role="alert">
          <strong>Refund initiation delayed</strong>
          <p>
            {b.refundError ||
              "We could not complete the Razorpay refund automatically. Please retry or contact Kalzo support."}
          </p>
        </div>
      ) : null}

      {audience === "patron" && paid && b.codeReveal === "arrival" && b.arrivalCode ? (
        <BookingCodeCard kind="arrival" code={b.arrivalCode} />
      ) : null}
      {audience === "patron" && paid && b.codeReveal === "closing" && b.closingCode ? (
        <BookingCodeCard kind="closing" code={b.closingCode} />
      ) : null}

      <dl className="kb-detail-facts">
        <div>
          <dt>
            <CalendarDays size={16} aria-hidden />
            Date
          </dt>
          <dd>
            {b.day ? <span className="kb-detail-day">{b.day}</span> : null}
            <span>{formatBookingDate(b.eventDate)}</span>
          </dd>
        </div>
        <div>
          <dt>
            <MapPin size={16} aria-hidden />
            Venue
          </dt>
          <dd>{b.address || "Address to be confirmed"}</dd>
        </div>
        {occasion ? (
          <div>
            <dt>
              <NotebookPen size={16} aria-hidden />
              Occasion
            </dt>
            <dd>{occasion}</dd>
          </div>
        ) : null}
        {b.guests ? (
          <div>
            <dt>
              <Users size={16} aria-hidden />
              Guests
            </dt>
            <dd>{b.guests}</dd>
          </div>
        ) : null}
      </dl>

      <div className="kb-detail-fare">
        {audience === "patron" ? (
          <>
            <div className="kb-detail-fare-row">
              <span className="kb-detail-fare-label">Artist booking</span>
              <strong>₹{artistEarnings.toLocaleString("en-IN")}</strong>
            </div>
            {fee > 0 ? (
              <div className="kb-detail-fare-row">
                <span className="kb-detail-fare-label">Handling fee</span>
                <strong>₹{fee.toLocaleString("en-IN")}</strong>
              </div>
            ) : null}
            <div className="kb-detail-fare-row">
              <span className="kb-detail-fare-label">
                {paid ? "Total paid" : "You pay"}
              </span>
              <strong className="kb-detail-fare-amount">{fareTotalLabel}</strong>
            </div>
          </>
        ) : (
          <div className="kb-detail-fare-row">
            <span className="kb-detail-fare-label">Your earnings</span>
            <strong className="kb-detail-fare-amount">{amountLabel}</strong>
          </div>
        )}
        <p className="kb-detail-fare-note">
          <Info size={15} aria-hidden />
          <span>
            {audience === "patron"
              ? paid
                ? "Held in Kalzo safe-keeping until the show is done. Instant Razorpay refund if the artist declines or the date is taken."
                : "Payment pending — the artist will see this invitation only after you pay."
              : paid
                ? "This is your booking amount. 25% credits to your wallet on accept; 75% after closing OTP."
                : "No payment collected yet."}
          </span>
        </p>
      </div>

      {reviewEditor ? (
        reviewEditor
      ) : b.review ? (
        <div className="kb-detail-review" aria-label="Your review">
          <p className="kb-detail-review-stars">{"★".repeat(b.review.rating)}{"☆".repeat(5 - b.review.rating)}</p>
          {b.review.tags.length ? (
            <div className="kb-detail-review-tags" aria-label="Review tags">
              {b.review.tags.map((t) => (
                <span key={t} className="kpill">
                  {t}
                </span>
              ))}
            </div>
          ) : null}
          <p className="kb-detail-review-body">“{b.review.body}”</p>
          {audience === "patron" && onEditReview && reviewIsEditable(b.review) ? (
            <div className="kb-detail-review-edit">
              <button type="button" className="kb-review-edit-btn" onClick={onEditReview}>
                Edit review
              </button>
              {b.review.editDeadlineAt ? (
                <span>
                  You can edit until{" "}
                  {new Date(b.review.editDeadlineAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    timeZone: "Asia/Kolkata",
                  })}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {actions}

      {footer ? <footer className="kb-detail-foot">{footer}</footer> : null}
    </article>
  );

  return (
    <div className="ki-invite ki-invite-full">
      <div className="ki-invite-roller ki-invite-roller-top" aria-hidden="true" />
      <div className="ki-invite-frame ki-invite-paper">
        <span className="ki-invite-ornament" aria-hidden="true" />
        <img
          className="ki-invite-flourish"
          src={FLOURISH_TOP}
          alt=""
          width={535}
          height={143}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
        {detail}
        <img
          className="ki-invite-flourish ki-invite-flourish-bot"
          src={FLOURISH_BOTTOM}
          alt=""
          width={535}
          height={153}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      </div>
      <div className="ki-invite-roller ki-invite-roller-bot" aria-hidden="true" />
    </div>
  );
}
