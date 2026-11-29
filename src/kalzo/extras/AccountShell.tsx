import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { api, getAuthToken, getStoredUser } from "@/lib/api";
import { PatronGate } from "./PatronGate";
import type { AccountAudience } from "./signupRules";
import "./account.css";
import "./artist/panels.css";
import "./vintage-dropdowns.css";
import { Button } from "@/components/ui/button";
import { LogOut, Music } from "lucide-react";
import ArtistPanelBackground from "./artist/ArtistPanelBackground";
import { accountDestination } from "./accountDestination";
import { openActionGuardModal, openJoinArtistModal } from "./JoinArtistModal";

export function AccountShell({
  children,
  title,
  audience = "patron",
  narrow = false,
  lead = null,
  allowGuest = false,
  hideTitle = false,
}: {
  children: ReactNode;
  title: string;
  audience?: AccountAudience;
  /** Center heading + content under the nav (booking room). */
  narrow?: boolean;
  /** Optional control above the page title (e.g. back link). */
  lead?: ReactNode;
  /** Allow unauthenticated guests to view page content without PatronGate. */
  allowGuest?: boolean;
  /** When the page composes its own hero, skip the shell h1. */
  hideTitle?: boolean;
}) {
  const navigate = useNavigate();
  const [signed, setSigned] = useState<boolean | null>(() => {
    if (typeof window === "undefined") return null;
    return !!(getAuthToken() && getStoredUser());
  });
  const [logoutError, setLogoutError] = useState("");
  const [kind, setKind] = useState<"artist" | "patron" | "admin" | null>(() => {
    if (typeof window === "undefined") return null;
    const user = getStoredUser();
    if (!user) return null;
    const role = (user.role as string | undefined)?.toUpperCase();
    if (role === "ADMIN") return "admin";
    return role === "ARTIST" ? "artist" : "patron";
  });
  const logout = async () => {
    const { error } = await api.auth.signOut();
    if (error) {
      setLogoutError(error.message);
      return;
    }
    await navigate({ to: "/goodbye" });
  };
  useEffect(() => {
    api.auth.getUser().then(async ({ data }) => {
      setSigned(!!data?.user);
      if (!data?.user) return;
      const role = (data.user.role as string | undefined)?.toUpperCase();
      if (role === "ADMIN") {
        setKind("admin");
        return;
      }
      const isArtist = role === "ARTIST";
      const k = isArtist ? "artist" : "patron";
      setKind(k);
      if (!allowGuest) {
        if (audience === "artist" && k === "patron") void navigate({ to: "/account" });
        if (
          audience === "patron" &&
          k === "artist" &&
          (title === "Your Kalzo" || title === "Your Curated Collection" || title === "Favourites")
        ) {
          void navigate({ to: accountDestination(true, "artist") });
        }
      }
    });
    const { data } = api.auth.onAuthStateChange((_e, s) => setSigned(!!s));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <ArtistPanelBackground>
      <div className="kl-account kl-heritage">
        <div className="kl-inner">
          <nav className="kl-nav">
            <Link to="/">Kalzo</Link>
            {signed ? (
              <>
                {kind === "artist" && (
                  <>
                    <Link to="/artist/profile">Artist panel</Link>
                    <Link to="/artist/bookings">Inbound bookings</Link>
                    <Link to="/admin">Admin desk</Link>
                  </>
                )}
                {kind === "patron" && (
                  <>
                    <Link to="/account">My bookings</Link>
                    <Link to="/favorites">Favorites</Link>
                  </>
                )}
                {kind === "admin" && <Link to="/admin">Admin desk</Link>}
                <Link to="/support">Support</Link>
                <Link to="/faqs">FAQs</Link>
                <Button variant="outline" onClick={() => void logout()}>
                  <LogOut size={16} /> Log out
                </Button>
              </>
            ) : (
              <>
                <Link to="/support">Support</Link>
                <Link to="/faqs">FAQs</Link>
                <Button
                  variant="outline"
                  onClick={() =>
                    openActionGuardModal({
                      authGate: { audience: "patron", initialMode: "login" },
                      title: "Sign in to Kalzo",
                      description: "",
                    })
                  }
                >
                  Sign in
                </Button>
              </>
            )}
          </nav>
          {logoutError && <p role="alert">{logoutError}</p>}
          <div className={narrow ? "kl-narrow" : undefined}>
            {lead}
            {!hideTitle ? <h1>{title}</h1> : null}
            {signed === null && !allowGuest ? (
              <p>Loading your account…</p>
            ) : signed || allowGuest ? (
              audience === "artist" && kind === "patron" && !allowGuest ? (
                <div className="flex flex-col items-center text-center p-8 bg-[#F7EFDC] border border-[#B08D57] rounded my-8 outline outline-1 outline-[#B08D57] -outline-offset-8">
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#8A6D3B]/20 border border-[#B08D57] text-[#8A6D3B]">
                    <Music size={26} />
                  </div>
                  <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#8A6D3B] mb-1.5">
                    EST. MMXXVI · HOUSE OF KALZO
                  </p>
                  <h3 className="font-serif text-2xl font-medium mb-3 text-[#2A1D18]">
                    Artist Panel Access Restricted
                  </h3>
                  <p className="font-serif text-base text-[#6B5246] mb-6 leading-relaxed max-w-[420px]">
                    This management desk is reserved for registered Kalzo Artists. You are currently signed in as a Patron.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <Button
                      onClick={() => void navigate({ to: "/account" })}
                      className="rounded-full bg-[#E7A042] px-6 py-3 font-mono text-xs font-semibold tracking-wider text-[#2A1D18] border border-[#B08D57] hover:bg-[#deb332]"
                    >
                      GO TO MY BOOKINGS
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => openJoinArtistModal()}
                      className="rounded-full border border-[#B08D57]/60 px-5 py-3 font-mono text-xs tracking-wider text-[#8A6D3B]"
                    >
                      JOIN AS AN ARTIST
                    </Button>
                  </div>
                </div>
              ) : (
                children
              )
            ) : (
              <PatronGate audience={audience} onBack={() => navigate({ to: "/" })} />
            )}
          </div>
        </div>
      </div>
    </ArtistPanelBackground>
  );
}
