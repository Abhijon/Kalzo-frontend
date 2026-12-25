import { useEffect, useState } from "react";

interface ProfileBookingBarProps {
  price: string;
  unit: string;
  chosen: string;
  disabled: boolean;
  label: string;
  onInvite: () => void;
}

/**
 * Phone and tablet booking bar. It stands in for the booking plaque and steps aside
 * whenever the plaque itself is on screen, so there is never a duplicate button in view.
 */
export function ProfileBookingBar({
  price,
  unit,
  chosen,
  disabled,
  label,
  onInvite,
}: ProfileBookingBarProps) {
  const [plaqueInView, setPlaqueInView] = useState(false);

  useEffect(() => {
    const plaque = document.getElementById("kprofile-plaque");
    if (!plaque || typeof IntersectionObserver === "undefined") return;
    const watcher = new IntersectionObserver(
      ([entry]) => setPlaqueInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.35 },
    );
    watcher.observe(plaque);
    return () => watcher.disconnect();
  }, []);

  return (
    <div
      className="kbookbar"
      data-hidden={plaqueInView}
      inert={plaqueInView}
      role="region"
      aria-label="Quick booking"
    >
      <p>
        <strong>{price}</strong> <em>{unit}</em>
        <span>{chosen}</span>
      </p>
      <button type="button" className="kplaque-invite" disabled={disabled} onClick={onInvite}>
        {label}
      </button>
    </div>
  );
}
