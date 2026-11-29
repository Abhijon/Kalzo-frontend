import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { api, unwrapData } from "@/lib/api";
import { PayoutForm } from "@/kalzo/extras/artist/PayoutForm";
import { kalzoHead } from "@/lib/routeHead";

export const Route = createFileRoute("/artist/wallet")({
  staticData: { sitemap: false },
  head: () => kalzoHead("My earnings", "Kalzo artist wallet and bank payouts.", true),
  component: Wallet,
});

const inr = (n: number) => "₹" + Number(n || 0).toLocaleString("en-IN");

type WalletSummary = {
  availableInr: number;
  totalEarnedInr: number;
  totalWithdrawnInr: number;
  pendingWithdrawInr: number;
};

type Earning = {
  id: string;
  bookingId: string;
  customerName: string;
  eventDate: string;
  bookingAmountInr: number;
  advanceInr: number;
  balanceInr: number;
  creditedInr: number;
  advanceCreditedAt: string | null;
  balanceCreditedAt: string | null;
};

function formatEventDate(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Wallet() {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [earnings, setEarnings] = useState<Earning[]>([]);

  const load = useCallback(async () => {
    setBusy(true);
    setErr("");
    try {
      const [wRes, eRes] = await Promise.all([
        api.wallet.summary(),
        api.wallet.earnings({ page: 1, limit: 100 }),
      ]);
      if (wRes.error) throw new Error(wRes.error.message);
      if (eRes.error) throw new Error(eRes.error.message);

      const wData = unwrapData(wRes.data) as { wallet?: WalletSummary } | null;
      const eData = unwrapData(eRes.data) as { earnings?: Earning[] } | null;
      setSummary(
        wData?.wallet ?? {
          availableInr: 0,
          totalEarnedInr: 0,
          totalWithdrawnInr: 0,
          pendingWithdrawInr: 0,
        },
      );
      setEarnings(Array.isArray(eData?.earnings) ? eData!.earnings : []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Unable to load wallet.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (err) return <p className="kl-error">{err}</p>;
  if (!summary) return <p>Loading…</p>;

  return (
    <>
      <div className="ka-wallet">
        <div>
          <small>Available balance</small>
          <strong>{inr(summary.availableInr)}</strong>
        </div>
        <div>
          <small>Total earned</small>
          <strong>{inr(summary.totalEarnedInr)}</strong>
        </div>
        <div>
          <small>Pending withdrawals</small>
          <strong>{inr(summary.pendingWithdrawInr)}</strong>
        </div>
        <div>
          <small>Settled to bank</small>
          <strong>{inr(summary.totalWithdrawnInr)}</strong>
        </div>
      </div>

      <p className="kl-note">
        You earn the full booking amount. 25% credits when you accept; the remaining 75% after
        closing OTP. Withdraw from Wallet requests.
      </p>

      {busy && <p className="kl-note">Refreshing…</p>}

      <h2>Wallet history</h2>
      {earnings.length === 0 ? (
        <p className="kl-note">
          No earnings yet. Your 25% advance appears here when you accept a paid booking.
        </p>
      ) : (
        <ul className="ka-earn-list">
          {earnings.map((w) => {
            const fullyIn = Boolean(w.balanceCreditedAt);
            const advanceIn = Boolean(w.advanceCreditedAt);
            const pct = w.bookingAmountInr
              ? Math.min(100, Math.round((w.creditedInr / w.bookingAmountInr) * 100))
              : 0;
            return (
              <li key={w.id} className="ka-earn-card">
                <div className="ka-earn-top">
                  <div>
                    <p className="ka-earn-eyebrow">
                      {formatEventDate(w.eventDate)} · {w.customerName || "Customer"}
                    </p>
                    <h3 className="ka-earn-title">Your earnings</h3>
                    <p className="ka-earn-total">{inr(w.bookingAmountInr)}</p>
                  </div>
                  <div className="ka-earn-credited">
                    <small>In wallet</small>
                    <strong>{inr(w.creditedInr)}</strong>
                  </div>
                </div>

                <div className="ka-earn-bar" aria-hidden>
                  <span style={{ width: `${pct}%` }} />
                </div>

                <div className="ka-earn-split">
                  <div className={advanceIn ? "ka-earn-pill on" : "ka-earn-pill"}>
                    <span>Advance 25%</span>
                    <b>{inr(w.advanceInr)}</b>
                    <small>{advanceIn ? "Credited" : "Pending accept"}</small>
                  </div>
                  <div className={fullyIn ? "ka-earn-pill on" : "ka-earn-pill"}>
                    <span>After show 75%</span>
                    <b>{inr(w.balanceInr)}</b>
                    <small>{fullyIn ? "Credited" : "After closing OTP"}</small>
                  </div>
                </div>

                <p className="ka-earn-ref">Booking · {w.bookingId.slice(0, 8)}</p>
              </li>
            );
          })}
        </ul>
      )}

      <h2>Bank account</h2>
      <PayoutForm />
    </>
  );
}
