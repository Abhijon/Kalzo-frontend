import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { api, unwrapData } from "@/lib/api";
import "./scheduled-calls.css";

export type MeetingStatus =
  | "pending"
  | "scheduled"
  | "declined"
  | "completed"
  | "cancelled"
  | "setup_failed"
  | "expired";

export type ScheduledCallRow = {
  id: string;
  conversation_id: string;
  participant_name: string;
  event_at: string;
  duration_minutes: number;
  status: MeetingStatus;
  requested_by_me?: boolean;
};

type PaginationMeta = {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
};

type ScheduledCallsPage = { meetings: ScheduledCallRow[]; pagination: PaginationMeta };

export const SCHEDULED_CALLS_PAGE_SIZE = 10;
const TZ = "Asia/Kolkata";

function fmt(iso: string, opts: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, ...opts }).format(new Date(iso));
}

function statusLabel(status: MeetingStatus, awaitingMe: boolean) {
  switch (status) {
    case "pending":
      return awaitingMe ? "Awaiting your reply" : "Awaiting reply";
    case "scheduled":
      return "Confirmed";
    case "declined":
      return "Declined";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
    case "setup_failed":
      return "Zoom setup failed";
    case "expired":
      return "Expired";
    default:
      return String(status).replaceAll("_", " ");
  }
}

type Props = {
  /** Lets the tab badge show the backend total. */
  onTotalChange?: (total: number) => void;
};

export function ScheduledCalls({ onTotalChange }: Props) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ScheduledCallsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    api.meetings
      .list({ page, limit: SCHEDULED_CALLS_PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        if (res.error) {
          setError(res.error.message);
          return;
        }
        const next = unwrapData(res.data) as ScheduledCallsPage;
        setData({
          meetings: Array.isArray(next?.meetings) ? next.meetings : [],
          pagination: next.pagination,
        });
        onTotalChange?.(Number(next?.pagination?.totalCount ?? 0));
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load calls.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // onTotalChange is a state setter; refetch on page change only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  function goTo(next: number) {
    setPage(next);
    listRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  const meta = data?.pagination;
  const rows = data?.meetings ?? [];

  if (!loading && error) {
    return <p className="ksc-empty">{error}</p>;
  }

  if (!loading && meta && meta.totalCount === 0) {
    return <p className="ksc-empty">No scheduled calls yet.</p>;
  }

  return (
    <div className="ksc" ref={listRef}>
      <ul className="ksc-list" aria-busy={loading} aria-label="Scheduled calls">
        {loading
          ? Array.from({ length: 4 }, (_, i) => (
              <li className="ksc-row ksc-row--skeleton" key={`sk-${i}`} aria-hidden="true">
                <span className="ksc-date" />
                <span className="ksc-skel-lines">
                  <span />
                  <span />
                </span>
              </li>
            ))
          : rows.map((m) => {
              const chatId = m.conversation_id;
              return (
              <li className={`ksc-row ksc-row--${m.status}`} key={m.id}>
                <div className="ksc-date" aria-hidden="true">
                  <span className="ksc-date-month">{fmt(m.event_at, { month: "short" })}</span>
                  <span className="ksc-date-day">{fmt(m.event_at, { day: "2-digit" })}</span>
                  <span className="ksc-date-weekday">{fmt(m.event_at, { weekday: "short" })}</span>
                </div>

                <div className="ksc-info">
                  <h3 className="ksc-name">{m.participant_name}</h3>
                  <p className="ksc-meta">
                    <span className="sr-only">
                      {fmt(m.event_at, { dateStyle: "full" })},{" "}
                    </span>
                    {fmt(m.event_at, { hour: "numeric", minute: "2-digit", hour12: true })} IST
                    <span className="ksc-sep" aria-hidden="true">·</span>
                    {m.duration_minutes} min
                    <span className="ksc-sep" aria-hidden="true">·</span>
                    Zoom
                  </p>
                </div>

                <div className="ksc-side">
                  <span className={`ksc-stamp ksc-stamp--${m.status}`}>
                    {statusLabel(m.status, m.requested_by_me === false)}
                  </span>
                  <Link
                    to="/conversations/$conversationId"
                    params={{ conversationId: chatId }}
                    className="ksc-open"
                    aria-label={`Open chat with ${m.participant_name}`}
                  >
                    <span>Open chat</span>
                    <span className="ksc-open-arrow" aria-hidden="true">→</span>
                  </Link>
                </div>
              </li>
              );
            })}
      </ul>

      {meta && meta.totalPages > 1 && (
        <nav className="ksc-pager" aria-label="Scheduled calls pages">
          <button
            type="button"
            className="ksc-pager-btn"
            disabled={!meta.hasPrevPage || loading}
            onClick={() => goTo(page - 1)}
          >
            ← Previous
          </button>
          <span className="ksc-pager-status" aria-live="polite">
            Page {meta.page} of {meta.totalPages}
          </span>
          <button
            type="button"
            className="ksc-pager-btn"
            disabled={!meta.hasNextPage || loading}
            onClick={() => goTo(page + 1)}
          >
            Next →
          </button>
        </nav>
      )}
    </div>
  );
}
