import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { kalzoHead } from "@/lib/routeHead";
import { KALZO_CONTACT } from "@/lib/contacts";
import { api, getStoredUser } from "@/lib/api";
import { AccountShell } from "@/kalzo/extras/AccountShell";
import { Sparkles, MessageCircle, HelpCircle, ChevronDown } from "lucide-react";
import "@/kalzo/extras/account.css";

const faqs = [
  [
    "Can I book the sample artist?",
    "No. The single example shows the profile design and does not accept payments or send a real invitation.",
  ],
  [
    "How do artists join?",
    "Create an account, save a profile photo, your rate and locations, and two reels. Two additional reels are optional. Choose which reel appears first. Profiles stay private pending identity verification and review.",
  ],
  [
    "How are artists verified?",
    "Each artist records a short live face video in their profile. The Kalzo team compares it with their profile photo and Instagram account, and only then marks the profile verified.",
  ],
  [
    "How do I log in? Is there a password?",
    "No password needed. Enter your email and we send you a 6-digit code; type it in and you're signed in. You can also continue with Google.",
  ],
  [
    "When are booking codes created?",
    "Codes belong to each booking, not to your account signup. Like a cab ride code, they show inside your Kalzo booking page, never by SMS: the arrival code when your artist reaches your venue, and the closing code when the show ends. Tell the code to your artist in person.",
  ],
  [
    "What does the artist do at the venue?",
    "Enter the arrival code supplied by the patron, then save a venue video before starting the performance. Once the performance finishes, enter the patron’s closing code.",
  ],
  [
    "Does the final code prove payment reached the artist?",
    "No. It confirms completion and authorizes the next payout step. A bank payout must be confirmed by the payment service. Artist payout setup is pending.",
  ],
  [
    "What happens if the artist declines?",
    "The booking is marked declined and refund review is required. A refund is not confirmed until the payment service processes it.",
  ],
  [
    "Are payments available now?",
    "New public payments are paused while verified listings, secure payment association, refunds and payout arrangements are completed.",
  ],
  [
    "What are the service fees?",
    "The fee follows the artist rate: ₹99 up to ₹2,500; ₹199 from ₹2,501 to ₹5,000; ₹299 from ₹5,001 to ₹7,500; ₹500 above ₹7,500. The same fee applies separately to patron and artist.",
  ],
  [
    "How can I get help?",
    `Open Support, choose an issue category, and start a conversation. Each issue is saved separately in your account. Contact Kalzo on WhatsApp or phone at ${KALZO_CONTACT.displayPhone}, or email ${KALZO_CONTACT.email}.`,
  ],
];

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
              href={KALZO_CONTACT.whatsappUrl}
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
