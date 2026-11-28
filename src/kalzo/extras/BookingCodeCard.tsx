/** Large vintage OTP plaque for patrons to read aloud to the artist. */
export function BookingCodeCard({
  kind,
  code,
}: {
  kind: "arrival" | "closing";
  code: string;
}) {
  const digits = String(code || "").padStart(6, "0").slice(0, 6).split("");
  const eyebrow = kind === "arrival" ? "ARRIVAL OTP" : "CLOSING OTP";
  const say =
    kind === "arrival"
      ? "Share this six-digit code with your artist when they arrive."
      : "Share this six-digit code after the performance to confirm the show is done.";
  return (
    <div className="kl-codecard" role="status" aria-live="polite">
      <p className="kl-codecard-eyebrow">{eyebrow}</p>
      <div className="kl-codecard-digits" aria-label={`${eyebrow}: ${digits.join(" ")}`}>
        {digits.map((d, i) => (
          <span key={`${d}-${i}`}>{d}</span>
        ))}
      </div>
      <p className="kl-codecard-say">{say}</p>
      <p className="kl-codecard-warn">Do not share this code before the artist is with you.</p>
    </div>
  );
}
