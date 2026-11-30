import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { MessageSquare, Video, Heart, Calendar, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { favoriteArtist } from "@/lib/patron.functions";
import { api, getAuthToken, getStoredUser, unwrapData } from "@/lib/api";
import { PatronGate } from "./PatronGate";
import { openGuestBookingModal, openActionGuardModal, closeActionGuardModal } from "./JoinArtistModal";

export function ArtistContact({
  artist,
  signed: propSigned,
}: {
  artist: string;
  signed?: boolean;
}) {
  const favorite = useServerFn(favoriteArtist),
    nav = useNavigate();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [askAuth, setAskAuth] = useState(false);
  const [pendingAction, setPendingAction] = useState<"chat" | "call" | "look" | "book" | null>(null);
  const [isSaved, setIsSaved] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      const stored = JSON.parse(window.localStorage.getItem("kalzo-saved") || "{}");
      return !!stored[artist];
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleToggled = (e: Event) => {
      const custom = e as CustomEvent<{ id: string; isAdded: boolean }>;
      if (custom.detail?.id === artist) {
        setIsSaved(custom.detail.isAdded);
      }
    };
    window.addEventListener("kalzo:favorite-toggled", handleToggled);
    return () => window.removeEventListener("kalzo:favorite-toggled", handleToggled);
  }, [artist]);

  useEffect(() => {
    let sub: { unsubscribe: () => void } | null = null;
    api.auth.getUser().then(({ data }) => setAuthed(!!data?.user));
    const subRes = api.auth.onAuthStateChange((_e, s) => {
      const isUser = !!s?.user;
      setAuthed(isUser);
      if (isUser) {
        setAskAuth(false);
      }
    });
    sub = subRes.data?.subscription ?? null;
    return () => sub?.unsubscribe();
  }, []);

  const isUserAuthed = typeof propSigned === "boolean" ? propSigned : (authed ?? false);

  const chat = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await api.conversations.open(artist);
      if (res.error) throw new Error(res.error.message);
      const data = unwrapData(res.data) as { id?: string; conversation?: { id?: string } };
      const conversationId = data.id || data.conversation?.id;
      if (!conversationId) throw new Error("Could not open chat.");
      await nav({
        to: "/conversations/$conversationId",
        params: { conversationId },
        search: { from: "profile", artist },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open chat.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!isUserAuthed || !pendingAction) return;
    const act = pendingAction;
    setPendingAction(null);
    if (act === "chat" || act === "call") {
      void chat();
    } else if (act === "look") {
      void favorite({ data: { artist, list: "look" } })
        .then(() => setError("Saved to look later."))
        .catch((e) => setError(e.message));
    } else if (act === "book") {
      void favorite({ data: { artist, list: "book" } })
        .then(() => setError("Saved to book later."))
        .catch((e) => setError(e.message));
    }
  }, [isUserAuthed, pendingAction]);

  const handleChat = (kind: "chat" | "call") => {
    const token = getAuthToken();
    const user = getStoredUser();
    if (!token || !user) {
      setPendingAction(kind);
      setAskAuth(true);
      return;
    }
    const role = (user.role as string | undefined)?.toUpperCase();
    if (role === "ARTIST") {
      openActionGuardModal({
        icon: "music",
        eyebrow: "NOTICE · HOUSE OF KALZO",
        title: "Patron Feature",
        description:
          "Artist-to-artist messaging is not enabled. Inquiries can be submitted by patrons directly from their Kalzo account.",
        primaryButton: {
          label: "UNDERSTOOD",
          onClick: () => {
            closeActionGuardModal();
          },
        },
      });
      return;
    }
    void chat();
  };

  const handleLook = () => {
    if (!isUserAuthed) {
      setPendingAction("look");
      setAskAuth(true);
      return;
    }
    const nextState = !isSaved;
    setIsSaved(nextState);
    if (typeof window !== "undefined") {
      try {
        const stored = JSON.parse(window.localStorage.getItem("kalzo-saved") || "{}");
        if (nextState) stored[artist] = "look";
        else delete stored[artist];
        window.localStorage.setItem("kalzo-saved", JSON.stringify(stored));
        window.dispatchEvent(
          new CustomEvent("kalzo:favorite-toggled", { detail: { id: artist, isAdded: nextState } }),
        );
      } catch { }
    }
    if (nextState) {
      void api.favorites
        .add(artist)
        .then(() => setError("Saved to favourites."))
        .catch((e) => setError(e.message));
    } else {
      void api.favorites
        .remove(artist)
        .then(() => setError("Removed from favourites."))
        .catch((e) => setError(e.message));
    }
  };

  const handleBook = () => {
    if (!isUserAuthed) {
      setPendingAction("book");
      setAskAuth(true);
      return;
    }
    void favorite({ data: { artist, list: "book" } })
      .then(() => setError("Saved to book later."))
      .catch((e) => setError(e.message));
  };

  return (
    <div className="kl-account !min-h-0 !p-4">
      {askAuth && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="relative max-h-[92vh] w-full max-w-[640px] overflow-y-auto">
            <PatronGate
              onBack={() => {
                setAskAuth(false);
                setPendingAction(null);
              }}
            />
          </div>
        </div>
      )}
      <div className="kl-actions">
        <Button disabled={busy} onClick={() => handleChat("chat")}>
          <MessageSquare size={16} />
          Chat with artist
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => handleChat("call")}>
          <Video size={16} />
          Virtual call · Zoom
        </Button>
        <Button
          variant={isSaved ? "default" : "outline"}
          onClick={handleLook}
          className={isSaved ? "!bg-[#9C3A22] !text-[#F7EFDC] !border-[#9C3A22]" : ""}
        >
          <Heart size={16} className={isSaved ? "fill-[#F7EFDC] text-[#F7EFDC]" : ""} />
          {isSaved ? "Saved in favourites" : "To look later"}
        </Button>
        <Button variant="outline" onClick={handleBook}>
          To book
        </Button>
      </div>
      {error && (
        <div className="kl-alert-banner kl-alert-banner-error" role="status" style={{ margin: "10px 0" }}>
          <span>{error}</span>
          <button
            type="button"
            className="kl-alert-close-btn"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
