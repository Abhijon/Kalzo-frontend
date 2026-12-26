import { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
// PlayCircle is for the Recordings section (commented out below — recordings are admin-only).
import { Video, X } from "lucide-react";
import "./calls-drawer.css";

const TZ = "Asia/Kolkata";
const OPEN = new Set(["pending", "scheduled", "setup_failed"]);

export type DrawerMeeting = {
  id: string;
  event_at: string;
  duration_minutes: number;
  status: string;
  join_url?: string | null;
  passcode?: string | null;
  recording_url?: string | null;
  can_decide?: boolean;
  can_cancel?: boolean;
  requested_by_me?: boolean;
};

function fmt(iso: string, opts: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, ...opts }).format(new Date(iso));
}

function endsAt(m: DrawerMeeting) {
  return Date.parse(m.event_at) + m.duration_minutes * 60_000;
}

function isUpcoming(m: DrawerMeeting, now = Date.now()) {
  return OPEN.has(m.status) && endsAt(m) > now;
}

/** A pending request or a confirmed call that hasn't ended (failed setups don't count). */
export function hasActiveCall(meetings: DrawerMeeting[], now = Date.now()) {
  return meetings.some(
    (m) => (m.status === "pending" || m.status === "scheduled") && endsAt(m) > now,
  );
}

/** Counts for the header button: open calls, and invites waiting on me. */
export function callCounts(meetings: DrawerMeeting[]) {
  const now = Date.now();
  const upcoming = meetings.filter((m) => isUpcoming(m, now));
  return {
    upcoming: upcoming.length,
    incoming: upcoming.filter((m) => m.can_decide).length,
  };
}

function stamp(m: DrawerMeeting, live: boolean, now: number) {
  if (live) return { tone: "live", label: "Live now" };
  // Loaded while confirmed, but its booked time has since run out.
  if (m.status === "scheduled" && endsAt(m) <= now) return { tone: "done", label: "Completed" };
  switch (m.status) {
    case "pending":
      return m.can_decide
        ? { tone: "pending", label: "Awaiting your reply" }
        : { tone: "pending", label: "Awaiting reply" };
    case "scheduled":
      return { tone: "scheduled", label: "Confirmed" };
    case "setup_failed":
      return { tone: "failed", label: "Zoom setup failed" };
    case "completed":
      return { tone: "done", label: "Completed" };
    case "declined":
      return { tone: "failed", label: "Declined" };
    case "cancelled":
      return { tone: "failed", label: "Cancelled" };
    case "expired":
      return { tone: "muted", label: "Expired" };
    default:
      return { tone: "muted", label: m.status.replaceAll("_", " ") };
  }
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meetings: DrawerMeeting[];
  participantName: string;
  busy: boolean;
  onDecide: (id: string, accept: boolean) => void;
  onCancel: (id: string) => void;
};

