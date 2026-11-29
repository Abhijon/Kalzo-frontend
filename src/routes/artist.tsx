import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { AccountShell } from "@/kalzo/extras/AccountShell";
import { registerFcmToken } from "@/lib/fcm";
import { kalzoHead } from "@/lib/routeHead";
import { MailOpen, MapPin, UserRound, Bell, MessageSquare, CalendarDays } from "lucide-react";
import { ProfileMenu } from "@/kalzo/extras/artist/ProfileMenu";
export const Route = createFileRoute("/artist")({
  staticData: { sitemap: "exclude-subtree" },
  head: () =>
    kalzoHead(
      "Artist panel",
      "Your Kalzo artist profile, bookings, notifications and wallet.",
      true,
    ),
  component: () => (
    <AccountShell title="Artist panel" audience="artist">
      <Tabs />
      <ProfileSections />
      <Outlet />
    </AccountShell>
  ),
});
function Tabs() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    void registerFcmToken();
  }, []);
  const tabs = [
    { to: "/artist/profile", label: "My profile", icon: UserRound },
    { to: "/artist", label: "Booking requests", icon: MailOpen },
    { to: "/artist/availability", label: "Availability", icon: CalendarDays },
    { to: "/artist/location", label: "Location update", icon: MapPin },
    { to: "/artist/notifications", label: "Notifications", icon: Bell },
    { to: "/artist/chats", label: "Chats & calls", icon: MessageSquare },
  ] as const;
  return (
    <nav className="ka-tabs" aria-label="Artist panel">
      {tabs.map((t) => (
        <Link
          key={t.to}
          to={t.to}
          className={
            path === t.to ||
            (t.to === "/artist/profile" &&
              (["/artist/bookings", "/artist/wallet", "/artist/wallet-requests"].includes(path) ||
                path.startsWith("/artist/bookings")))
              ? "on"
              : ""
          }
        >
          <t.icon size={18} />
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
function ProfileSections() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return ["/artist/profile", "/artist/wallet", "/artist/wallet-requests", "/artist/kyc/callback"].includes(
    path,
  ) || path.startsWith("/artist/bookings") ? (
    <ProfileMenu />
  ) : null;
}
