import { useEffect, useState } from "react";
import { Search, Sparkles } from "lucide-react";
import { api, unwrapData } from "@/lib/api";
import { openRazorpayCheckout, RazorpayFailureError } from "./razorpay";
import { VintageNotice } from "./artist/VintageNotice";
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
  isSameArt?: boolean;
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
  const [originalDiscipline, setOriginalDiscipline] = useState<string>("");
  const [sameArtCount, setSameArtCount] = useState<number>(0);
  const [fallbackToAll, setFallbackToAll] = useState(false);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [availableDisciplines, setAvailableDisciplines] = useState<string[]>([]);
  const [catalogDisciplines, setCatalogDisciplines] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<AlternativeArtist | null>(null);
  const [refundBusy, setRefundBusy] = useState(false);
  const [confirmRefundOpen, setConfirmRefundOpen] = useState(false);
  const [notice, setNotice] = useState("");

  // Filters state — default to same_art as preferred
  const [searchQuery, setSearchQuery] = useState("");
  const [activeDiscipline, setActiveDiscipline] = useState("same_art");

  const load = async (q?: string, disc?: string) => {
    setLoading(true);
    setErr("");
    try {
      const res = await api.bookings.alternatives(bookingId, {
        q: q !== undefined ? q : searchQuery,
        discipline: disc !== undefined ? disc : activeDiscipline,
      });
      if (res.error) {
        setErr(res.error);
        setItems([]);
        return;
      }
      const data = unwrapData<{
        alternatives?: AlternativeArtist[];
        originalDiscipline?: string;
        sameArtCount?: number;
        fallbackToAll?: boolean;
        totalCount?: number;
        availableDisciplines?: string[];
        catalogDisciplines?: string[];
      }>(res.data);

      setItems(Array.isArray(data?.alternatives) ? data.alternatives : []);
      if (data?.originalDiscipline) setOriginalDiscipline(data.originalDiscipline);
      if (typeof data?.sameArtCount === "number") setSameArtCount(data.sameArtCount);
      if (typeof data?.fallbackToAll === "boolean") setFallbackToAll(data.fallbackToAll);
      if (typeof data?.totalCount === "number") setTotalCount(data.totalCount);
      if (Array.isArray(data?.availableDisciplines)) setAvailableDisciplines(data.availableDisciplines);
      if (Array.isArray(data?.catalogDisciplines)) setCatalogDisciplines(data.catalogDisciplines);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load alternatives");
    } finally {
      setLoading(false);
    }
  };

    useEffect(() => {
      void load();
    }, [bookingId]);

    // Debounced search
    useEffect(() => {
      const t = setTimeout(() => {
        void load(searchQuery, activeDiscipline);
      }, 250);
      return () => clearTimeout(t);
    }, [searchQuery, activeDiscipline]);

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
            `Transferred to ${a.stageName || "new artist"}! ₹${Number(data.refundAmountInr ?? 0).toLocaleString("en-IN")} difference automatically refunded via Razorpay (Ref: ${data.refundRazorpayId ?? "—"}).`,
          );
        } else {
          setNotice(`Booking transferred to ${a.stageName || "new artist"}! Waiting for artist to accept.`);
        }
        onChanged();
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Reassignment failed");
      } finally {
        setBusyId(null);
      }
    };

    const executeFullRefund = async () => {
      if (refundBusy) return;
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
        setConfirmRefundOpen(false);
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

        <div className="ksag-header">
          <h3 className="ksag-title">Suggested artists</h3>
          <p className="ksag-sub">
            Your payment of <strong>₹{totalPaidInr.toLocaleString("en-IN")}</strong> stays 100% secured with Kalzo.
          </p>
        </div>

        {/* Search and Craft Filters */}
        <div className="ksag-controls">
          <div className="ksag-search-wrap">
            <Search size={16} className="ksag-search-icon" aria-hidden />
            <input
              type="search"
              className="ksag-search-input"
              placeholder="Search artist by name, craft, or city…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="ksag-filter-pills" role="tablist" aria-label="Filter by art">
            {originalDiscipline && (
              <button
                type="button"
                className={`ksag-pill ${activeDiscipline === "same_art" ? "ksag-pill--active" : ""}`}
                onClick={() => setActiveDiscipline("same_art")}
              >
                <Sparkles size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
                Same craft ({originalDiscipline})
                {sameArtCount > 0 ? ` · ${sameArtCount}` : ""}
              </button>
            )}
            <button
              type="button"
              className={`ksag-pill ${activeDiscipline === "all" ? "ksag-pill--active" : ""}`}
              onClick={() => setActiveDiscipline("all")}
            >
              All available {totalCount > 0 ? `(${totalCount})` : ""}
            </button>
            {(catalogDisciplines.length > 0 ? catalogDisciplines : availableDisciplines)
              .filter((d) => d.toLowerCase() !== originalDiscipline.toLowerCase())
              .map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`ksag-pill ${activeDiscipline.toLowerCase() === d.toLowerCase() ? "ksag-pill--active" : ""}`}
                  onClick={() => setActiveDiscipline(d)}
                >
                  {d}
                </button>
              ))}
          </div>
        </div>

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

        {!loading && originalDiscipline && activeDiscipline === "same_art" && fallbackToAll && items.length > 0 && (
          <div className="ksag-info-callout" role="status">
            <Sparkles size={16} style={{ color: "#b08d57", flexShrink: 0, marginTop: 2 }} aria-hidden />
            <p>
              No other <strong>{originalDiscipline}</strong> artists are open on this date.
              Showing {items.length} verified available artist{items.length > 1 ? "s" : ""} in other disciplines for your event below. You can also explore any other category above.
            </p>
          </div>
        )}

        {!loading && items.length === 0 ? (
          <div className="ksag-empty-plaque">
            <div className="ksag-empty-seal" aria-hidden="true">
              <span>❦</span>
            </div>
            <h4 className="ksag-empty-title">
              {searchQuery
                ? "No matching artists found"
                : activeDiscipline !== "all" && activeDiscipline !== "same_art"
                  ? `No ${activeDiscipline} available on this date`
                  : "No alternative artists available on this date"}
            </h4>
            <p className="ksag-empty-lead">
              {searchQuery
                ? `No available artists match "${searchQuery}" for this event date. Try clearing your search query or choosing another craft category.`
                : "All verified artists in our ledger are currently committed on this date. Your payment is 100% safeguarded by Kalzo."}
            </p>
            {searchQuery || (activeDiscipline !== "all" && totalCount > 0) ? (
              <button
                type="button"
                className="ksag-empty-reset"
                onClick={() => {
                  setSearchQuery("");
                  setActiveDiscipline("all");
                }}
              >
                Clear filters & show all categories
              </button>
            ) : null}
          </div>
        ) : (
          <ul className="ksag-grid">
            {items.map((a) => {
              const badge = badgeFor(a);
              return (
                <li key={a.artistProfileId} className={`ksag-card ${a.isSameArt ? "ksag-card--preferred" : ""}`}>
                  <div className="ksag-photo">
                    {a.photoUrl ? (
                      <img src={a.photoUrl} alt="" />
                    ) : (
                      <span>{(a.stageName || "K").slice(0, 1)}</span>
                    )}
                  </div>
                  <div className="ksag-meta-row">
                    <span className="ksag-craft">{a.discipline || "Artist"}</span>
                    {a.isSameArt && (
                      <span className="ksag-preferred-tag">
                        <Sparkles size={11} aria-hidden /> Same craft
                      </span>
                    )}
                  </div>
                  <h4 className="ksag-name">{a.stageName || "Kalzo artist"}</h4>
                  <p className="ksag-city">{a.baseCity || "Pan-India"}</p>
                  <p className="ksag-rate">
                    <strong>₹{a.totalRateInr.toLocaleString("en-IN")}</strong>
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
                    onClick={() => setSelectedTarget(a)}
                  >
                    {busyId === a.artistProfileId ? "Transferring…" : "Select artist"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Instant Full Refund Section */}
        <div className="ksag-refund-section">
          <div className="ksag-refund-divider">
            <span className="ksag-refund-divider-ornament">❦</span>
            <span>Safe-keeping guarantee & refund</span>
            <span className="ksag-refund-divider-ornament">❦</span>
          </div>

          <div className="ksag-refund-plaque">
            <div className="ksag-refund-plaque-head">
              <span className="ksag-refund-wax" aria-hidden="true">K</span>
              <div className="ksag-refund-plaque-text">
                <h4 className="ksag-refund-title">Instant Full Refund Guarantee</h4>
                <p className="ksag-refund-sub">
                  Your payment of <strong>₹{totalPaidInr.toLocaleString("en-IN")}</strong> is 100% secured. If you prefer not to reassign to another artist, you can cancel right now for an immediate refund.
                </p>
              </div>
            </div>

            <button
              type="button"
              className="kl-btn kl-btn-wax ksag-refund-btn"
              disabled={refundBusy}
              onClick={() => setConfirmRefundOpen(true)}
            >
              <span className="kl-btn-wax-k" aria-hidden="true">K</span>
              <span>
                {refundBusy
                  ? "PROCESSING INSTANT REFUND…"
                  : `CANCEL & INSTANT FULL REFUND · ₹${totalPaidInr.toLocaleString("en-IN")}`}
              </span>
            </button>

            <p className="ksag-refund-micro">
              Refunds are dispatched immediately via Razorpay directly to your original payment method. Banks credit within 5–7 business days.
            </p>
          </div>
        </div>

        <VintageNotice
          open={Boolean(selectedTarget)}
          onOpenChange={(open) => !open && setSelectedTarget(null)}
          kicker="House of Kalzo · Reassignment"
          tone={selectedTarget?.priceTag === "refund_difference" ? "success" : "info"}
          title={`Reassign to ${selectedTarget?.stageName || "this artist"}?`}
          description={
            <div style={{ display: "grid", gap: "8px" }}>
              <p style={{ margin: 0 }}>
                Transfer your booking invitation to <strong>{selectedTarget?.stageName}</strong> ({selectedTarget?.discipline || "Artist"} · {selectedTarget?.baseCity || "Pan-India"}).
              </p>
              {selectedTarget?.priceTag === "refund_difference" ? (
                <p style={{ margin: 0, color: "#2d6a4f", fontWeight: 600 }}>
                  ✦ A price difference of ₹{Math.abs(selectedTarget.priceDiffInr).toLocaleString("en-IN")} will be refunded immediately via Razorpay to your original payment method.
                </p>
              ) : selectedTarget?.priceTag === "pay_difference" ? (
                <p style={{ margin: 0, color: "#8a5828", fontWeight: 600 }}>
                  ✦ A secure Razorpay checkout will open to complete the price difference of ₹{selectedTarget.priceDiffInr.toLocaleString("en-IN")}.
                </p>
              ) : (
                <p style={{ margin: 0, color: "#6b5246", fontStyle: "italic" }}>
                  ✦ Equal fee structure. No extra payment or refund is needed.
                </p>
              )}
            </div>
          }
          confirmLabel={
            busyId
              ? "Transferring…"
              : selectedTarget?.priceTag === "pay_difference"
                ? `Pay difference · ₹${selectedTarget.priceDiffInr.toLocaleString("en-IN")}`
                : selectedTarget?.priceTag === "refund_difference"
                  ? `Transfer & claim ₹${Math.abs(selectedTarget.priceDiffInr).toLocaleString("en-IN")} refund`
                  : "Confirm & transfer invitation"
          }
          cancelLabel="Keep browsing"
          onConfirm={() => {
            if (selectedTarget) {
              const target = selectedTarget;
              setSelectedTarget(null);
              void selectArtist(target);
            }
          }}
        />

        <VintageNotice
          open={confirmRefundOpen}
          onOpenChange={setConfirmRefundOpen}
          kicker="Safe-Keeping & Refund"
          tone="warn"
          title="Cancel Invitation & Refund?"
          description={
            <div style={{ display: "grid", gap: "8px" }}>
              <p style={{ margin: 0 }}>
                Cancel this booking and refund <strong>₹{totalPaidInr.toLocaleString("en-IN")}</strong> immediately via Razorpay to your original payment method?
              </p>
              <p style={{ margin: 0, fontSize: "14px", fontStyle: "italic", color: "#6b5246" }}>
                Funds are dispatched instantly by Razorpay. Banks typically reflect the credit within 5–7 business days.
              </p>
            </div>
          }
          confirmLabel={refundBusy ? "Processing refund…" : `Confirm & refund ₹${totalPaidInr.toLocaleString("en-IN")}`}
          cancelLabel="Keep invitation"
          onConfirm={() => void executeFullRefund()}
        />
      </section>
    );
  }