export function CallsDrawer({
  open,
  onOpenChange,
  meetings,
  participantName,
  busy,
  onDecide,
  onCancel,
}: Props) {
  // Re-render while open so "Live now" and the join link follow the clock.
  const [, tick] = useState(0);
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => tick((n) => n + 1), 15_000);
    return () => clearInterval(timer);
  }, [open]);

  const now = Date.now();
  const upcoming = meetings
    .filter((m) => isUpcoming(m, now))
    // Invites waiting on me first, then soonest.
    .sort(
      (a, b) =>
        Number(!!b.can_decide) - Number(!!a.can_decide) ||
        Date.parse(a.event_at) - Date.parse(b.event_at),
    );
  // Recordings are admin-only (Kalzo cloud recordings) — hidden from users for now.
  // const recordings = meetings.filter((m) => !!m.recording_url);
  const past = meetings
    .filter((m) => !isUpcoming(m, now))
    .sort((a, b) => Date.parse(b.event_at) - Date.parse(a.event_at));

  function card(m: DrawerMeeting, compact = false) {
    const live = m.status === "scheduled" && Date.parse(m.event_at) <= now && endsAt(m) > now;
    const s = stamp(m, live, now);
    return (
      <li className={`kcd-call${compact ? " kcd-call--past" : ""}`} key={m.id}>
        <div className="kcd-date" aria-hidden="true">
          <span>{fmt(m.event_at, { month: "short" })}</span>
          <b>{fmt(m.event_at, { day: "2-digit" })}</b>
          <small>{fmt(m.event_at, { weekday: "short" })}</small>
        </div>
        <div className="kcd-body">
          <div className="kcd-row">
            <p className="kcd-time">
              {fmt(m.event_at, { hour: "numeric", minute: "2-digit", hour12: true })} IST
              <span aria-hidden="true">·</span>
              {m.duration_minutes} min
            </p>
            <span className={`kcd-stamp kcd-stamp--${s.tone}`}>
              {live && <i className="kcd-dot" aria-hidden="true" />}
              {s.label}
            </span>
          </div>

          {!compact && (
            <>
              {m.can_decide && m.status === "pending" && (
                <p className="kcd-note">{participantName} invited you to a Zoom call.</p>
              )}
              {m.status === "setup_failed" && (
                <p className="kcd-note">
                  {m.can_decide
                    ? "Zoom couldn’t create the meeting. Please try again."
                    : "Accepted, but Zoom couldn’t create the meeting yet."}
                </p>
              )}
              {m.status === "scheduled" && m.passcode && (
                <p className="kcd-note">
                  Passcode <code>{m.passcode}</code>
                </p>
              )}

              {live && (
                <p className="kcd-note">
                  Got disconnected? You can rejoin until{" "}
                  {fmt(new Date(endsAt(m)).toISOString(), {
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true,
                  })}{" "}
                  IST.
                </p>
              )}

              <div className="kcd-actions">
                {m.status === "scheduled" && m.join_url && (
                  <a
                    className="kcd-btn kcd-btn--join"
                    href={m.join_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Video size={14} aria-hidden="true" />
                    Join Zoom call
                  </a>
                )}
                {m.can_decide && (
                  <>
                    <button
                      type="button"
                      className="kcd-btn kcd-btn--copper"
                      disabled={busy}
                      onClick={() => onDecide(m.id, true)}
                    >
                      {m.status === "setup_failed" ? "Retry" : "Accept"}
                    </button>
                    <button
                      type="button"
                      className="kcd-btn"
                      disabled={busy}
                      onClick={() => onDecide(m.id, false)}
                    >
                      Reject
                    </button>
                  </>
                )}
                {!m.can_decide && m.can_cancel && !live && (
                  <button
                    type="button"
                    className="kcd-btn kcd-btn--danger"
                    disabled={busy}
                    onClick={() => onCancel(m.id)}
                  >
                    Cancel call
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </li>
    );
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="kcd-overlay" />
        <DialogPrimitive.Content className="kcd-panel">
          <header className="kcd-head">
            <div>
              <DialogPrimitive.Title className="kcd-title">Calls</DialogPrimitive.Title>
              <DialogPrimitive.Description className="kcd-sub">
                With {participantName} · Zoom, hosted by Kalzo
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close className="kcd-close" aria-label="Close calls">
              <X size={18} />
            </DialogPrimitive.Close>
          </header>

          <div className="kcd-scroll">
            <section className="kcd-section" aria-labelledby="kcd-upcoming">
              <h3 id="kcd-upcoming">
                Upcoming <em>{upcoming.length}</em>
              </h3>
              {upcoming.length ? (
                <ul className="kcd-list">{upcoming.map((m) => card(m))}</ul>
              ) : (
                <p className="kcd-empty">No upcoming calls with {participantName}.</p>
              )}
            </section>

            {/* Recordings — admin-only for now, so hidden from patrons and artists.
            <section className="kcd-section" aria-labelledby="kcd-recordings">
              <h3 id="kcd-recordings">
                Recordings <em>{recordings.length}</em>
              </h3>
              {recordings.length ? (
                <ul className="kcd-list">
                  {recordings.map((m) => (
                    <li className="kcd-rec" key={`rec-${m.id}`}>
                      <PlayCircle size={18} aria-hidden="true" />
                      <span>
                        {fmt(m.event_at, { day: "numeric", month: "short" })} ·{" "}
                        {m.duration_minutes} min
                      </span>
                      <a href={m.recording_url!} target="_blank" rel="noreferrer">
                        Watch
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="kcd-empty">Recordings of your calls will appear here.</p>
              )}
            </section>
            */}

            {past.length > 0 && (
              <section className="kcd-section" aria-labelledby="kcd-history">
                <h3 id="kcd-history">
                  History <em>{past.length}</em>
                </h3>
                <ul className="kcd-list">{past.map((m) => card(m, true))}</ul>
              </section>
            )}
          </div>

        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
