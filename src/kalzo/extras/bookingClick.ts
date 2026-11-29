import { api, unwrapData, getAuthToken, getStoredUser } from "@/lib/api";
import { openRazorpayCheckout, RazorpayFailureError, type RazorpaySuccess } from "./razorpay";
import { openArtistCannotBookModal, openGuestBookingModal } from "./JoinArtistModal";

export type BookRequest = {
  artist_id: string;
  artist_name: string;
  event_date: string;
  slot?: string;
  quantity: number;
  city: string;
  address: string;
  guests: string;
  note: string;
  expected_total: number;
  /** Artist earnings (performance + travel + stay), before Kalzo fee. */
  artist_amount?: number;
  /** Kalzo service fee charged to the customer. */
  platform_fee?: number;
};

type PendingVerifyPayload = {
  bookingId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

const PENDING_VERIFY_KEY = "kalzo_pending_verify_v1";

const emit = (type: string, detail?: Record<string, unknown>) =>
  window.dispatchEvent(new CustomEvent(type, { detail }));

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `bk_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `bk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function bookingFingerprint(d: BookRequest, amountInr: number): string {
  return JSON.stringify([
    d.artist_id,
    d.event_date,
    d.address,
    d.guests || "",
    d.note || "",
    amountInr,
  ]);
}

function savePendingVerify(payload: PendingVerifyPayload) {
  try {
    sessionStorage.setItem(PENDING_VERIFY_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

function readPendingVerify(): PendingVerifyPayload | null {
  try {
    const raw = sessionStorage.getItem(PENDING_VERIFY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingVerifyPayload>;
    if (
      parsed.bookingId &&
      parsed.razorpay_order_id &&
      parsed.razorpay_payment_id &&
      parsed.razorpay_signature
    ) {
      return parsed as PendingVerifyPayload;
    }
    return null;
  } catch {
    return null;
  }
}

function clearPendingVerify() {
  try {
    sessionStorage.removeItem(PENDING_VERIFY_KEY);
  } catch {
    // ignore
  }
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Verify a completed Razorpay payment with automatic retries on transient
 * network/server errors, falling back to backend order reconciliation.
 */
async function verifyWithRecovery(payload: PendingVerifyPayload): Promise<{
  ok: boolean;
  errorMessage?: string;
}> {
  savePendingVerify(payload);
  const delays = [0, 800, 1800];

  for (let i = 0; i < delays.length; i++) {
    if (delays[i] > 0) await delay(delays[i]);
    const res = await api.payments.verifyPayment(payload.bookingId, {
      razorpay_order_id: payload.razorpay_order_id,
      razorpay_payment_id: payload.razorpay_payment_id,
      razorpay_signature: payload.razorpay_signature,
    });
    if (!res.error) {
      clearPendingVerify();
      return { ok: true };
    }
    // 4xx signature/ownership errors won't succeed on retry — check status once in case webhook beat us
    if (res.status >= 400 && res.status < 500) {
      const statusRes = await api.payments.getStatus(payload.bookingId);
      const statusData = unwrapData(statusRes.data) as { paymentStatus?: string } | null;
      if (statusData?.paymentStatus === "paid") {
        clearPendingVerify();
        return { ok: true };
      }
      clearPendingVerify();
      return { ok: false, errorMessage: res.error.message };
    }
  }

  // Final check: maybe webhook or Razorpay reconciliation already marked it paid
  const statusRes = await api.payments.getStatus(payload.bookingId);
  const statusData = unwrapData(statusRes.data) as { paymentStatus?: string } | null;
  if (statusData?.paymentStatus === "paid") {
    clearPendingVerify();
    return { ok: true };
  }

  return {
    ok: false,
    errorMessage:
      "Payment was received, but we couldn't reach Kalzo to confirm it yet. Please check your connection and tap Retry to verify without paying again.",
  };
}

export type PayExistingResult =
  | { ok: true; bookingId: string }
  | { ok: false; reason: string; canRetry: boolean };

/**
 * Reusable payment runner for an existing booking (used by both the Invitation
 * Pay screen and the /bookings/:id Resume Payment button).
 * Always requests a fresh Razorpay order on retry (`forceNew: true`).
 */
export async function payForBooking(opts: {
  bookingId: string;
  amountInr: number;
  artistName?: string;
  description?: string;
  forceNewOrder?: boolean;
}): Promise<PayExistingResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return {
      ok: false,
      reason: "You appear to be offline. Please check your internet connection and retry.",
      canRetry: true,
    };
  }

  // If a previous attempt for this booking actually completed Checkout but failed /verify
  // due to an internet drop, recover it before creating any new order!
  const pending = readPendingVerify();
  if (pending && pending.bookingId === opts.bookingId) {
    const recovered = await verifyWithRecovery(pending);
    if (recovered.ok) {
      return { ok: true, bookingId: opts.bookingId };
    }
  }

  const idempotencyKey = newIdempotencyKey();
  const orderRes = await api.payments.createOrder(opts.bookingId, idempotencyKey, {
    forceNew: opts.forceNewOrder,
  });

  if (orderRes.error) {
    return {
      ok: false,
      reason:
        orderRes.error.message ||
        "Could not start payment. Your booking was saved — please retry.",
      canRetry: true,
    };
  }

  const order = unwrapData(orderRes.data) as {
    orderId?: string;
    keyId?: string | null;
    amountPaise?: number;
    paymentStatus?: string;
    alreadyPaid?: boolean;
  } | null;

  if (order?.paymentStatus === "paid" || order?.alreadyPaid) {
    clearPendingVerify();
    return { ok: true, bookingId: opts.bookingId };
  }

  if (!order?.orderId || !order?.keyId) {
    return {
      ok: false,
      reason: "Payment order was incomplete. Please retry.",
      canRetry: true,
    };
  }

  const amountPaise = order.amountPaise ?? opts.amountInr * 100;
  let checkout: RazorpaySuccess;
  try {
    checkout = await openRazorpayCheckout({
      keyId: order.keyId,
      orderId: order.orderId,
      amountPaise,
      artistName: opts.artistName,
      description: opts.description,
    });
  } catch (err) {
    const failedOrderId =
      err instanceof RazorpayFailureError ? err.orderId || order.orderId : order.orderId;

    // Best-effort clear of the cancelled/failed order on the backend (also reconciles if paid!)
    const failRes = await api.payments.failPayment(opts.bookingId, failedOrderId);
    const failData = unwrapData(failRes.data) as { alreadyPaid?: boolean } | null;
    if (failData?.alreadyPaid) {
      clearPendingVerify();
      return { ok: true, bookingId: opts.bookingId };
    }

    const reason =
      err instanceof Error
        ? err.message
        : "Payment window closed. Tap Retry to open a fresh payment session.";

    return { ok: false, reason, canRetry: true };
  }

  const verified = await verifyWithRecovery({
    bookingId: opts.bookingId,
    razorpay_order_id: checkout.razorpay_order_id,
    razorpay_payment_id: checkout.razorpay_payment_id,
    razorpay_signature: checkout.razorpay_signature,
  });

  if (!verified.ok) {
    return {
      ok: false,
      reason:
        verified.errorMessage ||
        "Payment received but verification failed. Tap Retry to confirm without paying again.",
      canRetry: true,
    };
  }

  return { ok: true, bookingId: opts.bookingId };
}

/**
 * Invitation seal → create/reuse draft booking → fresh Razorpay order → Checkout → verify.
 */
export function startDirectBooking() {
  let inFlight = false;
  let draftBooking: { fingerprint: string; bookingId: string; hasFailedOnce: boolean } | null =
    null;

  // Recover any pending verification if browser comes back online
  const onOnline = () => {
    const pending = readPendingVerify();
    if (!pending) return;
    void verifyWithRecovery(pending).then((res) => {
      if (res.ok) {
        draftBooking = null;
        emit("kalzo:booked", { booking_id: pending.bookingId });
        window.location.assign(`/bookings/${pending.bookingId}`);
      }
    });
  };
  window.addEventListener("online", onOnline);

  const onBook = async (e: Event) => {
    if (inFlight) return;
    inFlight = true;
    const d = (e as CustomEvent<BookRequest>).detail;

    try {
      const token = getAuthToken();
      const user = getStoredUser();
      if (!token || !user) {
        emit("kalzo:book-failed", { reason: "Please log in again to book." });
        openGuestBookingModal();
        return;
      }

      const role = (user?.role as string | undefined)?.toUpperCase();
      if (role === "ARTIST") {
        emit("kalzo:book-failed", { reason: "Artists cannot book performers." });
        openArtistCannotBookModal();
        return;
      }

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        emit("kalzo:book-failed", {
          reason: "You appear to be offline. Please check your internet connection and retry.",
          canRetry: true,
        });
        return;
      }

      const patronTotal = Math.round(Number(d.expected_total) || 0);
      const artistAmount = Math.round(
        Number(d.artist_amount ?? Math.max(0, patronTotal - Number(d.platform_fee || 0))) || 0,
      );
      const platformFee = Math.round(
        Number(d.platform_fee ?? Math.max(0, patronTotal - artistAmount)) || 0,
      );
      if (artistAmount < 1) {
        emit("kalzo:book-failed", { reason: "Booking amount must be at least ₹1." });
        return;
      }
      const chargeInr = artistAmount + platformFee;

      const fp = bookingFingerprint(d, chargeInr);
      let bookingId: string | undefined;
      let forceNewOrder = false;

      if (draftBooking && draftBooking.fingerprint === fp) {
        bookingId = draftBooking.bookingId;
        forceNewOrder = draftBooking.hasFailedOnce;
      } else {
        const createRes = await api.bookings.create({
          artistId: d.artist_id,
          eventDate: d.event_date,
          address: d.address,
          guests: d.guests || undefined,
          note: d.note || undefined,
          artistAmountInr: artistAmount,
          amountInr: artistAmount,
          platformFeeInr: platformFee,
        });

        if (createRes.error) {
          emit("kalzo:book-failed", { reason: createRes.error.message });
          return;
        }

        const created = unwrapData(createRes.data) as {
          booking?: { id?: string };
          id?: string;
        } | null;
        bookingId = created?.booking?.id ?? created?.id;
        if (!bookingId) {
          emit("kalzo:book-failed", { reason: "Booking was created but no id was returned." });
          return;
        }
        draftBooking = { fingerprint: fp, bookingId, hasFailedOnce: false };
      }

      const result = await payForBooking({
        bookingId,
        amountInr: chargeInr,
        artistName: d.artist_name,
        description: `Kalzo booking · ${d.event_date}`,
        forceNewOrder,
      });

      if (!result.ok) {
        if (draftBooking && draftBooking.bookingId === bookingId) {
          draftBooking.hasFailedOnce = true;
        }
        emit("kalzo:book-failed", {
          reason: result.reason,
          booking_id: bookingId,
          canRetry: result.canRetry,
        });
        return;
      }

      draftBooking = null;
      emit("kalzo:booked", { booking_id: bookingId });
      window.location.assign(`/bookings/${bookingId}`);
    } catch (err) {
      emit("kalzo:book-failed", {
        reason: err instanceof Error ? err.message : "The booking failed to start.",
        canRetry: true,
      });
    } finally {
      inFlight = false;
    }
  };

  window.addEventListener("kalzo:book", onBook);
  return () => {
    window.removeEventListener("kalzo:book", onBook);
    window.removeEventListener("online", onOnline);
  };
}
