import { useEffect, useState } from "react";
import { api, unwrapData } from "@/lib/api";
import { openRazorpayCheckout, RazorpayFailureError } from "./razorpay";
import "./suggested-artists.css";

export type AlternativeArtist = {
  artistProfileId: string;
  stageName: string | null;
  discipline: string | null;
  subcategory: string | null;
  baseCity: string | null;
  photoUrl: string | null;
  rateInr: number;
  travelInr: number;
  stayInr: number;
  feeInr: number;
  totalRateInr: number;
  priceDiffInr: number;
  priceTag: "refund_difference" | "no_extra_payment" | "pay_difference";
};

type Props = {
  bookingId: string;
  totalPaidInr: number;
  reassignmentCount?: number;
  onChanged: () => void;
};

function badgeFor(a: AlternativeArtist) {
  if (a.priceTag === "refund_difference") {
    return {
      className: "ksag-badge ksag-badge--refund",
      label: `Get ₹${Math.abs(a.priceDiffInr).toLocaleString("en-IN")} refund on select`,
    };
  }
  if (a.priceTag === "pay_difference") {
    return {
      className: "ksag-badge ksag-badge--pay",
      label: `Pay ₹${a.priceDiffInr.toLocaleString("en-IN")} difference`,
    };
  }
  return { className: "ksag-badge ksag-badge--ok", label: "No extra payment" };
}

export function SuggestedArtistsGrid({
  bookingId,
  totalPaidInr,
  reassignmentCount = 0,
  onChanged,
}: Props) {
  const [items, setItems] = useState<AlternativeArtist[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refundBusy, setRefundBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true);
    setErr("");
    try {
      const res = await api.bookings.alternatives(bookingId);
      if (res.error) {
        setErr(res.error);
        setItems([]);
        return;
      }
      const data = unwrapData<{ alternatives?: AlternativeArtist[] }>(res.data);
      setItems(Array.isArray(data?.alternatives) ? data.alternatives : []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load alternatives");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [bookingId]);

  const selectArtist = async (a: AlternativeArtist) => {
    if (busyId) return;
    setBusyId(a.artistProfileId);
    setErr("");
    setNotice("");
    try {
      const res = await api.bookings.reassign(bookingId, a.artistProfileId);
      if (res.error) {
        setErr(res.error);
        return;
      }
      const data = unwrapData<{
        success?: boolean;
        requiresPayment?: boolean;
        differenceInr?: number;
        refundedDifference?: boolean;
        refundAmountInr?: number;
        refundRazorpayId?: string;
      }>(res.data);

      if (data?.requiresPayment) {
        const payRes = await api.bookings.reassignPayDifference(
          bookingId,
          a.artistProfileId,
        );
        if (payRes.error) {
          setErr(payRes.error);
          return;
        }
        const order = unwrapData<{
          orderId: string;
          amountPaise: number;
          keyId: string;
          amountInr: number;
        }>(payRes.data);
        if (!order?.orderId || !order.keyId) {
          setErr("Could not create difference payment order");
          return;
        }
        try {
          const success = await openRazorpayCheckout({
            keyId: order.keyId,
            orderId: order.orderId,
            amountPaise: order.amountPaise,
            description: `Kalzo · price difference ₹${order.amountInr}`,
          });
          const verify = await api.bookings.reassignVerifyDifference(bookingId, success);
          if (verify.error) {
            setErr(verify.error);
            return;
          }
          setNotice("Booking transferred after difference payment.");
          onChanged();
        } catch (e) {
          if (e instanceof RazorpayFailureError && e.kind === "cancelled") {
            setErr("Difference payment cancelled. Your original payment is still secure.");
          } else {
            setErr(e instanceof Error ? e.message : "Difference payment failed");
          }
        }
        return;
      }

      if (data?.refundedDifference) {
        setNotice(
          `Transferred. ₹${Number(data.refundAmountInr ?? 0).toLocaleString("en-IN")} refunded (Ref: ${data.refundRazorpayId ?? "—"}).`,
        );
      } else {
        setNotice("Booking transferred. Waiting for the new artist to accept.");
      }
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Reassignment failed");
    } finally {
      setBusyId(null);
    }
  };

  const fullRefund = async () => {
    if (refundBusy) return;
    const ok = window.confirm(
      `Cancel this booking and refund ₹${totalPaidInr.toLocaleString("en-IN")} instantly via Razorpay?`,
    );
    if (!ok) return;
    setRefundBusy(true);
    setErr("");
    try {
      const res = await api.bookings.instantRefund(bookingId);
      if (res.error) {
        setErr(res.error);
        return;
      }
      const data = unwrapData<{ refundId?: string; amountInr?: number }>(res.data);
      setNotice(
        `Full refund of ₹${Number(data?.amountInr ?? totalPaidInr).toLocaleString("en-IN")} processed (Ref: ${data?.refundId ?? "—"}).`,
      );
      onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Refund failed");
    } finally {
      setRefundBusy(false);
    }
  };

  return (
    <section className="ksag">
      {reassignmentCount >= 2 ? (
        <p className="ksag-fatigue" role="status">
          You have been reassigned {reassignmentCount} times. You can pick another artist
          below, or take an instant full refund with our apologies.
        </p>
      ) : null}

      <h3 className="ksag-title">Suggested artists</h3>
      <p className="ksag-sub">
        Your payment of ₹{totalPaidInr.toLocaleString("en-IN")} stays secured with Kalzo.
      </p>

      {loading ? <p className="ksag-note">Finding available artists…</p> : null}
      {err ? (
        <p role="alert" className="ksag-error">
          {err}
        </p>
      ) : null}
      {notice ? (
        <p className="ksag-notice" role="status">
          {notice}
        </p>
      ) : null}

      {!loading && items.length === 0 ? (
        <p className="ksag-empty">No other artists available for this date.</p>
      ) : (
        <ul className="ksag-grid">
          {items.map((a) => {
            const badge = badgeFor(a);
            return (
              <li key={a.artistProfileId} className="ksag-card">
                <div className="ksag-photo">
                  {a.photoUrl ? (
                    <img src={a.photoUrl} alt="" />
                  ) : (
                    <span>{(a.stageName || "K").slice(0, 1)}</span>
                  )}
                </div>
                <p className="ksag-craft">{a.discipline || "Artist"}</p>
                <h4 className="ksag-name">{a.stageName || "Kalzo artist"}</h4>
                <p className="ksag-city">{a.baseCity || "Pan-India"}</p>
                <p className="ksag-rate">
                  ₹{a.totalRateInr.toLocaleString("en-IN")}
                  <small>
                    {" "}
                    (base ₹{a.rateInr.toLocaleString("en-IN")}
                    {a.travelInr || a.stayInr
                      ? ` + travel ₹${(a.travelInr + a.stayInr).toLocaleString("en-IN")}`
                      : ""}
                    + fee ₹{a.feeInr})
                  </small>
                </p>
                <span className={badge.className}>{badge.label}</span>
                <button
                  type="button"
                  className="ksag-select"
                  disabled={Boolean(busyId)}
                  onClick={() => void selectArtist(a)}
                >
                  {busyId === a.artistProfileId ? "Working…" : "Select artist"}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        className="ksag-refund"
        disabled={refundBusy}
        onClick={() => void fullRefund()}
      >
        {refundBusy
          ? "Processing refund…"
          : `Cancel & instant full refund · ₹${totalPaidInr.toLocaleString("en-IN")}`}
      </button>
      <p className="ksag-refund-note">
        Funds return to your original payment method via Razorpay. Banks typically credit
        within 5–7 working days.
      </p>
    </section>
  );
}
