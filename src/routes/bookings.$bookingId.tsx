import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { AccountShell } from "@/kalzo/extras/AccountShell";
import { payForBooking } from "@/kalzo/extras/bookingClick";
import { BookingDetailView, useBookingById } from "@/kalzo/extras/BookingDetailView";
import { CompletionReview } from "@/kalzo/extras/patron/CompletionReview";
import { SuggestedArtistsGrid } from "@/kalzo/extras/SuggestedArtistsGrid";
import { kalzoHead } from "@/lib/routeHead";

export const Route = createFileRoute("/bookings/$bookingId")({
  staticData: { sitemap: false },
  head: () => kalzoHead("Booking room", "Private patron and artist booking progress.", true),
  component: () => (
    <AccountShell
      title="Your booking"
      narrow
      lead={
        <Link to="/account" className="kb-detail-link kb-detail-back">
          ← My bookings
        </Link>
      }
    >
      <Room />
    </AccountShell>
  ),
});

function Room() {
  const { bookingId } = Route.useParams();
  const { b, err, loading, reload } = useBookingById(bookingId);
  const [payBusy, setPayBusy] = useState(false);
  const [payErr, setPayErr] = useState("");
  const [switchOpen, setSwitchOpen] = useState(false);

  useEffect(() => {
    const t = setInterval(() => void reload(), 15000);
    return () => clearInterval(t);
  }, [bookingId]);

  if (err && !b) {
    return (
      <p role="alert" className="kl-error">
        {err}
      </p>
    );
  }

  if (loading || !b) {
    return <p className="kl-note">Loading your booking…</p>;
  }

  const chargeInr =
    Number(b.customerPaysInr || 0) > 0
      ? Number(b.customerPaysInr)
      : Number(b.amountInr || 0) + Number(b.platformFeeInr || 0);

  const needsPayment =
    b.paymentStatus !== "paid" &&
    (b.status === "pending" || b.status === "accepted") &&
    chargeInr > 0;

  const needsReview =
    b.paymentStatus === "paid" && b.status === "completed" && !b.review;

  const remainingPaid = Number(b.totalPaidInr ?? b.amountInr ?? 0);

  const needsSelfServe =
    b.paymentStatus === "paid" &&
    (b.status === "artist_unavailable" || b.status === "rejected") &&
    b.refundStatus !== "refunded" &&
    remainingPaid > 0;

  const canSwitchOrCancelPending =
    b.paymentStatus === "paid" &&
    b.status === "pending" &&
    b.refundStatus !== "refunded" &&
    remainingPaid > 0;

  const onRetryPayment = async () => {
    if (payBusy) return;
    setPayBusy(true);
    setPayErr("");
    try {
      const res = await payForBooking({
        bookingId: b.id,
        amountInr: chargeInr,
        ...(b.artist?.stageName ? { artistName: b.artist.stageName } : {}),
        description: `Kalzo booking · ${b.eventDate?.slice(0, 10) ?? ""}`,
        forceNewOrder: true,
      });
      if (!res.ok) {
        setPayErr(res.reason);
        return;
      }
      await reload();
    } finally {
      setPayBusy(false);
    }
  };

  return (
    <BookingDetailView
      booking={b}
      audience="patron"
      actions={
        needsPayment ? (
          <div className="kb-pay-action-card">
            <div className="kb-pay-action-seal">
              <span className="kb-pay-action-wax" aria-hidden="true">K</span>
            </div>
            <div className="kb-pay-action-body">
              <h3 className="kb-pay-action-title">
                {b.paymentStatus === "failed" ? "Payment Retry Required" : "Seal this Invitation"}
              </h3>
              <p className="kb-pay-action-lead">
                {b.paymentStatus === "failed"
                  ? "Your previous checkout session was cancelled or failed. Retry with a fresh, secure session to dispatch your invitation to the artist."
                  : "Complete your payment to dispatch this invitation to the artist with 100% Kalzo safe-keeping protection."}
              </p>
              <button
                type="button"
                className="kl-btn kl-btn-wax"
                disabled={payBusy}
                onClick={() => void onRetryPayment()}
              >
                <span className="kl-btn-wax-k" aria-hidden="true">K</span>
                <span>
                  {payBusy
                    ? "OPENING CHECKOUT…"
                    : b.paymentStatus === "failed"
                      ? `RETRY PAYMENT · ₹${chargeInr.toLocaleString("en-IN")}`
                      : `PAY ₹${chargeInr.toLocaleString("en-IN")} · SEAL INVITATION`}
                </span>
              </button>
              {payErr ? (
                <div role="alert" className="kl-alert-banner kl-alert-banner-error" style={{ margin: "10px 0 0" }}>
                  <span>{payErr}</span>
                  <button
                    type="button"
                    className="kl-alert-close-btn"
                    onClick={() => setPayErr("")}
                    aria-label="Dismiss error"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : needsSelfServe ? (
          <SuggestedArtistsGrid
            bookingId={b.id}
            totalPaidInr={remainingPaid || chargeInr}
            reassignmentCount={b.reassignmentCount ?? 0}
            onChanged={() => void reload()}
          />
        ) : canSwitchOrCancelPending ? (
          <div style={{ marginTop: 14 }}>
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: switchOpen ? 12 : 0 }}>
              <button
                type="button"
                className="kl-btn kl-btn-ghost"
                onClick={() => setSwitchOpen((v) => !v)}
              >
                {switchOpen ? "Hide switch / cancel options" : "Switch artist or cancel & refund →"}
              </button>
            </div>
            {switchOpen ? (
              <SuggestedArtistsGrid
                bookingId={b.id}
                totalPaidInr={remainingPaid || chargeInr}
                reassignmentCount={b.reassignmentCount ?? 0}
                onChanged={() => {
                  setSwitchOpen(false);
                  void reload();
                }}
              />
            ) : null}
          </div>
        ) : needsReview ? (
          <CompletionReview booking={b.id} onSaved={() => void reload()} />
        ) : undefined
      }
    />
  );
}
