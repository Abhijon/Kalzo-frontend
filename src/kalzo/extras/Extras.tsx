import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { FEE_TIERS, bookingMoney } from "./fees";
import { checkMessage } from "./moderation";
import { api, getAuthToken, getStoredUser, unwrapData } from "@/lib/api";
import { PatronGate } from "./PatronGate";
import { openActionGuardModal, closeActionGuardModal } from "./JoinArtistModal";

export type FlowInfo = {
  name: string;
  first: string;
  city: string;
  unit: string;
  rate: number;
  travel: number;
  /** Performance + travel + stay (artist earnings / booking amountInr). */
  subtotal: number;
  qtyText: string;
  /** Optional: same numbers used when sealing the invitation (preferred). */
  fee?: number;
  patronPays?: number;
  advance?: number;
  balance?: number;
  artistReceives?: number;
};
const inr = (n: number) => "₹" + n.toLocaleString("en-IN");

export function OffPlatformWarning({
  onOk,
  busy,
}: {
  onOk: () => void;
  busy?: boolean;
}) {
  return (
    <div className="kx-modal" role="dialog" aria-modal="true" aria-labelledby="kx-warn-title">
      <div className="kx-modal-card">
        <p className="kx-eyebrow">BEFORE YOU TALK</p>
        <h3 id="kx-warn-title" className="kx-h3">
          Keep every deal on Kalzo
        </h3>
        <p>
          Sharing phone numbers, asking to “talk after this call”, or booking offline is not
          allowed. Such messages are flagged for review and can lead to{" "}
          <b>account suspension</b>.
        </p>
        <p className="kx-small">Your money is only protected when you book and pay on Kalzo.</p>
        <button className="kx-btn" onClick={onOk} disabled={busy}>
          {busy ? "OPENING…" : "I UNDERSTAND"}
        </button>
      </div>
    </div>
  );
}

type Msg = { from: "me" | "them"; text: string; flag?: string | undefined };

