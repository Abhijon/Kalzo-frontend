import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  MessageSquare,
  CircleCheck,
  KeyRound,
  CreditCard,
  RotateCcw,
  Wallet,
  Clapperboard,
  ScanFace,
  Headset,
  ArrowRight,
  ArrowLeft,
  Phone,
  Mail,
  Feather,
  ScrollText,
} from "lucide-react";
import { AccountShell } from "@/kalzo/extras/AccountShell";
import { Button } from "@/components/ui/button";
import { SUPPORT_CATEGORIES } from "@/kalzo/extras/launchRules";
import { kalzoHead } from "@/lib/routeHead";
import { KALZO_CONTACT } from "@/lib/contacts";
import { api, unwrapData } from "@/lib/api";
import "@/kalzo/extras/support/support.css";

const icons = [
  MessageSquare,
  CalendarDays,
  CircleCheck,
  KeyRound,
  CreditCard,
  RotateCcw,
  Wallet,
  Clapperboard,
  ScanFace,
  Headset,
];

type DeskStatus = "pending" | "resolved";
type DeskActivity = {
  id: string;
  createdAt: string;
  fromStatus: DeskStatus | null;
  toStatus: DeskStatus;
  label: string;
  reason?: string | null;
};
type DeskTicket = {
  id: string;
  number: string;
  category: string;
  subject: string;
  body: string;
  status: DeskStatus;
  createdAt: string;
  updatedAt: string;
  activity?: DeskActivity[];
};

type Tab = "raise" | "notes";

function statusLabel(status: DeskStatus) {
  return status === "pending" ? "Awaiting Kalzo" : "Closed";
}

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function statusWhen(ticket: Pick<DeskTicket, "status" | "createdAt" | "updatedAt">) {
  if (ticket.status === "resolved") {
    return `solved ${formatWhen(ticket.updatedAt || ticket.createdAt)}`;
  }
  return `opened ${formatWhen(ticket.createdAt)}`;
}

function asTicket(raw: unknown): DeskTicket | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  const status = t.status === "resolved" ? "resolved" : "pending";
  const activityRaw = Array.isArray(t.activity) ? t.activity : [];
  return {
    id: String(t.id ?? ""),
    number: String(t.number ?? ""),
    category: String(t.category ?? ""),
    subject: String(t.subject ?? ""),
    body: String(t.body ?? ""),
    status,
    createdAt: String(t.createdAt ?? t.created_at ?? ""),
    updatedAt: String(t.updatedAt ?? t.updated_at ?? ""),
    activity: activityRaw.map((a) => {
      const row = a as Record<string, unknown>;
      return {
        id: String(row.id ?? ""),
        createdAt: String(row.createdAt ?? row.created_at ?? ""),
        fromStatus: (row.fromStatus as DeskStatus | null) ?? null,
        toStatus: (row.toStatus as DeskStatus) ?? "pending",
        label: String(row.label ?? ""),
        reason: (row.reason as string | null) ?? null,
      };
    }),
  };
}

export const Route = createFileRoute("/support")({
  staticData: { sitemap: false },
  validateSearch: (s: Record<string, unknown>): { ticket?: string } => ({
    ticket: typeof s.ticket === "string" && s.ticket.trim() ? s.ticket.trim() : undefined,
  }),
  head: () =>
    kalzoHead(
      "Kalzo Desk",
      "Leave a note for Kalzo — bookings, payments, profile. Track every stamp.",
      true,
    ),
  component: () => (
    <AccountShell title="Kalzo Desk">
      <Desk />
    </AccountShell>
  ),
});

