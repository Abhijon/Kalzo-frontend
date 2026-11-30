import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Landmark, Coins, Clock, CheckCircle2, X } from "lucide-react";
import { api, unwrapData } from "@/lib/api";
import { PayoutForm } from "@/kalzo/extras/artist/PayoutForm";
import { kalzoHead } from "@/lib/routeHead";
import "@/kalzo/extras/artist/wallet.css";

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
      <header className="kw-header">
        <div className="kw-header-icon-box" aria-hidden="true">
          <Landmark size={24} />
        </div>
        <div className="kw-header-text">
          <span className="kw-header-kicker">ARTIST TREASURY & SETTLEMENT</span>
          <h1 className="kw-header-title">My Performance Earnings</h1>
          <p className="kw-header-sub">
            Real-time balance, booking escrow release milestones, and direct bank settlement.
          </p>
        </div>
      </header>

      {err && (
        <div role="alert" className="kl-alert-banner kl-alert-banner-error" style={{ margin: "14px 0" }}>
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

      {/* Vault Summary Cards */}
      <div className="kw-vault-grid">
        <div className="kw-vault-card">
          <div className="kw-vault-card-head">
            <div className="kw-vault-icon-badge">
              <Landmark size={18} aria-hidden="true" />
            </div>
            <p className="kw-vault-label">Available Balance</p>
          </div>
          <div className="kw-vault-amount">{inr(summary.availableInr)}</div>
          <p className="kw-vault-footnote">Ready for withdrawal requisition</p>
        </div>

        <div className="kw-vault-card">
          <div className="kw-vault-card-head">
            <div className="kw-vault-icon-badge">
              <Coins size={18} aria-hidden="true" />
            </div>
            <p className="kw-vault-label">Total Earned</p>
          </div>
          <div className="kw-vault-amount">{inr(summary.totalEarnedInr)}</div>
          <p className="kw-vault-footnote">All completed & accepted bookings</p>
        </div>

        <div className="kw-vault-card">
          <div className="kw-vault-card-head">
            <div className="kw-vault-icon-badge">
              <Clock size={18} aria-hidden="true" />
            </div>
            <p className="kw-vault-label">Pending Payouts</p>
          </div>
          <div className="kw-vault-amount kw-vault-amount--pending">
            {inr(summary.pendingWithdrawInr)}
          </div>
          <p className="kw-vault-footnote">Under Kalzo admin manual dispatch</p>
        </div>

        <div className="kw-vault-card">
          <div className="kw-vault-card-head">
            <div className="kw-vault-icon-badge">
              <CheckCircle2 size={18} aria-hidden="true" />
            </div>
            <p className="kw-vault-label">Settled to Bank</p>
          </div>
          <div className="kw-vault-amount kw-vault-amount--settled">
            {inr(summary.totalWithdrawnInr)}
          </div>
          <p className="kw-vault-footnote">Dispatched to registered bank</p>
        </div>
      </div>

      {/* Escrow Guarantee Plaque */}
      <div className="kw-escrow-box">
        <div className="kw-escrow-head">
          <span className="kw-escrow-icon-mark" aria-hidden="true">❦</span>
          <h3 className="kw-escrow-title">Kalzo Safe-Keeping & Earnings Escrow</h3>
        </div>
        <div className="kw-escrow-grid">
          <div className="kw-escrow-step">
            <span className="kw-escrow-step-kicker">STAGE 1 · 25% ADVANCE</span>
            <p>Credits to your available wallet immediately upon accepting a booking invitation.</p>
          </div>
          <div className="kw-escrow-step">
            <span className="kw-escrow-step-kicker">STAGE 2 · 75% SHOW BALANCE</span>
            <p>Credits to your wallet immediately upon entering the patron&apos;s closing OTP.</p>
          </div>
        </div>
      </div>

      {busy && <p className="kl-note">Refreshing ledger…</p>}

      <h2 className="kw-section-heading">Wallet History & Bookings</h2>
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

      <h2 className="kw-section-heading" style={{ marginTop: 32 }}>Bank Settlement Coordinates</h2>
      <PayoutForm />
    </>
  );
}
