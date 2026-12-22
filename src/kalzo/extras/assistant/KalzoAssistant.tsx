import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Headset, RotateCcw, Send, X } from "lucide-react";
import { api, getAuthToken, getStoredUser, unwrapData } from "@/lib/api";
import "./assistant.css";

type Role = "CUSTOMER" | "ARTIST" | "GUEST" | "OTHER";

/** The assistant only answers questions; it never raises tickets or takes actions. */
type Turn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Failed request — shown with a retry, never sent back to the model. */
  error?: boolean;
};

const STORAGE_KEY = "kalzo_assistant_chat_v1";
const MAX_INPUT = 1000;
/** Matches the backend's per-request window. */
const MAX_HISTORY = 12;

const STARTERS: Record<Role, string[]> = {
  CUSTOMER: [
    "How do arrival and closing codes work?",
    "What is the Kalzo service fee?",
    "My artist declined — what now?",
    "How do I raise a support ticket?",
  ],
  ARTIST: [
    "How do I get my profile verified?",
    "When do I get paid?",
    "How do arrival and closing codes work?",
    "How do I raise a support ticket?",
  ],
  GUEST: [
    "How does booking an artist work?",
    "How do I join as an artist?",
    "What is the Kalzo service fee?",
    "How do I contact Kalzo?",
  ],
  OTHER: ["How does Kalzo work?", "How do I raise a support ticket?"],
};

function readRole(): Role {
  if (!getAuthToken()) return "GUEST";
  const role = String(getStoredUser()?.role ?? "").toUpperCase();
  if (role === "CUSTOMER" || role === "ARTIST") return role;
  return role ? "OTHER" : "GUEST";
}

function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** **bold** → <strong>, safely (no HTML injection). */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      <strong key={i}>{part.slice(2, -2)}</strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** Paragraphs + "- " bullet lists, the only formatting the assistant is told to use. */
function RichText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (!bullets.length) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`}>
        {bullets.map((b, i) => (
          <li key={i}>{inline(b)}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };
  for (const line of text.split("\n")) {
    const t = line.trim();
    const bullet = t.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      bullets.push(bullet[1]!);
      continue;
    }
    flush();
    if (t) blocks.push(<p key={`p-${blocks.length}`}>{inline(t)}</p>);
  }
  flush();
  return <>{blocks}</>;
}

export function KalzoAssistant() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [role, setRole] = useState<Role>("GUEST");
  const [restored, setRestored] = useState(false);

  const fabRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  // Restore the chat for this browser tab (client-only).
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
      if (Array.isArray(saved)) setTurns(saved as Turn[]);
    } catch {
      /* ignore broken storage */
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(turns.slice(-30)));
    } catch {
      /* storage full or blocked */
    }
  }, [turns, restored]);

  useEffect(() => {
    if (!open) return;
    setRole(readRole());
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [open]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, sending, open]);

  const close = useCallback(() => {
    setOpen(false);
    fabRef.current?.focus();
  }, []);

  const ask = useCallback(
    async (history: Turn[]) => {
      setSending(true);
      const res = await api.support.assistantChat({
        messages: history
          .filter((t) => !t.error)
          .slice(-MAX_HISTORY)
          .map(({ role: r, content }) => ({ role: r, content })),
        page: pathname,
      });
      setSending(false);

      if (res.error) {
        setTurns([
          ...history,
          {
            id: newId(),
            role: "assistant",
            content:
              res.error.status === 0
                ? "You seem to be offline. Check your connection and try again."
                : res.error.message || "Something went wrong. Please try again.",
            error: true,
          },
        ]);
        return;
      }

      const data = unwrapData(res.data) as { reply?: string } | null;
      setTurns([
        ...history,
        {
          id: newId(),
          role: "assistant",
          content: data?.reply?.trim() || "Sorry, I couldn't put an answer together. Please try again.",
        },
      ]);
    },
    [pathname],
  );

  function send(text: string) {
    const content = text.trim().slice(0, MAX_INPUT);
    if (!content || sending) return;
    const history = [
      ...turns.filter((t) => !t.error),
      { id: newId(), role: "user" as const, content },
    ];
    setTurns(history);
    setDraft("");
    void ask(history);
  }

  function retry() {
    if (sending) return;
    const history = turns.filter((t) => !t.error);
    setTurns(history);
    void ask(history);
  }

  function resetChat() {
    if (sending) return;
    setTurns([]);
    setDraft("");
    inputRef.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(draft);
    }
  }

  return (
    <>
      {open && (
        <section
          id="kalzo-assistant"
          className="kas-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="kas-title"
          onKeyDown={(e) => e.key === "Escape" && close()}
        >
          <header className="kas-head">
            <span className="kas-seal" aria-hidden="true">K</span>
            <div className="kas-head-text">
              <span className="kas-overline">✦ Kalzo Desk ✦</span>
              <h2 id="kas-title">How can we help?</h2>
              <p>Instant answers about bookings, payments and payouts</p>
            </div>
            <div className="kas-head-actions">
              {turns.length > 0 && (
                <button
                  type="button"
                  className="kas-icon-btn"
                  onClick={resetChat}
                  disabled={sending}
                  aria-label="Start a new chat"
                  title="New chat"
                >
                  <RotateCcw size={16} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="kas-icon-btn"
                onClick={close}
                aria-label="Close help chat"
                title="Close"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div className="kas-log" ref={logRef} aria-live="polite" aria-busy={sending}>
            <div className="kas-msg kas-msg--bot">
              <div className="kas-bubble">
                <p>
                  Namaste! I'm the Kalzo Desk assistant. Ask me about bookings, payments, codes,
                  payouts or your profile — in English or Hindi.
                </p>
              </div>
            </div>

            {turns.length === 0 && (
              <div className="kas-starters" aria-label="Suggested questions">
                {STARTERS[role].map((q) => (
                  <button key={q} type="button" className="kas-chip" onClick={() => send(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}

            {turns.map((t) => (
              <div
                key={t.id}
                className={`kas-msg ${t.role === "user" ? "kas-msg--me" : "kas-msg--bot"}`}
              >
                <div className={`kas-bubble ${t.error ? "kas-bubble--error" : ""}`}>
                  {t.role === "user" ? <p>{t.content}</p> : <RichText text={t.content} />}
                  {t.error && (
                    <button type="button" className="kas-retry" onClick={retry} disabled={sending}>
                      <RotateCcw size={13} aria-hidden="true" /> Try again
                    </button>
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="kas-msg kas-msg--bot">
                <div className="kas-bubble kas-typing" aria-label="Assistant is typing">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}
          </div>

          <form
            className="kas-compose"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <textarea
              ref={inputRef}
              className="kas-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Type your question…"
              aria-label="Your question"
              rows={1}
              maxLength={MAX_INPUT}
            />
            <button
              type="submit"
              className="kas-send"
              disabled={!draft.trim() || sending}
              aria-label="Send"
            >
              <Send size={17} aria-hidden="true" />
            </button>
          </form>
          <p className="kas-foot">
            AI answers can be wrong. Never share OTPs, arrival or closing codes, or bank details
            here.
          </p>
        </section>
      )}

      <button
        ref={fabRef}
        type="button"
        className={`kf-fab ${open ? "kf-fab--open" : ""}`}
        aria-label={open ? "Close help chat" : "AI help and support"}
        title={open ? "Close" : "AI help & support"}
        aria-expanded={open}
        aria-controls="kalzo-assistant"
        onClick={() => (open ? close() : setOpen(true))}
      >
        {open ? <X size={24} /> : <Headset size={26} />}
      </button>
    </>
  );
}
