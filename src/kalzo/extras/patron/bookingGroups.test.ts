import { describe, it, expect } from "vitest";
import { bookingGroup, normalizePatronBooking } from "./bookingGroups";
const t = "2026-11-13";
describe("bookingGroup", () => {
  it("arrived artist is current", () => expect(bookingGroup({ event_date: "2026-11-20", workflow_stage: "arrived" }, t)).toBe("current"));
  it("today's booking is current", () => expect(bookingGroup({ event_date: t, workflow_stage: "accepted" }, t)).toBe("current"));
  it("future booking is upcoming", () => expect(bookingGroup({ event_date: "2026-12-01", workflow_stage: "accepted" }, t)).toBe("upcoming"));
  it("completed booking is past", () => expect(bookingGroup({ event_date: "2026-12-01", workflow_stage: "completed" }, t)).toBe("past"));
  it("old date is past", () => expect(bookingGroup({ event_date: "2026-10-01", workflow_stage: "accepted" }, t)).toBe("past"));
  it("pending invitation is current", () => expect(bookingGroup({ event_date: "2026-12-01", workflow_stage: "pending" }, t)).toBe("current"));
  it("rejected invitation needing action is current", () => expect(bookingGroup({ event_date: "2026-12-01", workflow_stage: "rejected" }, t)).toBe("current"));
  it("artist_unavailable invitation needing action is current", () => expect(bookingGroup({ event_date: "2026-12-01", workflow_stage: "artist_unavailable" }, t)).toBe("current"));
});

describe("normalizePatronBooking", () => {
  it("preserves active totalPaidInr on partial refund", () => {
    const res = normalizePatronBooking({
      id: "bk_1",
      paymentStatus: "paid",
      status: "rejected",
      amountInr: 10000,
      totalPaidInr: 7209,
      refundStatus: "partial_refunded",
      refundAmountInr: 2791,
    });
    expect(res.amount_inr).toBe(7209);
    expect(res.total_paid_inr).toBe(7209);
    expect(res.refund_status).toBe("partial_refunded");
    expect(res.refund_amount_inr).toBe(2791);
    expect(res.display_status_label).toBe("declined · choose again or refund");
  });

  it("sets amount_inr to 0 when fully refunded", () => {
    const res = normalizePatronBooking({
      id: "bk_2",
      paymentStatus: "paid",
      status: "cancelled",
      amountInr: 10000,
      totalPaidInr: 0,
      refundStatus: "refunded",
      refundAmountInr: 10000,
    });
    expect(res.amount_inr).toBe(0);
    expect(res.display_status_label).toBe("cancelled · refunded");
  });

  it("includes platform fee when totalPaidInr equals artist amount only", () => {
    const res = normalizePatronBooking({
      id: "bk_3",
      paymentStatus: "paid",
      status: "rejected",
      amountInr: 4209,
      platformFeeInr: 500,
      totalPaidInr: 4209,
      refundStatus: "none",
    });
    expect(res.amount_inr).toBe(4709);
    expect(res.total_paid_inr).toBe(4709);
  });
});
