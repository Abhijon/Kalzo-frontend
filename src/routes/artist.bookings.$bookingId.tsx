import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { X } from "lucide-react";
import { BookingDetailView, useBookingById } from "@/kalzo/extras/BookingDetailView";
import { ArtistBookingStage } from "@/kalzo/extras/artist/ArtistBookingStage";
import { ACCEPT_MESSAGE, REJECT_WARNING } from "@/kalzo/extras/artist/rules";
import { VintageNotice } from "@/kalzo/extras/artist/VintageNotice";
import { api } from "@/lib/api";
import { kalzoHead } from "@/lib/routeHead";

export const Route = createFileRoute("/artist/bookings/$bookingId")({
  staticData: { sitemap: false },
  head: () => kalzoHead("Booking request", "Review and respond to a patron booking.", true),
  component: ArtistBookingReview,
});

function ArtistBookingReview() {
  const { bookingId } = Route.useParams();
  const { b, err, loading, reload, setErr } = useBookingById(bookingId);
  const [busy, setBusy] = useState(false);
  const [acceptNotice, setAcceptNotice] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);

  if (err && !b) {
    return (
      <p role="alert" className="kl-error">
        {err}
      </p>
    );
  }

  if (loading || !b) {
    return <p className="kl-note">Loading booking…</p>;
  }

  return (
    <div className="kl-narrow">
      <nav className="kb-detail-back-row" aria-label="Booking navigation">
        <Link to="/artist" className="kb-detail-link">
          ← Booking requests
        </Link>
        <Link to="/artist/bookings" className="kb-detail-link">
          ← All bookings
        </Link>
      </nav>
      {err && (
        <div role="alert" className="kl-alert-banner kl-alert-banner-error" style={{ margin: "12px 0" }}>
          <span>{err}</span>
          <button
            type="button"
            className="kl-alert-close-btn"
            onClick={() => setErr("")}
            aria-label="Dismiss error"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
      <BookingDetailView
        booking={b}
        audience="artist"
        foot={null}
        actions={
          <ArtistBookingStage
            booking={b}
            busy={busy}
            setBusy={setBusy}
            setErr={setErr}
            onReload={reload}
            onAccepted={() => setAcceptNotice(ACCEPT_MESSAGE(b.amountInr ?? 0))}
            onRejectAsk={() => setRejectOpen(true)}
          />
        }
      />

      <VintageNotice
        open={!!acceptNotice}
        onOpenChange={(open) => {
          if (!open) setAcceptNotice("");
        }}
        tone="success"
        kicker="Invitation accepted"
        title="Congratulations"
        description={acceptNotice}
        confirmLabel="Understood"
      />

      <VintageNotice
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        tone="warn"
        kicker="Please confirm"
        title="Reject this invitation?"
        description={REJECT_WARNING}
        cancelLabel="Keep invitation"
        confirmLabel="Reject invitation"
        onConfirm={() => {
          setRejectOpen(false);
          void (async () => {
            setBusy(true);
            setErr("");
            const res = await api.bookings.updateStatus(bookingId, "rejected");
            setBusy(false);
            if (res.error) setErr(res.error.message);
            else await reload();
          })();
        }}
      />
    </div>
  );
}
