import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { kalzoHead } from "@/lib/routeHead";
import { KALZO_CONTACT } from "@/lib/contacts";
import { FAQS } from "@/lib/faqs";
import { api, getStoredUser } from "@/lib/api";
import { AccountShell } from "@/kalzo/extras/AccountShell";
import { Sparkles, MessageCircle, HelpCircle, ChevronDown } from "lucide-react";
import "@/kalzo/extras/account.css";

const faqs = FAQS;

export const Route = createFileRoute("/faqs")({
  staticData: { sitemap: true },
  head: () =>
    kalzoHead(
      "Frequently asked questions",
      "Kalzo booking, artist profiles, reels, verification, codes and payment questions.",
    ),
  component: FaqsPage,
});

function FaqsPage() {
  const [role, setRole] = useState<"artist" | "patron" | "admin" | "guest">(() => {
    if (typeof window === "undefined") return "guest";
    const u = getStoredUser();
    if (!u) return "guest";
    const r = (u.role as string | undefined)?.toUpperCase();
    if (r === "ADMIN") return "admin";
    if (r === "ARTIST") return "artist";
    return "patron";
  });

  useEffect(() => {
    api.auth.getUser().then(({ data }) => {
      const user = data?.user;
      if (!user) {
        setRole("guest");
        return;
      }
      const r = (user.role as string | undefined)?.toUpperCase();
      if (r === "ADMIN") {
        setRole("admin");
      } else if (r === "ARTIST") {
        setRole("artist");
      } else {
        setRole("patron");
      }
    });
  }, []);

  const leadLink =
    role === "artist" ? (
      <Link to="/artist/profile" className="kb-detail-link">
        ← Artist panel
      </Link>
    ) : role === "patron" ? (
      <Link to="/account" className="kb-detail-link">
        ← My bookings
      </Link>
    ) : role === "admin" ? (
      <Link to="/admin" className="kb-detail-link">
        ← Admin desk
      </Link>
    ) : (
      <Link to="/" className="kb-detail-link">
        ← Kalzo
      </Link>
    );

  return (
    <AccountShell
      title="Frequently asked questions"
      allowGuest={true}
      narrow={true}
      lead={leadLink}
    >
      <div className="kl-faqs-wrap">
        <p className="kl-faqs-lead">
          Essential guidance on booking private recitals, verification standards, day-of-show codes, and house policies.
        </p>

        <div className="kl-faqs-list">
          {faqs.map(([q, a], idx) => (
            <details key={q} className="kl-faq-card group" open={idx === 0}>
              <summary className="kl-faq-summary">
                <span className="kl-faq-question">{q}</span>
                <span className="kl-faq-indicator" aria-hidden="true">
                  <ChevronDown size={18} className="kl-faq-chevron" />
                </span>
              </summary>
              <div className="kl-faq-answer">
                <p>{a}</p>
              </div>
            </details>
          ))}
        </div>

        {/* Vintage Concierge & Assistance Box */}
        <div className="kl-faq-concierge">
          <div className="kl-faq-concierge-badge">
            <Sparkles size={16} />
            <span>EST. MMXXVI · CONCIERGE & SUPPORT</span>
          </div>
          <h3 className="kl-faq-concierge-title">Have an unanswered question?</h3>
          <p className="kl-faq-concierge-desc">
            Our concierge desk is at your service for personal itinerary planning, custom performance inquiries, or artist onboarding support.
          </p>
          <div className="kl-faq-concierge-actions">
            <Link to="/support" className="kl-faq-btn-primary">
              <HelpCircle size={15} />
              Open Support Thread
            </Link>
            <a
              href={KALZO_CONTACT.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="kl-faq-btn-whatsapp"
            >
              <MessageCircle size={15} />
              WhatsApp Concierge
            </a>
          </div>
        </div>
      </div>
    </AccountShell>
  );
}
