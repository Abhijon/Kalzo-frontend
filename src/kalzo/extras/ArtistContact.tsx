import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "@tanstack/react-router";
import { MessageSquare, Video, Heart, CalendarDays, X } from "lucide-react";
import { api, getAuthToken, getStoredUser, unwrapData } from "@/lib/api";
import { PatronGate } from "./PatronGate";
import {
  openGuestBookingModal,
  openActionGuardModal,
  closeActionGuardModal,
  openArtistCannotBookModal,
} from "./JoinArtistModal";

type FavoriteEventDetail = {
  id: string | null;
  isAdded: boolean;
  saved?: Record<string, string>;
  source?: string;
  synced?: boolean;
  error?: string;
};

/** Ask the page engine to save/remove; it updates every heart and button, then the API. */
function requestFavorite(id: string, saved: boolean) {
  window.dispatchEvent(
    new CustomEvent("kalzo:favorite-request", { detail: { id, saved, source: "contact" } }),
  );
}

export function ArtistContact({
  artist,
  signed: propSigned,
  onBook,
}: {
  artist: string;
  signed?: boolean;
  /** Opens this artist's booking screen (the engine's goBook — same as "Send an invitation"). */
  onBook?: (() => void) | undefined;
}) {
  const nav = useNavigate();
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null),
    [busy, setBusy] = useState(false);
  const setDone = (text: string) => setNotice({ text, ok: true });
  const setError = (text: string) => setNotice(text ? { text, ok: false } : null);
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

  // The page engine (logic.js) owns favourites; this button only displays its state.
  useEffect(() => {
    const handleToggled = (e: Event) => {
      const d = (e as CustomEvent<FavoriteEventDetail>).detail;
      if (!d) return;
      if (d.saved) setIsSaved(!!d.saved[artist]);
      else if (d.id === artist) setIsSaved(d.isAdded);
      if (d.id !== artist || d.source !== "contact") return;
      if (d.error) setError(d.error);
      else if (d.synced !== undefined) setDone(d.synced ? "Saved to favourites." : "Removed from favourites.");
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
      requestFavorite(artist, true);
    } else if (act === "book") {
      openBooking();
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
    requestFavorite(artist, !isSaved);
  };

  /** Artists can't book; customers go to the booking screen (day → slot → pay). */
  const openBooking = () => {
    const role = String(getStoredUser()?.role ?? "").toUpperCase();
    if (role === "ARTIST") {
      openArtistCannotBookModal();
      return;
    }
    onBook?.();
  };

  const handleBook = () => {
    if (!isUserAuthed) {
      setPendingAction("book");
      setAskAuth(true);
      return;
    }
    openBooking();
  };

  return (
    <div>
      {/* Portal to <body>: this component sits inside the booking plaque, whose
          drop-shadow filter would otherwise trap the fixed overlay and let the footer
          and booking bar paint over it. */}
      {askAuth &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="kl-account fixed inset-0 z-50 flex items-center justify-center !bg-black/60 p-4 backdrop-blur-sm">
            <div className="relative max-h-[92vh] w-full max-w-[640px] overflow-y-auto">
              <PatronGate
                onBack={() => {
                  setAskAuth(false);
                  setPendingAction(null);
                }}
              />
            </div>
          </div>,
          document.body,
        )}
      <div className="kprofile-contact">
        <button
          type="button"
          className="is-main"
          disabled={busy}
          onClick={() => handleChat("chat")}
        >
          <MessageSquare size={17} aria-hidden="true" />
          Chat with artist
        </button>
        <button type="button" disabled={busy} onClick={() => handleChat("call")}>
          <Video size={17} aria-hidden="true" />
          Virtual call · Zoom
        </button>
        <button type="button" aria-pressed={isSaved} onClick={handleLook}>
          <Heart size={17} fill={isSaved ? "currentColor" : "none"} aria-hidden="true" />
          {isSaved ? "Saved in favourites" : "To look later"}
        </button>
        <button type="button" onClick={handleBook}>
          <CalendarDays size={17} aria-hidden="true" />
          To book
        </button>
      </div>
      {notice && (
        <div
          className={`kl-alert-banner kl-alert-banner-${notice.ok ? "success" : "error"}`}
          role="status"
          style={{ margin: "14px 0 0" }}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="kl-alert-close-btn"
            onClick={() => setError("")}
            aria-label="Dismiss message"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
