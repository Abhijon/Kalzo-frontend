import { useState } from "react";
import { CheckCircle2, MapPin, PartyPopper, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { uploadArtistMedia } from "@/lib/directUpload";
import type { BookingDto } from "../BookingDetailView";
import { patronCodeSchema } from "./flowRules";
import { LiveRecorder } from "./LiveRecorder";
import { ACCEPT_MESSAGE } from "./rules";
import "../booking-flow.css";
import "@/kalzo/extras/account.css";

export function ArtistBookingStage({
  booking: b,
  busy,
  setBusy,
  setErr,
  onReload,
  onAccepted,
  onRejectAsk,
}: {
  booking: BookingDto;
  busy: boolean;
  setBusy: (v: boolean) => void;
  setErr: (v: string) => void;
  onReload: () => Promise<void>;
  onAccepted: () => void;
  onRejectAsk: () => void;
}) {
  const [code, setCode] = useState("");
  const status = b.status === "job_started" ? "performing" : b.status;

  const patch = async (next: string) => {
    setBusy(true);
    setErr("");
    const res = await api.bookings.updateStatus(b.id, next);
    setBusy(false);
    if (res.error) {
      setErr(res.error.message);
      return;
    }
    if (next === "accepted") onAccepted();
    setCode("");
    await onReload();
  };

  const verifyOtp = async (kind: "arrival" | "closing") => {
    const parsed = patronCodeSchema.safeParse(code);
    if (!parsed.success) {
      setErr("Enter the six-digit code from the patron.");
      return;
    }
    setBusy(true);
    setErr("");
    const res =
      kind === "arrival"
        ? await api.bookings.verifyArrival(b.id, parsed.data)
        : await api.bookings.verifyClosing(b.id, parsed.data);
    setBusy(false);
    if (res.error) {
      setErr(res.error.message);
      return;
    }
    setCode("");
    await onReload();
  };

  const uploadVenue = async (blob: Blob) => {
    setBusy(true);
    setErr("");
    try {
      const path = await uploadArtistMedia(blob, "venueVideo");
      const res = await api.bookings.submitVenueVideo(b.id, path);
      if (res.error) throw new Error(res.error.message);
      await onReload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not upload venue video.");
    } finally {
      setBusy(false);
    }
  };

  if (status === "pending") {
    return (
      <div className="ka-stage-panel ki-invite-actions">
        <h3>Respond to this invitation</h3>
        <p>Accept to lock the date. Payment is already held safely by Kalzo.</p>
        <div className="kl-actions">
          <Button className="ki-invite-accept" disabled={busy} onClick={() => void patch("accepted")}>
            Accept invitation
          </Button>
          <Button
            variant="outline"
            className="ki-invite-reject"
            disabled={busy}
            onClick={onRejectAsk}
          >
            Reject
          </Button>
        </div>
      </div>
    );
  }

  if (status === "accepted") {
    return (
      <div className="ka-stage-panel">
        <div className="ka-celebrate">
          <PartyPopper size={28} />
          <h3>Congratulations — this booking is yours</h3>
          <p>{ACCEPT_MESSAGE(b.amountInr)}</p>
        </div>
        <p>
          On the event day, confirm arrival only when you are at the venue. The patron will then
          share a six-digit arrival OTP.
        </p>
        <Button disabled={busy} onClick={() => void patch("arrived")}>
          <MapPin size={16} />I have reached the venue
        </Button>
      </div>
    );
  }

  if (status === "arrived" || status === "finished") {
    const arrival = status === "arrived";
    return (
      <div className="ka-stage-panel">
        <h3>{arrival ? "Confirm arrival with your patron" : "Confirm the show is complete"}</h3>
        <p>
          {arrival
            ? "Ask the patron to open their booking screen and read the arrival OTP aloud."
            : "Ask the patron for the closing OTP from their booking screen."}
        </p>
        <div className="ka-otp-row">
          <input
            className="ka-otp"
            aria-label="Patron OTP"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="••••••"
          />
          <Button
            disabled={busy || !patronCodeSchema.safeParse(code).success}
            onClick={() => void verifyOtp(arrival ? "arrival" : "closing")}
          >
            Submit OTP
          </Button>
        </div>
      </div>
    );
  }

  if (status === "arrival_confirmed") {
    return (
      <div className="ka-stage-panel">
        <h3>
          <Video size={22} /> Live venue check-in
        </h3>
        <p>
          Record a live 15-second clip of the venue and your performance space. Kalzo keeps this as
          arrival proof. Payment is still held until the closing OTP.
        </p>
        <LiveRecorder kind="venue" busy={busy} onDone={uploadVenue} />
      </div>
    );
  }

  if (status === "performing") {
    return (
      <div className="ka-stage-panel">
        <CheckCircle2 size={28} />
        <h3>Venue clip saved — enjoy the mehfil</h3>
        <p>
          When the performance ends, mark it finished. The patron will then share the closing OTP.
        </p>
        <Button disabled={busy} onClick={() => void patch("finished")}>
          Performance complete · get closing OTP
        </Button>
      </div>
    );
  }

  if (status === "completed") {
    return (
      <div className="ka-stage-panel">
        <div className="ka-celebrate">
          <PartyPopper size={32} />
          <h3>Show completed</h3>
          <p>
            Closing OTP confirmed. Your payment is queued for Kalzo admin release — not yet paid
            into your bank. Settlement is usually within 48 hours once released.
          </p>
        </div>
      </div>
    );
  }

  if (status === "rejected") {
    return (
      <div className="ka-stage-panel">
        <p>You rejected this invitation. The patron can pick another artist or take an instant Razorpay refund.</p>
      </div>
    );
  }

  return null;
}
