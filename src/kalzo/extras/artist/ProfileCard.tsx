import { Check } from "lucide-react";
import "./profile-card.css";
import PLAQUE from "@/assets/kalzo-profile-plaque.png";

type Props = {
  photoUrl?: string;
  artUrl?: string;
  stageName?: string;
  art?: string;
  baseCity?: string;
  rateInr?: number;
  pricingUnit?: string;
  status?: string;
};

function statusLabel(status: string) {
  const key = status.trim().toLowerCase();
  if (key === "verified") return "Verified Artist";
  return status.replaceAll("_", " ");
}

export function ProfileCard({
  photoUrl,
  artUrl,
  stageName,
  art = "Musicians",
  baseCity,
  rateInr,
  pricingUnit = "hour",
  status = "not_started",
}: Props) {
  const verified = status.trim().toLowerCase() === "verified";
  const badgeText = statusLabel(status);

  return (
    <section
      className="kp-plaque"
      aria-label="Profile preview"
      style={{ backgroundImage: `url(${PLAQUE})` }}
    >
      <div className="kp-photo">
        <div className="kp-photo-frame">
          {photoUrl ? <img src={photoUrl} alt="You" /> : <span>Your photo</span>}
        </div>
        <div className="kp-art" aria-hidden={!artUrl}>
          {artUrl ? <img src={artUrl} alt="" /> : <span>Art</span>}
        </div>
      </div>

      <div className="kp-divider" aria-hidden="true">
        <span className="kp-divider-diamond" />
      </div>

      <div className="kp-text">
        <div className="kp-text-head">
          <span className="kp-label">Stage name</span>
          <span className={`kp-badge${verified ? " is-verified" : ""}`}>
            {verified ? <Check size={10} strokeWidth={2.5} aria-hidden /> : null}
            {badgeText}
          </span>
        </div>
        <strong className="kp-name">{stageName || "Your stage name"}</strong>

        <p className="kp-row">
          <span className="kp-label">Art</span>
          <span className="kp-meta">{art || "—"}</span>
        </p>
        <p className="kp-row">
          <span className="kp-label">Base city</span>
          <span className="kp-meta">{baseCity || "Base city"}</span>
        </p>
        <p className="kp-row kp-row--rate">
          <span className="kp-label">Rate</span>
          <span className="kp-meta">
            {rateInr
              ? `₹${rateInr.toLocaleString("en-IN")} / ${pricingUnit}`
              : `— / ${pricingUnit}`}
          </span>
        </p>
      </div>
    </section>
  );
}
