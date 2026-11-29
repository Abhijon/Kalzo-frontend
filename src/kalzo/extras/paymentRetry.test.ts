import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RazorpayFailureError } from "./razorpay";

const createOrderMock = vi.fn();
const verifyPaymentMock = vi.fn();
const failPaymentMock = vi.fn();
const getStatusMock = vi.fn();
const openCheckoutMock = vi.fn();

vi.mock("@/lib/api", () => ({
  api: {
    payments: {
      createOrder: (...args: unknown[]) => createOrderMock(...args),
      verifyPayment: (...args: unknown[]) => verifyPaymentMock(...args),
      failPayment: (...args: unknown[]) => failPaymentMock(...args),
      getStatus: (...args: unknown[]) => getStatusMock(...args),
    },
    bookings: { create: vi.fn() },
  },
  unwrapData: (d: unknown) => d,
  getAuthToken: () => "tok",
  getStoredUser: () => ({ id: "u1", role: "CUSTOMER" }),
}));

vi.mock("./razorpay", async () => {
  const actual = await vi.importActual<typeof import("./razorpay")>("./razorpay");
  return {
    ...actual,
    openRazorpayCheckout: (...args: unknown[]) => openCheckoutMock(...args),
  };
});

import { payForBooking } from "./bookingClick";

describe("payForBooking edge cases", () => {
  const originalOnLine = navigator.onLine;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    sessionStorage.clear();
  });

  afterEach(() => {
    Object.defineProperty(navigator, "onLine", { value: originalOnLine, configurable: true });
  });

  it("returns retryable error when offline without calling createOrder", async () => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    const res = await payForBooking({ bookingId: "bk-1", amountInr: 5000 });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.canRetry).toBe(true);
      expect(res.reason.toLowerCase()).toContain("offline");
    }
    expect(createOrderMock).not.toHaveBeenCalled();
  });

  it("clears cancelled/failed order on backend and returns retryable failure", async () => {
    createOrderMock.mockResolvedValue({
      data: { orderId: "order_1", keyId: "rzp_test_1", amountPaise: 500000 },
    });
    openCheckoutMock.mockRejectedValue(
      new RazorpayFailureError({
        kind: "failed",
        message: "UPI declined. Please retry payment.",
        orderId: "order_1",
      }),
    );
    failPaymentMock.mockResolvedValue({ data: { alreadyPaid: false } });

    const res = await payForBooking({
      bookingId: "bk-1",
      amountInr: 5000,
      forceNewOrder: true,
    });

    expect(createOrderMock).toHaveBeenCalledWith("bk-1", expect.any(String), { forceNew: true });
    expect(failPaymentMock).toHaveBeenCalledWith("bk-1", "order_1");
    expect(res).toEqual({
      ok: false,
      reason: "UPI declined. Please retry payment.",
      canRetry: true,
    });
  });

  it("treats booking as paid if backend reconciliation finds a captured payment on failPayment", async () => {
    createOrderMock.mockResolvedValue({
      data: { orderId: "order_1", keyId: "rzp_test_1", amountPaise: 500000 },
    });
    openCheckoutMock.mockRejectedValue(
      new RazorpayFailureError({
        kind: "cancelled",
        message: "Payment cancelled.",
        orderId: "order_1",
      }),
    );
    failPaymentMock.mockResolvedValue({ data: { alreadyPaid: true } });

    const res = await payForBooking({ bookingId: "bk-1", amountInr: 5000 });
    expect(res).toEqual({ ok: true, bookingId: "bk-1" });
  });

  it("verifies and succeeds on normal Checkout completion", async () => {
    createOrderMock.mockResolvedValue({
      data: { orderId: "order_2", keyId: "rzp_test_1", amountPaise: 500000 },
    });
    openCheckoutMock.mockResolvedValue({
      razorpay_order_id: "order_2",
      razorpay_payment_id: "pay_2",
      razorpay_signature: "sig_2",
    });
    verifyPaymentMock.mockResolvedValue({ data: { alreadyPaid: false } });

    const res = await payForBooking({ bookingId: "bk-1", amountInr: 5000 });
    expect(verifyPaymentMock).toHaveBeenCalledWith("bk-1", {
      razorpay_order_id: "order_2",
      razorpay_payment_id: "pay_2",
      razorpay_signature: "sig_2",
    });
    expect(res).toEqual({ ok: true, bookingId: "bk-1" });
  });
});
