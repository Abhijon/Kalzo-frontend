import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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

  const needsPayment =
    b.paymentStatus !== "paid" &&
    (b.status === "pending" || b.status === "accepted") &&
    (b.amountInr ?? 0) > 0;

  const needsReview =
    b.paymentStatus === "paid" && b.status === "completed" && !b.review;

  const needsSelfServe =
    b.paymentStatus === "paid" &&
    (b.status === "artist_unavailable" || b.status === "rejected") &&
    (b.refundStatus ?? "none") === "none";

  const onRetryPayment = async () => {
    if (payBusy) return;
    setPayBusy(true);
    setPayErr("");
    try {
      const res = await payForBooking({
        bookingId: b.id,
        amountInr: b.amountInr ?? 0,
        artistName: b.artist?.stageName,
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
          <div className="kb-detail-pay-box" style={{ display: "flex", flexDirection: "column", gap: "10px", alignItems: "flex-start", padding: "14px 16px", border: "1px dashed rgba(176, 141, 87, 0.7)", borderRadius: "10px", background: "#FFFBF2" }}>
            <p className="kl-note" style={{ margin: 0 }}>
              {b.paymentStatus === "failed"
                ? "Your previous payment attempt was cancelled or failed. You can retry with a fresh payment session."
                : "Complete your payment to send this invitation to the artist."}
            </p>
            <button
              type="button"
              className="kl-btn"
              disabled={payBusy}
              onClick={() => void onRetryPayment()}
            >
              {payBusy
                ? "OPENING PAYMENT…"
                : b.paymentStatus === "failed"
                  ? `RETRY PAYMENT · ₹${(b.amountInr ?? 0).toLocaleString("en-IN")}`
                  : `PAY ₹${(b.amountInr ?? 0).toLocaleString("en-IN")} · SEAL INVITATION`}
            </button>
            {payErr ? (
              <p role="alert" className="kl-error" style={{ margin: 0 }}>
                {payErr}
              </p>
            ) : null}
          </div>
        ) : needsSelfServe ? (
          <SuggestedArtistsGrid
            bookingId={b.id}
            totalPaidInr={b.totalPaidInr || b.amountInr || 0}
            reassignmentCount={b.reassignmentCount ?? 0}
            onChanged={() => void reload()}
          />
        ) : needsReview ? (
          <CompletionReview booking={b.id} onSaved={() => void reload()} />
        ) : undefined
      }
    />
  );
}
