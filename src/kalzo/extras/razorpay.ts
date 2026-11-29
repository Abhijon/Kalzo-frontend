/**
 * Razorpay Checkout for booking payments.
 * Order is created on the backend; this only opens Checkout and returns the success payload.
 */

const SCRIPT_URL = "https://checkout.razorpay.com/v1/checkout.js";

export type PayRequest = {
  artist_id: string;
  artist_name: string;
  event_date: string;
  slot: string;
  quantity: number;
  city: string;
  address: string;
  guests: string;
  note: string;
  expected_total: number;
};

export type RazorpaySuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

export type RazorpayFailureKind = "cancelled" | "failed" | "network" | "unavailable";

export class RazorpayFailureError extends Error {
  kind: RazorpayFailureKind;
  code?: string;
  reason?: string;
  orderId?: string;
  paymentId?: string;

  constructor(opts: {
    kind: RazorpayFailureKind;
    message: string;
    code?: string;
    reason?: string;
    orderId?: string;
    paymentId?: string;
  }) {
    super(opts.message);
    this.name = "RazorpayFailureError";
    this.kind = opts.kind;
    this.code = opts.code;
    this.reason = opts.reason;
    this.orderId = opts.orderId;
    this.paymentId = opts.paymentId;
  }
}

type RazorpayFailedEvent = {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
    metadata?: {
      order_id?: string;
      payment_id?: string;
    };
  };
};

type RazorpayCheckoutOptions = {
  key: string;
  amount: number;
  currency: string;
  name?: string;
  description?: string;
  order_id: string;
  prefill?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
  theme?: { color?: string };
  retry?: { enabled: boolean; max_count?: number };
  handler: (response: RazorpaySuccess) => void;
  modal?: { ondismiss?: () => void };
};

type RazorpayInstance = {
  open: () => void;
  close?: () => void;
  on?: (event: "payment.failed", cb: (resp: RazorpayFailedEvent) => void) => void;
};

type RazorpayConstructor = new (options: RazorpayCheckoutOptions) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

function loadCheckoutScript(): Promise<RazorpayConstructor> {
  if (typeof window === "undefined") {
    return Promise.reject(
      new RazorpayFailureError({
        kind: "unavailable",
        message: "Razorpay Checkout is only available in the browser.",
      }),
    );
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return Promise.reject(
      new RazorpayFailureError({
        kind: "network",
        message: "You appear to be offline. Please check your internet connection and retry.",
      }),
    );
  }
  if (window.Razorpay) return Promise.resolve(window.Razorpay);

  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(
        new RazorpayFailureError({
          kind: "network",
          message: "Payment window timed out while loading. Please check your connection and retry.",
        }),
      );
    }, 15000);

    const finishResolve = () => {
      window.clearTimeout(timer);
      if (window.Razorpay) resolve(window.Razorpay);
      else {
        reject(
          new RazorpayFailureError({
            kind: "unavailable",
            message: "Razorpay failed to initialize. Please retry.",
          }),
        );
      }
    };

    const finishReject = () => {
      window.clearTimeout(timer);
      reject(
        new RazorpayFailureError({
          kind: "network",
          message: "Could not load payment window. Check your internet connection and retry.",
        }),
      );
    };

    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener("load", finishResolve, { once: true });
      existing.addEventListener("error", finishReject, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = finishResolve;
    script.onerror = finishReject;
    document.head.appendChild(script);
  });
}

export type OpenCheckoutInput = {
  keyId: string;
  orderId: string;
  amountPaise: number;
  artistName?: string;
  description?: string;
  prefill?: { name?: string; email?: string; contact?: string };
};

/**
 * Opens Razorpay Checkout with internal retry disabled so any cancellation or
 * failure returns cleanly to the website screen for a fresh order retry.
 */
export function openRazorpayCheckout(input: OpenCheckoutInput): Promise<RazorpaySuccess> {
  return loadCheckoutScript().then(
    (Razorpay) =>
      new Promise<RazorpaySuccess>((resolve, reject) => {
        let settled = false;
        const rzp = new Razorpay({
          key: input.keyId,
          amount: input.amountPaise,
          currency: "INR",
          name: "Kalzo",
          description: input.description || (input.artistName ? `Booking · ${input.artistName}` : "Booking"),
          order_id: input.orderId,
          prefill: input.prefill,
          theme: { color: "#E7A042" },
          retry: { enabled: false },
          handler(response) {
            if (settled) return;
            settled = true;
            resolve(response);
          },
          modal: {
            ondismiss() {
              if (settled) return;
              settled = true;
              reject(
                new RazorpayFailureError({
                  kind: "cancelled",
                  message: "Payment cancelled. Tap below to try again with a fresh payment session.",
                  orderId: input.orderId,
                }),
              );
            },
          },
        });

        rzp.on?.("payment.failed", (resp) => {
          if (settled) return;
          settled = true;
          try {
            rzp.close?.();
          } catch {
            // ignore if already closing
          }
          const desc =
            resp?.error?.description ||
            resp?.error?.reason ||
            "Payment failed. Please try again.";
          reject(
            new RazorpayFailureError({
              kind: "failed",
              message: `${desc} Please retry payment.`,
              code: resp?.error?.code,
              reason: resp?.error?.reason,
              orderId: resp?.error?.metadata?.order_id || input.orderId,
              paymentId: resp?.error?.metadata?.payment_id,
            }),
          );
        });

        rzp.open();
      }),
  );
}

/** @deprecated Prefer openRazorpayCheckout via bookingClick. */
export function startRazorpay() {
  return () => {};
}