function Desk() {
  const { ticket: ticketFromPush } = Route.useSearch();
  const [tab, setTab] = useState<Tab>("raise");
  const [tickets, setTickets] = useState<DeskTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<DeskTicket | null>(null);
  const [category, setCategory] = useState<(typeof SUPPORT_CATEGORIES)[number] | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [formErr, setFormErr] = useState("");
  const [listErr, setListErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [justCreated, setJustCreated] = useState<string | null>(null);

  const pendingCount = useMemo(
    () => tickets.filter((t) => t.status === "pending").length,
    [tickets],
  );

  const loadTickets = useCallback(async () => {
    setLoadingList(true);
    setListErr("");
    const res = await api.support.listTickets({ page: 1, limit: 50 });
    if (res.error) {
      setListErr(res.error.message || "Could not load your notes.");
      setTickets([]);
      setLoadingList(false);
      return;
    }
    const data = unwrapData(res.data) as { tickets?: unknown[] } | null;
    const list = Array.isArray(data?.tickets)
      ? data!.tickets.map(asTicket).filter((t): t is DeskTicket => Boolean(t?.id))
      : [];
    setTickets(list);
    setLoadingList(false);
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  // Deep link from FCM: /support?ticket=<id> → open that note (soft nav, no full reload)
  useEffect(() => {
    if (!ticketFromPush) return;
    setTab("notes");
    setSelectedId(ticketFromPush);
  }, [ticketFromPush]);

  useEffect(() => {
    if (!selectedId) {
      setSelected(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const res = await api.support.getTicket(selectedId);
      if (cancelled) return;
      if (res.error) {
        setListErr(res.error.message || "Could not open this note.");
        return;
      }
      const data = unwrapData(res.data) as { ticket?: unknown } | null;
      const ticket = asTicket(data?.ticket);
      if (ticket) setSelected(ticket);
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const handleEmailClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const isRealMobile =
      typeof navigator !== "undefined" &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") &&
      !/Win32|Win64|MacIntel/i.test(navigator.platform || "");
    if (isRealMobile) {
      e.preventDefault();
      window.location.href = `mailto:${KALZO_CONTACT.email.toLowerCase()}`;
    }
  };

  function resetForm() {
    setCategory(null);
    setSubject("");
    setBody("");
    setFormErr("");
  }

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    if (!category) {
      setFormErr("Choose what this note is about.");
      return;
    }
    const sub = subject.trim();
    const text = body.trim();
    if (sub.length < 4) {
      setFormErr("Add a short subject.");
      return;
    }
    if (text.length < 12) {
      setFormErr("Tell us a little more about what happened.");
      return;
    }
    setBusy(true);
    setFormErr("");
    const res = await api.support.createTicket({
      category,
      subject: sub,
      body: text,
    });
    setBusy(false);
    if (res.error) {
      setFormErr(res.error.message || "Could not leave your note.");
      return;
    }
    const data = unwrapData(res.data) as { ticket?: unknown } | null;
    const ticket = asTicket(data?.ticket);
    resetForm();
    await loadTickets();
    if (ticket?.id) {
      setJustCreated(ticket.id);
      setSelectedId(ticket.id);
    }
    setTab("notes");
  }

  return (
    <div className="ks kd">
      <header className="ks-banner kd-banner">
        <div>
          <span className="ks-overline">THE KALZO DESK</span>
          <h2>Your mehfil notes stay with your account.</h2>
          <p>
            Bookings, payments, profile — leave a note here. We stamp every update. Typical reply
            within one working day.
          </p>
        </div>
        <div className="ks-seal" aria-label="Kalzo desk">
          K
        </div>
      </header>

      <div className="kd-tabs" role="tablist" aria-label="Desk sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "raise"}
          className={"kd-tab" + (tab === "raise" ? " kd-tab-on" : "")}
          onClick={() => {
            setTab("raise");
            setSelectedId(null);
          }}
        >
          <Feather size={16} aria-hidden />
          Leave a note
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "notes"}
          className={"kd-tab" + (tab === "notes" ? " kd-tab-on" : "")}
          onClick={() => setTab("notes")}
        >
          <ScrollText size={16} aria-hidden />
          Your notes
          <span className="kd-tab-count">{tickets.length}</span>
        </button>
      </div>

      {tab === "raise" && (
        <section className="kd-panel" aria-label="Leave a note">
          {!category ? (
            <>
              <div className="ks-heading">
                <h2>What brings you here?</h2>
                <span>Pick a topic</span>
              </div>
              <div className="ks-grid">
                {SUPPORT_CATEGORIES.map((c, i) => {
                  const Icon = icons[i] ?? Headset;
                  return (
                    <Button
                      variant="outline"
                      className="ks-category"
                      key={c}
                      type="button"
                      onClick={() => {
                        setCategory(c);
                        setFormErr("");
                      }}
                    >
                      <Icon />
                      <span>{c}</span>
                      <ArrowRight />
                    </Button>
                  );
                })}
              </div>
            </>
          ) : (
            <form className="kd-form" onSubmit={(e) => void submitNote(e)}>
              <button
                type="button"
                className="kd-back"
                onClick={() => {
                  setCategory(null);
                  setFormErr("");
                }}
              >
                <ArrowLeft size={16} aria-hidden />
                Choose another topic
              </button>

              <div className="kd-form-cat">
                <span className="ks-overline">ABOUT</span>
                <strong>{category}</strong>
              </div>

              <label className="kd-field">
                <span>Subject</span>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  maxLength={120}
                  placeholder="One short line — what needs help?"
                  autoFocus
                />
              </label>

              <label className="kd-field">
                <span>Your note</span>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={2000}
                  rows={6}
                  placeholder="What happened, and what would you like us to do?"
                />
              </label>

              {formErr ? (
                <p role="alert" className="kl-error">
                  {formErr}
                </p>
              ) : null}

              <div className="kd-form-actions">
                <p className="kd-hint">We’ll stamp updates on Your notes.</p>
                <Button type="submit" className="kd-submit" disabled={busy}>
                  {busy ? "Leaving note…" : "Leave note at the desk"}
                  <ArrowRight size={16} aria-hidden />
                </Button>
              </div>
            </form>
          )}
        </section>
      )}

      {tab === "notes" && (
        <section className="kd-panel" aria-label="Your notes">
          {listErr ? (
            <p role="alert" className="kl-error">
              {listErr}
            </p>
          ) : null}

          {selectedId && selected ? (
            <article className="kd-detail">
              <button
                type="button"
                className="kd-back"
                onClick={() => {
                  setSelectedId(null);
                  setSelected(null);
                }}
              >
                <ArrowLeft size={16} aria-hidden />
                All notes
              </button>

              <header className="kd-detail-head">
                <div>
                  <span className="ks-overline">NOTE {selected.number}</span>
                  <h2>{selected.subject}</h2>
                  <p>
                    {selected.category} · {statusWhen(selected)}
                  </p>
                </div>
                <span
                  className={
                    "kd-stamp" + (selected.status === "resolved" ? " kd-stamp-closed" : "")
                  }
                >
                  {statusLabel(selected.status)}
                </span>
              </header>

              {justCreated === selected.id ? (
                <p className="kd-flash" role="status">
                  Note received. Status: Awaiting Kalzo.
                </p>
              ) : null}

              <div className="kd-letter">
                <p>{selected.body}</p>
              </div>

              <div className="kd-trail">
                <h3>Desk trail</h3>
                <ol>
                  {(selected.activity ?? []).map((a) => (
                    <li key={a.id}>
                      <span
                        className={
                          "kd-dot" + (a.toStatus === "resolved" ? " kd-dot-closed" : "")
                        }
                      />
                      <div>
                        <strong>{a.label}</strong>
                        <small>{formatWhen(a.createdAt)}</small>
                        {a.reason ? <p className="kd-reason">“{a.reason}”</p> : null}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </article>
          ) : (
            <>
              <div className="ks-heading">
                <h2>Your notes</h2>
                <span>
                  {pendingCount} awaiting · {tickets.length} total
                </span>
              </div>

              {loadingList ? (
                <p className="ks-start">Loading your notes…</p>
              ) : !tickets.length ? (
                <p className="ks-start">
                  <Feather size={20} />
                  No notes yet — leave one from the other tab.
                </p>
              ) : (
                <div className="kd-list">
                  {tickets.map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      className="kd-row"
                      onClick={() => {
                        setSelectedId(t.id);
                        setJustCreated((id) => (id === t.id ? id : null));
                      }}
                    >
                      <div className="kd-row-main">
                        <span className="kd-num">{t.number}</span>
                        <strong>{t.subject}</strong>
                        <small>
                          {t.category} · {statusWhen(t)}
                        </small>
                      </div>
                      <span
                        className={
                          "kd-stamp kd-stamp-sm" +
                          (t.status === "resolved" ? " kd-stamp-closed" : "")
                        }
                      >
                        {statusLabel(t.status)}
                      </span>
                      <ArrowRight size={16} aria-hidden />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      <footer className="ks-direct">
        <span className="kd-foot-label">Prefer another line?</span>
        <a href={KALZO_CONTACT.whatsapp} target="_blank" rel="noreferrer">
          <MessageSquare size={16} />
          WhatsApp Kalzo
        </a>
        <a href={`tel:${KALZO_CONTACT.phone}`}>
          <Phone size={16} />
          {KALZO_CONTACT.displayPhone}
        </a>
        <a
          href={`https://mail.google.com/mail/?view=cm&fs=1&to=${KALZO_CONTACT.email.toLowerCase()}`}
          target="_blank"
          rel="noreferrer"
          onClick={handleEmailClick}
          title={`Email ${KALZO_CONTACT.email.toLowerCase()}`}
        >
          <Mail size={16} />
          {KALZO_CONTACT.email.toLowerCase()}
        </a>
      </footer>
    </div>
  );
}
