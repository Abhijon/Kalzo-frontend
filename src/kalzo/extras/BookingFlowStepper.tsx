import { BOOKING_FLOW_STEPS, bookingFlowIndex } from "./bookingFlowSteps";
import "./booking-flow.css";

export function BookingFlowStepper({
  status,
  paymentStatus,
}: {
  status: string;
  paymentStatus: string;
}) {
  if (status === "rejected") return null;
  const idx = bookingFlowIndex(status, paymentStatus);
  return (
    <ol className="kb-flow" aria-label="Booking journey">
      {BOOKING_FLOW_STEPS.map((step, i) => {
        const state = i < idx ? "done" : i === idx ? "now" : "";
        return (
          <li key={step.key} className={state || undefined}>
            <span className="kb-flow-num">{String(i + 1).padStart(2, "0")}</span>
            <span className="kb-flow-label">{step.label}</span>
            <span className="kb-flow-badge">{step.badge}</span>
          </li>
        );
      })}
    </ol>
  );
}
