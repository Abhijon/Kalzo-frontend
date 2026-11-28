/** Build in-app path from FCM data payload. */
export function pathFromPushData(
  data?: Record<string, string> | null,
): string {
  if (!data || typeof data !== "object") return "/";

  const bookingId = String(data.bookingId || data.booking_id || "").trim();
  const audience = String(data.audience || "").trim().toLowerCase();
  const explicit = String(data.url || data.link || data.path || "").trim();

  // Prefer relative app paths from payload
  if (explicit.startsWith("/")) return explicit;
  // Absolute FCM / browser links → pathname when it's a Kalzo booking route
  if (explicit.startsWith("http")) {
    try {
      const pathname = new URL(explicit).pathname;
      if (
        pathname.startsWith("/bookings") ||
        pathname.startsWith("/artist") ||
        pathname.startsWith("/account")
      ) {
        return pathname;
      }
    } catch {
      /* fall through */
    }
  }

  if (audience === "artist") {
    return bookingId ? `/artist/bookings/${bookingId}` : "/artist";
  }

  if (audience === "customer") {
    return bookingId ? `/bookings/${bookingId}` : "/account";
  }

  // Unknown audience but we have a booking id → customer detail (safer default for patrons)
  if (bookingId) return `/bookings/${bookingId}`;
  return "/";
}

/** Soft SPA navigate — avoids full reload that drops the FCM foreground listener. */
type PushNavigate = (path: string) => void;
let pushNavigate: PushNavigate | null = null;

export function setPushNavigate(fn: PushNavigate | null) {
  pushNavigate = fn;
}

export function navigateFromPushData(data?: Record<string, string> | null) {
  if (typeof window === "undefined") return;
  const path = pathFromPushData(data);
  try {
    window.focus();
  } catch {
    /* ignore */
  }
  const here = window.location.pathname + window.location.search;
  if (here === path) return;

  if (pushNavigate) {
    try {
      pushNavigate(path);
      return;
    } catch (err) {
      console.warn("[fcm] soft navigate failed, falling back", err);
    }
  }
  window.location.assign(path);
}
