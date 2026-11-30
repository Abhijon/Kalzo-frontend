import { useEffect, useState } from "react";
import { CalendarDays, ChevronDown, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { api, unwrapData } from "@/lib/api";

type Day = {
  id: string;
  weekday: number;
  day: string;
  isActive: boolean;
};

function dayTitle(day: string) {
  const raw = String(day || "").trim();
  if (!raw) return "";
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}

export function ArtistAvailability() {
  const [days, setDays] = useState<Day[]>([]);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyDay, setBusyDay] = useState<number | null>(null);

  const load = async () => {
    setErr("");
    setLoading(true);
    try {
      const res = await api.availability.mine();
      if (res.error) {
        setErr(res.error.message);
        return;
      }
      const data = unwrapData(res.data) as { days?: Day[] };
      setDays(Array.isArray(data?.days) ? data.days : []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load availability");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const toggle = async (day: Day, isActive: boolean) => {
    const prevDays = days;
    setDays((current) =>
      current.map((d) => (d.weekday === day.weekday ? { ...d, isActive } : d)),
    );
    setBusyDay(day.weekday);
    setErr("");

    try {
      const res = await api.availability.setDay({
        weekday: day.weekday,
        day: day.day.toLowerCase(),
        isActive,
      });

      if (res.error) {
        setDays(prevDays);
        setErr(res.error.message || "Failed to update availability.");
      }
    } catch (e) {
      setDays(prevDays);
      setErr(e instanceof Error ? e.message : "Failed to update availability.");
    } finally {
      setBusyDay(null);
    }
  };

  return (
    <section className="ka-availability">
      <header className="ka-avail-head">
        <span className="ka-avail-head-icon" aria-hidden>
          <CalendarDays size={22} strokeWidth={1.75} />
        </span>
        <div className="ka-avail-head-copy">
          <h2>Weekly Availability</h2>
          <p className="ka-avail-lede">
            Recurring weekly schedule — days marked open are bookable by customers across all future dates.
          </p>
        </div>
      </header>

      <div className="ka-avail-rule" aria-hidden>
        <i />
        <span>✦</span>
        <i />
      </div>

      {err && (
        <div className="kl-alert-banner kl-alert-banner-error" role="alert">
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

      {loading ? (
        <p className="kl-note">Loading your weekly schedule…</p>
      ) : days.length === 0 ? (
        <p className="kl-note">No availability schedule found. Please refresh the page.</p>
      ) : (
        <div className="ka-availability-table-wrap">
          <table className="ka-availability-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="ka-avail-th-mark" aria-hidden>
                    ❧
                  </span>
                  Day
                </th>
                <th scope="col">Status</th>
                <th scope="col">
                  Availability
                  <span className="ka-avail-th-mark" aria-hidden>
                    ❧
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => {
                const busy = busyDay === d.weekday;
                const title = dayTitle(d.day);
                return (
                  <tr
                    key={d.weekday}
                    className={d.isActive ? "ka-weekday-open" : "ka-weekday-closed"}
                  >
                    <td>
                      <strong className="ka-avail-day-name">{title}</strong>
                    </td>
                    <td className="ka-avail-status-cell">
                      <button
                        type="button"
                        className={`ka-avail-pill ${d.isActive ? "open" : "closed"}`}
                        disabled={busy}
                        aria-pressed={d.isActive}
                        aria-label={`Mark ${title} ${d.isActive ? "booked" : "open"}`}
                        onClick={() => void toggle(d, !d.isActive)}
                      >
                        <i className="ka-avail-pill-dot" aria-hidden />
                        <span>{d.isActive ? "Open" : "Booked"}</span>
                        <ChevronDown size={14} strokeWidth={2} aria-hidden />
                      </button>
                    </td>
                    <td>
                      <div className="ka-availability-switch">
                        <Switch
                          checked={d.isActive}
                          disabled={busy}
                          aria-label={`${title} ${d.isActive ? "open" : "booked"}`}
                          onCheckedChange={(checked) => void toggle(d, checked)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
