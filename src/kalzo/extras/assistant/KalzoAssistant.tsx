import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { ArrowLeft, Check, ChevronDown, Headset, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { api, getAuthToken, getStoredUser, unwrapData } from "@/lib/api";
import { FAQS } from "@/lib/faqs";
import { KALZO_CONTACT } from "@/lib/contacts";
import "./assistant.css";

type Role = "CUSTOMER" | "ARTIST" | "GUEST" | "OTHER";
/** The panel always opens on FAQs; "Chat with AI" switches to the assistant. */
type View = "faqs" | "chat" | "thanks";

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

/** WhatsApp glyph (lucide has no brand icons). */
function WhatsAppIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.05-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35M12.05 21.5h-.01a9.43 9.43 0 0 1-4.8-1.32l-.35-.2-3.57.93.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.01c0-5.2 4.24-9.44 9.45-9.44 2.52 0 4.89.99 6.67 2.77a9.37 9.37 0 0 1 2.76 6.68c0 5.2-4.24 9.43-9.44 9.43m8.04-17.47A11.3 11.3 0 0 0 12.05.7C5.78.7.68 5.8.68 12.06c0 2 .52 3.95 1.52 5.67L.58 23.3l5.7-1.5a11.3 11.3 0 0 0 5.76 1.47h.01c6.27 0 11.37-5.1 11.37-11.37 0-3.04-1.18-5.89-3.33-8.04" />
    </svg>
  );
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
  const [view, setView] = useState<View>("faqs");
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
  }, [open]);

  // Focus the composer whenever the chat view is shown.
  useEffect(() => {
    if (!open || view !== "chat") return;
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [open, view]);

  // "Yes, I'm satisfied" → short thank-you, then close.
  useEffect(() => {
    if (view !== "thanks") return;
    const t = setTimeout(() => {
      setOpen(false);
      setView("faqs");
      fabRef.current?.focus();
    }, 1600);
    return () => clearTimeout(t);
  }, [view]);

  // Keep the newest message in view.
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, sending, open, view]);

  const close = useCallback(() => {
    setOpen(false);
    fabRef.current?.focus();
  }, []);

  const openPanel = useCallback(() => {
    setView("faqs");
    setOpen(true);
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
            {view === "chat" ? (
              <button
                type="button"
                className="kas-icon-btn kas-back"
                onClick={() => setView("faqs")}
                aria-label="Back to FAQs"
                title="Back to FAQs"
              >
                <ArrowLeft size={18} aria-hidden="true" />
              </button>
            ) : (
              <span className="kas-seal" aria-hidden="true">K</span>
            )}
            <div className="kas-head-text">
              <span className="kas-overline">✦ Kalzo Desk ✦</span>
              <h2 id="kas-title">{view === "chat" ? "Ask Kalzo AI" : "How can we help?"}</h2>
              <p>
                {view === "chat"
                  ? "Instant answers about bookings, payments and payouts"
                  : "Answers to the questions we hear most"}
              </p>
            </div>
            <div className="kas-head-actions">
              {view === "chat" && turns.length > 0 && (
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
              <a
                className="kas-icon-btn kas-wa"
                href={KALZO_CONTACT.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Chat with Kalzo on WhatsApp (${KALZO_CONTACT.displayPhone})`}
                title="Chat on WhatsApp"
              >
                <WhatsAppIcon size={18} />
              </a>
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

          {view === "faqs" && (
            <>
              <div className="kas-faqs">
                <p className="kas-faqs-lead">Frequently asked questions</p>
                {FAQS.map(([q, a]) => (
                  <details key={q} className="kas-faq">
                    <summary>
                      <span>{q}</span>
                      <ChevronDown size={16} className="kas-faq-chev" aria-hidden="true" />
                    </summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
              <div className="kas-faq-actions">
                <p>Did this answer your question?</p>
                <div>
                  <button
                    type="button"
                    className="kas-choice"
                    onClick={() => setView("thanks")}
                  >
                    <Check size={15} aria-hidden="true" />
                    Yes, I’m satisfied
                  </button>
                  <button
                    type="button"
                    className="kas-choice kas-choice--ai"
                    onClick={() => setView("chat")}
                  >
                    <Sparkles size={15} aria-hidden="true" />
                    Chat with AI
                  </button>
                </div>
              </div>
            </>
          )}

          {view === "thanks" && (
            <div className="kas-thanks" role="status">
              <span className="kas-thanks-seal" aria-hidden="true">
                <Check size={26} />
              </span>
              <h3>Glad we could help!</h3>
              <p>Tap the headset any time you need us again.</p>
            </div>
          )}

          {view === "chat" && (
          <>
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
          </>
          )}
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
        onClick={() => (open ? close() : openPanel())}
      >
        {open ? <X size={24} /> : <Headset size={26} />}
      </button>
    </>
  );
}