export function KalzoTalk({
  info,
  artistId = "",
  isSample = false,
}: {
  info?: FlowInfo;
  artistId?: string;
  isSample?: boolean;
}) {
  const nav = useNavigate();
  const [mode, setMode] = useState<"none" | "chat" | "call">("none");
  const [warned, setWarned] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [call, setCall] = useState<"idle" | "ringing" | "live" | "ended">("idle");
  const [secs, setSecs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [askAuth, setAskAuth] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  if (!info) return null;

  const vendor = info.unit !== "hour";

  const openChatRoom = async () => {
    if (!artistId || isSample) {
      setWarned(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await api.conversations.open(artistId);
      if (res.error) throw new Error(res.error.message);
      const data = unwrapData(res.data) as { id?: string; conversation?: { id?: string } };
      const conversationId = data.id || data.conversation?.id;
      if (!conversationId) throw new Error("Could not open chat.");
      await nav({
        to: "/conversations/$conversationId",
        params: { conversationId },
        search: { from: "profile", artist: artistId },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open chat.");
      setWarned(true);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!askAuth) return;
    const subRes = api.auth.onAuthStateChange((_e, s) => {
      if (!s?.user) return;
      setAskAuth(false);
      // Keep mode=chat so the off-platform warning shows next.
    });
    return () => subRes.data?.subscription?.unsubscribe();
  }, [askAuth]);

  const open = (m: "chat" | "call") => {
    const token = getAuthToken();
    const user = getStoredUser();
    if (m === "chat" && (!token || !user)) {
      setMode(m);
      setAskAuth(true);
      return;
    }
    if (m === "chat" && user) {
      const role = (user.role as string | undefined)?.toUpperCase();
      if (role === "ARTIST") {
        openActionGuardModal({
          icon: "music",
          eyebrow: "NOTICE · HOUSE OF KALZO",
          title: "Patron Feature",
          description:
            "Artist-to-artist messaging is not enabled. Inquiries can be submitted by patrons directly from their Kalzo account.",
          primaryButton: {
            label: "UNDERSTOOD",
            onClick: () => closeActionGuardModal(),
          },
        });
        return;
      }
    }
    setWarned(false);
    setMode(m);
  };

  const onUnderstand = () => {
    if (mode === "chat") {
      void openChatRoom();
      return;
    }
    setWarned(true);
  };

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    const flag = checkMessage(text) || undefined;
    setMsgs((m) => [
      ...m,
      { from: "me", text, flag },
      {
        from: "them",
        text: flag
          ? "Let’s keep everything on Kalzo please — that’s how both of us stay protected."
          : `Thank you! Happy to discuss — share the event details and I’ll confirm the plan here.`,
      },
    ]);
    setDraft("");
  };

  const startCall = () => {
    setCall("ringing");
    setSecs(0);
    setTimeout(() => {
      setCall("live");
      timer.current = setInterval(() => setSecs((s) => s + 1), 1000);
    }, 1600);
  };

  const endCall = () => {
    if (timer.current) clearInterval(timer.current);
    setCall("ended");
  };

  return (
    <div className="kx-panel">
      {askAuth && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="relative max-h-[92vh] w-full max-w-[640px] overflow-y-auto">
            <PatronGate
              onBack={() => {
                setAskAuth(false);
                setMode("none");
              }}
            />
          </div>
        </div>
      )}
      {mode !== "none" && !warned && !askAuth && (
        <OffPlatformWarning onOk={onUnderstand} busy={busy} />
      )}
      <p className="kx-eyebrow">TALK BEFORE YOU BOOK</p>
      <h3 className="kx-h3">Chat or call {info.first} through Kalzo</h3>
      <div className="kx-terms">
        <div>
          <span className="kx-k">PRICE</span>{" "}
          {vendor ? (
            <>
              Starting from <b>{inr(info.rate)}</b>{" "}
              {info.unit === "plate" ? "per plate" : "per event"} — final price depends on the work
              (e.g. number of balloons or dishes), so discuss it first.
            </>
          ) : (
            <>
              <b>{inr(info.rate)}</b> per hour
            </>
          )}
        </div>
        <div>
          <span className="kx-k">TRAVEL &amp; STAY</span>{" "}
          {info.travel === 0 ? (
            <>
              Not needed — {info.first} is already in {info.city}.
            </>
          ) : (
            <>
              Excluded from the rate · {inr(info.travel)} travel &amp; stay added.
            </>
          )}
        </div>
      </div>
      <div className="kx-row">
        <button
          className={"kx-btn" + (mode === "chat" ? "" : " kx-ghost")}
          onClick={() => open("chat")}
          disabled={busy}
        >
          CHAT
        </button>
        <button
          className={"kx-btn" + (mode === "call" ? "" : " kx-ghost")}
          onClick={() => open("call")}
          disabled={busy}
        >
          SCHEDULE VIRTUAL CALL
        </button>
      </div>
      {error ? (
        <p className="kx-small" role="alert">
          {error}
        </p>
      ) : null}
      {mode === "chat" && warned && (
        <div className="kx-chat">
          {isSample ? (
            <p className="kx-small">
              Sample artists can’t open a live chat. Choose a verified artist to message on Kalzo.
            </p>
          ) : (
            <>
              <div className="kx-msgs" aria-live="polite">
                {msgs.length === 0 && (
                  <p className="kx-small">
                    Ask about timings, songs, or setup. Try typing a phone number to see the safety
                    check.
                  </p>
                )}
                {msgs.map((m, i) => (
                  <div key={i} className={"kx-msg " + (m.from === "me" ? "kx-me" : "kx-them")}>
                    {m.text}
                    {m.flag && (
                      <span className="kx-flag">
                        ⚑ Flagged for review · {m.flag}. Taking deals outside Kalzo can suspend your
                        account.
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <form
                className="kx-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                <input
                  className="kx-input"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Message ${info.first}…`}
                  aria-label="Message"
                />
                <button className="kx-btn" type="submit">
                  SEND
                </button>
              </form>
            </>
          )}
        </div>
      )}
      {mode === "call" && warned && (
        <div className="kx-call">
          <p className="kx-small">
            Neither side sees the other’s real number. Calls connect through a Kalzo line and may be
            recorded for safety.
          </p>
          {call === "idle" && (
            <button className="kx-btn" onClick={startCall}>
              📞 CONNECT ME TO {info.first.toUpperCase()}
            </button>
          )}
          {call === "ringing" && (
            <p>
              Connecting via Kalzo line <b>+91 80 4XXX XX21</b>…
            </p>
          )}
          {call === "live" && (
            <>
              <p>
                On call with {info.first} · {String(Math.floor(secs / 60)).padStart(2, "0")}:
                {String(secs % 60).padStart(2, "0")}
              </p>
              <button className="kx-btn" onClick={endCall}>
                END CALL
              </button>
            </>
          )}
          {call === "ended" && (
            <p>Call ended. Happy with the plan? Fill in the invitation below to book safely.</p>
          )}
        </div>
      )}
    </div>
  );
}

export function KalzoFees({ info }: { info?: FlowInfo }) {
  if (!info) return null;
  // Same layout as before; fee/advance/totals come from subtotal (not hourly rate).
  const computed = bookingMoney(info.subtotal);
  const fee = info.fee ?? computed.fee;
  const m = {
    patronPays: info.patronPays ?? computed.patronPays,
    advance: info.advance ?? computed.advance,
    balance: info.balance ?? computed.balance,
    net: info.artistReceives ?? computed.net,
  };
  return (
    <div className="kx-panel kx-wide">
      <p className="kx-eyebrow">HOW THE MONEY MOVES</p>
      <h3 className="kx-h3">Clear fees for both sides</h3>
      <div className="kx-grid2">
        <div>
          <p className="kx-k">YOU (PATRON)</p>
          <dl className="kx-dl">
            <dt>
              Performance ({info.qtyText})
              {info.travel ? " + travel & stay" : ""}
            </dt>
            <dd>{inr(info.subtotal)}</dd>
            <dt>Kalzo service fee</dt>
            <dd>{inr(fee)}</dd>
            <dt>
              <b>Pay now, 100% upfront</b>
            </dt>
            <dd>
              <b>{inr(m.patronPays)}</b>
            </dd>
          </dl>
          <p className="kx-small">Held safely by Kalzo — never sent straight to the artist.</p>
        </div>
        <div>
          <p className="kx-k">{info.first.toUpperCase()} (ARTIST)</p>
          <dl className="kx-dl">
            <dt>Booking amount</dt>
            <dd>{inr(info.subtotal)}</dd>
            {/* Fee is on the patron bill only — artist is not charged, so show ₹0 here. */}
            {/* <dt>Kalzo service fee</dt>
            <dd>{inr(0)}</dd> */}
            <dt>25% advance on reconfirming</dt>
            <dd>{inr(m.advance)}</dd>
            <dt>Balance after closing OTP</dt>
            <dd>{inr(m.balance)}</dd>
            <dt>
              <b>Artist receives</b>
            </dt>
            <dd>
              <b>{inr(m.net)}</b>
            </dd>
          </dl>
          <p className="kx-small">
            Paid into the artist’s Kalzo wallet; the advance can be withdrawn after 48 hours.
          </p>
        </div>
      </div>
      <p className="kx-k" style={{ marginTop: 16 }}>
        SERVICE FEE TIERS
      </p>
      <div className="kx-tiers">
        {FEE_TIERS.map((t) => (
          <div key={t.label} className={"kx-tier" + (fee === t.fee ? " kx-on" : "")}>
            <b>{t.label}</b>
            <span>{inr(t.fee)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
