import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Landmark, Clock, CheckCircle2, CalendarDays, X } from "lucide-react";
import { api, unwrapData } from "@/lib/api";
import { kalzoHead } from "@/lib/routeHead";
import "@/kalzo/extras/artist/wallet.css";

export const Route = createFileRoute("/artist/wallet-requests")({
  staticData: { sitemap: false },
  head: () =>
    kalzoHead("Wallet requests", "Request withdrawals from your Kalzo artist wallet.", true),
  component: WalletRequests,
});

const inr = (n: number) => "₹" + Number(n || 0).toLocaleString("en-IN");

type WalletSummary = {
  availableInr: number;
  totalEarnedInr: number;
  totalWithdrawnInr: number;
  pendingWithdrawInr: number;
};

type WithdrawRequest = {
  id: string;
  amountInr: number;
  status: string;
  adminRemark: string | null;
  createdAt: string;
  paidAt: string | null;
};

function WalletRequests() {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [requests, setRequests] = useState<WithdrawRequest[]>([]);
  const [amount, setAmount] = useState("");
  const [formErr, setFormErr] = useState("");
  const [formOk, setFormOk] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    setErr("");
    try {
      const [wRes, rRes] = await Promise.all([
        api.wallet.summary(),
        api.wallet.withdrawals({ page: 1, limit: 100 }),
      ]);
      if (wRes.error) throw new Error(wRes.error.message);
      if (rRes.error) throw new Error(rRes.error.message);
      const wData = unwrapData(wRes.data) as { wallet?: WalletSummary } | null;
      const rData = unwrapData(rRes.data) as { requests?: WithdrawRequest[] } | null;
      setSummary(
        wData?.wallet ?? {
          availableInr: 0,
          totalEarnedInr: 0,
          totalWithdrawnInr: 0,
          pendingWithdrawInr: 0,
        },
      );
      setRequests(Array.isArray(rData?.requests) ? rData!.requests : []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Unable to load wallet requests.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitWithdraw = async () => {
    setFormErr("");
    setFormOk("");
    const n = Math.floor(Number(amount));
    if (!Number.isFinite(n) || n < 1) {
      setFormErr("Enter a valid amount of at least ₹1.");
      return;
    }
    if (summary && n > summary.availableInr) {
      setFormErr(`You can withdraw up to ${inr(summary.availableInr)}.`);
      return;
    }
    const res = await api.wallet.requestWithdraw(n);
    if (res.error) {
      setFormErr(res.error.message);
      return;
    }
    setAmount("");
    setFormOk("Withdrawal request submitted. Kalzo will process it manually.");
    await load();
  };

  if (err) return <p className="kl-error">{err}</p>;
  if (!summary) return <p>Loading…</p>;

  return (
    <>
      <header className="kw-header">
        <div className="kw-header-icon-box" aria-hidden="true">
          <Landmark size={24} />
        </div>
        <div className="kw-header-text">
          <span className="kw-header-kicker">TREASURY WITHDRAWAL REQUISITIONS</span>
          <h1 className="kw-header-title">Bank Payout Requests</h1>
          <p className="kw-header-sub">
            Requisition bank transfers from your unlocked wallet balance to your registered account.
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
              <Clock size={18} aria-hidden="true" />
            </div>
            <p className="kw-vault-label">Pending Withdrawals</p>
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

      {busy && <p className="kl-note">Refreshing requests…</p>}

      {/* Withdrawal Form */}
      <div className="kw-request-box">
        <h3 className="kw-section-heading">Request Bank Withdrawal</h3>
        <p style={{ margin: "0 0 16px", color: "#5a4535", fontSize: "14.5px", lineHeight: "1.5" }}>
          Withdrawals are dispatched manually via NEFT/IMPS by Kalzo administration into your verified bank account.
        </p>

        <div className="kw-form-group">
          <label className="kw-form-label">Amount to withdraw (INR) *</label>
          <div className="kw-input-wrap">
            <span className="kw-currency-prefix">₹</span>
            <input
              type="number"
              min={1}
              max={summary.availableInr || undefined}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`Max ${summary.availableInr}`}
              className="kw-amount-input"
            />
          </div>

          {summary.availableInr > 0 && (
            <div className="kw-preset-chips">
              {summary.availableInr >= 500 && (
                <button
                  type="button"
                  className="kw-preset-chip"
                  onClick={() => setAmount("500")}
                >
                  ₹500
                </button>
              )}
              {summary.availableInr >= 1000 && (
                <button
                  type="button"
                  className="kw-preset-chip"
                  onClick={() => setAmount("1000")}
                >
                  ₹1,000
                </button>
              )}
              <button
                type="button"
                className="kw-preset-chip"
                onClick={() => setAmount(String(summary.availableInr))}
              >
                All Available (₹{summary.availableInr.toLocaleString("en-IN")})
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="kw-submit-btn"
          disabled={summary.availableInr < 1}
          onClick={() => void submitWithdraw()}
        >
          <span>SUBMIT WITHDRAWAL REQUISITION</span>
          <span className="kw-btn-arrow" aria-hidden="true">→</span>
        </button>

        {formErr && (
          <div role="alert" className="kl-alert-banner kl-alert-banner-error" style={{ margin: "14px 0 0" }}>
            <span>{formErr}</span>
            <button
              type="button"
              className="kl-alert-close-btn"
              onClick={() => setFormErr("")}
              aria-label="Dismiss error"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        )}
        {formOk && (
          <div role="status" className="kl-alert-banner kl-alert-banner-success" style={{ margin: "14px 0 0" }}>
            <span>{formOk}</span>
            <button
              type="button"
              className="kl-alert-close-btn"
              onClick={() => setFormOk("")}
              aria-label="Dismiss notice"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <h2 className="kw-section-heading">Requisition Ledger & Status</h2>
      {requests.length === 0 ? (
        <p className="kl-note">No withdrawal requests filed yet.</p>
      ) : (
        <ul className="kw-voucher-list">
          {requests.map((r) => {
            const isPaid = r.status.toLowerCase().includes("paid") || r.status.toLowerCase().includes("approved");
            const isRejected = r.status.toLowerCase().includes("reject");
            const pillClass = isPaid
              ? "kw-status-pill--paid"
              : isRejected
                ? "kw-status-pill--rejected"
                : "kw-status-pill--pending";
            return (
              <li key={r.id} className="kw-voucher">
                <div className="kw-voucher-top">
                  <span className="kw-voucher-date">
                    <CalendarDays size={13} aria-hidden="true" />
                    {new Date(r.createdAt).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                      dateStyle: "medium",
                      timeStyle: "short",
                    })} IST
                  </span>
                  <span className="kc-correspondence-archive-id">
                    DOCKET #{r.id.slice(0, 8).toUpperCase()}
                  </span>
                </div>
                <div className="kw-voucher-main">
                  <span className="kw-voucher-amount">{inr(r.amountInr)}</span>
                  <span className={`kw-status-pill ${pillClass}`}>
                    {r.status.replaceAll("_", " ")}
                  </span>
                </div>
                {r.adminRemark ? (
                  <div className="kw-voucher-remark">
                    <strong>Admin Note:</strong> {r.adminRemark}
                  </div>
                ) : null}
                {r.paidAt ? (
                  <p className="kw-voucher-paid-date">
                    ✓ Paid to bank on {new Date(r.paidAt).toLocaleDateString("en-IN", {
                      dateStyle: "medium",
                    })}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
