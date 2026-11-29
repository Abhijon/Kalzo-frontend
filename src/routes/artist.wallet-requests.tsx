import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { api, unwrapData } from "@/lib/api";
import { kalzoHead } from "@/lib/routeHead";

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
      <div className="ka-wallet">
        <div>
          <small>Available balance</small>
          <strong>{inr(summary.availableInr)}</strong>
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
        Request a payout from your available wallet balance. Kalzo admin pays manually and updates
        the request status.
      </p>

      {busy && <p className="kl-note">Refreshing…</p>}

      <h2>Request withdrawal</h2>
      <div className="kl-form">
        <label>
          Amount (INR) *
          <input
            type="number"
            min={1}
            max={summary.availableInr || undefined}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={`Max ${summary.availableInr}`}
          />
        </label>
      </div>
      <div className="kl-actions">
        <button
          type="button"
          className="kx-btn"
          disabled={summary.availableInr < 1}
          onClick={() => void submitWithdraw()}
        >
          Submit request
        </button>
      </div>
      {formErr && <p className="kl-error">{formErr}</p>}
      {formOk && <p className="kl-note">{formOk}</p>}

      <h2>Your requests</h2>
      {requests.length === 0 ? (
        <p className="kl-note">No withdrawal requests yet.</p>
      ) : (
        <ul className="ka-notes">
          {requests.map((r) => (
            <li key={r.id}>
              <small>{new Date(r.createdAt).toLocaleString("en-IN")}</small>
              <strong>
                {inr(r.amountInr)} · {r.status.replaceAll("_", " ")}
              </strong>
              {r.adminRemark ? <p>Admin note: {r.adminRemark}</p> : null}
              {r.paidAt ? <p>Paid on {new Date(r.paidAt).toLocaleString("en-IN")}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
