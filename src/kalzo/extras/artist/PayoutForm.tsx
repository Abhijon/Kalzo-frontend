import { useEffect, useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import api, { artistFrom } from "@/lib/api";
import "./wallet.css";

type BankForm = {
  holder: string;
  number: string;
  ifsc: string;
  bank: string;
};

const empty: BankForm = { holder: "", number: "", ifsc: "", bank: "" };

function sameBank(a: BankForm, b: BankForm) {
  return (
    a.holder.trim() === b.holder.trim() &&
    a.number.trim() === b.number.trim() &&
    a.ifsc.trim().toUpperCase() === b.ifsc.trim().toUpperCase() &&
    a.bank.trim() === b.bank.trim()
  );
}

export function PayoutForm({ onSaved }: { onSaved?: (saved: boolean) => void }) {
  const [f, setF] = useState<BankForm>(empty);
  const [baseline, setBaseline] = useState<BankForm>(empty);
  const [hasSaved, setHasSaved] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.artists.getProfile();
      if (res.error) {
        setHasSaved(false);
        onSaved?.(false);
        return;
      }
      const a = artistFrom(res.data);
      if (!a) {
        setHasSaved(false);
        onSaved?.(false);
        return;
      }
      const holder = String(a.bank_account_holder || "").trim();
      const number = String(a.bank_account_number || "").replace(/\D/g, "");
      const ifsc = String(a.bank_ifsc || "").trim().toUpperCase();
      const bank = String(a.bank_name || "").trim();
      const next = { holder, number, ifsc, bank };
      const saved = Boolean(holder && number && ifsc && bank);
      setF(next);
      setBaseline(next);
      setHasSaved(saved);
      onSaved?.(saved);
    } catch {
      setHasSaved(false);
      onSaved?.(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  async function submit() {
    setBusy(true);
    setMsg("");
    try {
      const res = await api.artists.updateProfile({
        bankAccountHolder: f.holder.trim(),
        bankAccountNumber: f.number.trim(),
        bankIfsc: f.ifsc.trim().toUpperCase(),
        bankName: f.bank.trim(),
      });
      if (res.error) {
        setMsg(res.error.message || "Could not save bank details.");
        return;
      }
      setMsg(hasSaved ? "Bank details updated." : "Bank details saved.");
      await load();
    } catch (e) {
      setMsg(
        e instanceof Error ? e.message.replace(/^\[.*?\]\s*/, "") : "Could not save.",
      );
    } finally {
      setBusy(false);
    }
  }

  const ready = Boolean(f.holder.trim() && f.number.trim() && f.ifsc.trim() && f.bank.trim());
  const dirty = !sameBank(f, baseline);
  const canSubmit = ready && (!hasSaved || dirty);

  if (loading) return <p className="kl-note">Loading bank details…</p>;

  return (
    <div className="kw-payout-card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <span className="kw-header-kicker" style={{ margin: 0 }}>DISPATCH COORDINATES</span>
        {hasSaved && (
          <div className="kw-payout-saved-badge" style={{ margin: 0 }}>
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Verified Payout Account</span>
          </div>
        )}
      </div>

      <div className="kl-form">
        <label>
          Account holder name *
          <input
            required
            value={f.holder}
            maxLength={100}
            onChange={(e) => setF({ ...f, holder: e.target.value })}
          />
        </label>
        <label>
          Bank name *
          <input
            required
            value={f.bank}
            maxLength={100}
            onChange={(e) => setF({ ...f, bank: e.target.value })}
          />
        </label>
        <label>
          Account number *
          <input
            required
            inputMode="numeric"
            autoComplete="off"
            value={f.number}
            maxLength={18}
            onChange={(e) => setF({ ...f, number: e.target.value.replace(/\D/g, "") })}
          />
        </label>
        <label>
          IFSC code *
          <input
            required
            value={f.ifsc}
            maxLength={11}
            onChange={(e) => setF({ ...f, ifsc: e.target.value.toUpperCase() })}
          />
        </label>
      </div>
      <div className="kl-actions" style={{ marginTop: 16 }}>
        <Button variant="outline" disabled={busy || !canSubmit} onClick={() => void submit()}>
          {hasSaved ? "Update bank details" : "Save bank details"}
        </Button>
      </div>
      {msg && (
        <div role="status" className="kl-alert-banner kl-alert-banner-success" style={{ margin: "14px 0 0" }}>
          <span>{msg}</span>
          <button
            type="button"
            className="kl-alert-close-btn"
            onClick={() => setMsg("")}
            aria-label="Dismiss message"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
