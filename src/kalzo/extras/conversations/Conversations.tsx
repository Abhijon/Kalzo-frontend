import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  MessageSquare,
  Video,
  CalendarIcon,
  Send,
  Clock,
  Check,
  CheckCheck,
  ImagePlus,
  X,
} from "lucide-react";
import "./conversations.css";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { VintageFilterSelect } from "../VintageFilterSelect";
import "../vintage-dropdowns.css";
import { api, getStoredUser, unwrapData } from "@/lib/api";
import { uploadArtistMedia, type UploadPurpose } from "@/lib/directUpload";
import {
  connectChatSocket,
  joinConversationRoom,
  leaveConversationRoom,
  notifyTyping,
  onChatMessage,
  onChatPresence,
  onChatSeen,
  onChatTyping,
  stopTyping,
  type ChatSocketMessage,
} from "@/lib/chatSocket";
import { ScheduledCalls } from "./ScheduledCalls";
import { CallsDrawer, callCounts, hasActiveCall } from "./CallsDrawer";
import { CallNudgeDialog, useCallNudge } from "./CallNudge";
import { Toaster, toast } from "sonner";
import "./chat-toast.css";

/** Friendlier copy for messages the chat blocks; anything else is shown as sent by the API. */
function chatErrorText(msg: string) {
  if (/phone number/i.test(msg))
    return {
      title: "Phone numbers can't be shared",
      description: "Keep bookings and payments on Kalzo — it's how you stay protected.",
    };
  return { title: msg || "Something went wrong. Please try again.", description: undefined };
}

function showChatError(msg: string) {
  const { title, description } = chatErrorText(msg);

  toast.error(title, {
    ...(description ? { description } : {}),
    duration: 2000, // 2 seconds
  });
}

/** Await a Kalzo API call and throw its friendly message on failure. */
async function callApi<T>(p: Promise<{ data: T; error: { message: string } | null }>) {
  const res = await p;
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

type ConversationRow = {
  id: string;
  artist_name?: string;
  participant_name?: string;
  latest_message?: string | null;
  unread_count?: number;
  next_meeting?: string | null;
  artist_owner_id?: string;
};

type ChatMediaItem = {
  path?: string;
  url: string;
  mime: string;
};

type ChatMessageRow = {
  id: string;
  sender_id: string;
  body: string;
  image_path?: string | null;
  image_url?: string | null;
  media_mime?: string | null;
  media?: ChatMediaItem[];
  created_at: string;
  seen_by_peer?: boolean;
};

const MAX_CHAT_MEDIA = 8;

function mediaItemsFromMessage(m: ChatMessageRow | ChatSocketMessage): ChatMediaItem[] {
  const fromList = Array.isArray((m as ChatMessageRow).media)
    ? ((m as ChatMessageRow).media as ChatMediaItem[])
    : Array.isArray((m as ChatSocketMessage).media)
      ? ((m as ChatSocketMessage).media as ChatMediaItem[])
      : [];
  if (fromList.length) {
    return fromList
      .map((item) => ({
        path: item.path,
        url: String(item.url || "").trim(),
        mime: String(item.mime || "").trim() || "image/jpeg",
      }))
      .filter((item) => !!item.url);
  }
  const singleUrl =
    (m as ChatMessageRow).image_url ||
    (m as ChatSocketMessage).imageUrl ||
    null;
  if (!singleUrl) return [];
  return [
    {
      path: (m as ChatMessageRow).image_path || (m as ChatSocketMessage).imagePath || undefined,
      url: singleUrl,
      mime:
        (m as ChatMessageRow).media_mime ||
        (m as ChatSocketMessage).mediaMime ||
        "image/jpeg",
    },
  ];
}

type RoomData = {
  conversation: ConversationRow & { status?: string };
  messages: ChatMessageRow[];
  meetings: any[];
  userId: string;
};

export function ConversationList() {
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [error, setError] = useState("");
  const [view, setView] = useState("chats");
  const [callsTotal, setCallsTotal] = useState<number | null>(null);
  const unreadTotal = conversations.reduce((n, c) => n + Number(c.unread_count || 0), 0);

  // Tab badge total for Scheduled Calls (upcoming calls across all chats).
  useEffect(() => {
    let cancelled = false;
    api.meetings
      .list({ page: 1, limit: 1 })
      .then((res) => {
        if (cancelled || res.error) return;
        const data = unwrapData(res.data) as { pagination?: { totalCount?: number } };
        setCallsTotal(Number(data?.pagination?.totalCount ?? 0));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.conversations
      .list()
      .then((res) => {
        if (cancelled) return;
        if (res.error) {
          setError(res.error.message);
          return;
        }
        const data = unwrapData(res.data) as { conversations?: ConversationRow[] };
        setConversations(Array.isArray(data?.conversations) ? data.conversations : []);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load chats.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <div className="kc-ledger-head">
        <div className="kc-ledger-eyebrow-row">
          <span className="kc-ledger-kicker">✦ PRIVATE SALON & AUDIENCE ✦</span>
        </div>
        <h2 className="kc-ledger-title">Chats & Scheduled Calls</h2>
        <p className="kc-ledger-subtitle">
          Direct artistic consultations, performance discussions, and scheduled video mehfils.
        </p>
      </div>

      {error && (
        <div role="alert" className="kl-alert-banner kl-alert-banner-error" style={{ margin: "14px 0" }}>
          <span>{error}</span>
          <button
            type="button"
            className="kl-alert-close-btn"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      <nav className="kc-tab-nav" role="tablist" aria-label="Conversation views">
        <button
          type="button"
          role="tab"
          aria-selected={view === "chats"}
          className={`kc-tab-btn ${view === "chats" ? "is-active" : ""}`}
          onClick={() => setView("chats")}
        >
          <MessageSquare size={14} aria-hidden="true" />
          <span>Conversations</span>
          <span className="kc-tab-badge">{conversations.length}</span>
          {unreadTotal > 0 ? (
            <span className="kc-tab-unread" aria-label={`${unreadTotal} unread`}>{unreadTotal}</span>
          ) : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "calls"}
          className={`kc-tab-btn ${view === "calls" ? "is-active" : ""}`}
          onClick={() => setView("calls")}
        >
          <Video size={14} aria-hidden="true" />
          <span>Scheduled Calls</span>
          <span className="kc-tab-badge">
            {callsTotal ?? conversations.filter((c) => c.next_meeting).length}
          </span>
        </button>
      </nav>

      {view === "calls" ? (
        <ScheduledCalls onTotalChange={setCallsTotal} />
      ) : conversations.length ? (
        <div className="ka-chat-list">
          {conversations
            .filter((c) => view === "chats" || c.next_meeting)
            .map((c) => {
              const name = c.participant_name || c.artist_name || "Guest Patron";
              const isCall = view === "calls" || Boolean(c.next_meeting);
              return (
                <article className="kc-correspondence" key={c.id}>
                  {/* Antique Docket Header Stamp */}
                  <div className="kc-correspondence-top">
                    <div className="kc-correspondence-kind-badge">
                      {isCall ? (
                        <>
                          <Video size={13} aria-hidden="true" />
                          <span>VIRTUAL MEHFIL SALON</span>
                        </>
                      ) : (
                        <>
                          <MessageSquare size={13} aria-hidden="true" />
                          <span>PRIVATE ARTISTIC SALON</span>
                        </>
                      )}
                    </div>
                    <div className="kc-correspondence-top-right">
                      {(c.unread_count || 0) > 0 ? (
                        <span
                          className="kc-unread-ribbon"
                          aria-label={`${c.unread_count} unread messages`}
                        >
                          ● {c.unread_count} NEW
                        </span>
                      ) : null}
                      <span className="kc-correspondence-archive-id">
                        № KZ-{c.id.slice(0, 6).toUpperCase()}
                      </span>
                    </div>
                  </div>

                  <div className="kc-correspondence-main">
                    <div className="kc-correspondence-person-row">
                      <div className="kc-correspondence-portrait" aria-hidden="true">
                        <span>{name.charAt(0).toUpperCase()}</span>
                      </div>
                      <div className="kc-correspondence-person-info">
                        <h3 className="kc-correspondence-name">{name}</h3>
                        <div className="kc-correspondence-person-meta">
                          <span>{isCall ? "Video Consultation" : "Patron Salon"}</span>
                          <span className="kc-dot-sep">✦</span>
                          <span>House of Kalzo</span>
                        </div>
                      </div>
                    </div>

                    <div className="kc-correspondence-excerpt-box">
                      <p className="kc-correspondence-preview">
                        <span className="kc-quote-flourish">“</span>
                        {c.latest_message || "A private conversation on Kalzo"}
                        <span className="kc-quote-flourish">”</span>
                      </p>
                    </div>

                    {c.next_meeting && (
                      <div className="kc-correspondence-meeting">
                        <Clock size={13} aria-hidden="true" />
                        <span>
                          Scheduled Call ·{" "}
                          {new Date(c.next_meeting).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}{" "}
                          IST
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="kc-correspondence-foot">
                    <Link
                      to="/conversations/$conversationId"
                      params={{ conversationId: c.id }}
                      className="kc-open-btn"
                    >
                      <span>OPEN CONVERSATION & SCHEDULE CALL</span>
                      <span className="kc-open-arrow" aria-hidden="true">→</span>
                    </Link>
                  </div>
                </article>
              );
            })}
          {view === "calls" && !conversations.some((c) => c.next_meeting) && (
            <div className="ka-quiet-state">
              <Video size={38} />
              <h3>No scheduled calls yet</h3>
              <p>Accepted call appointments with patrons will appear here.</p>
            </div>
          )}
        </div>
      ) : (
        <div className="kc-salon ka-open-salon">
          <svg className="kc-scene" viewBox="0 0 520 220" aria-hidden="true">
            <g className="kc-letter kc-l1">
              <rect x="40" y="60" width="70" height="46" rx="3" />
              <path d="M40 60l35 26 35-26" />
            </g>
            <g className="kc-letter kc-l2">
              <rect x="410" y="40" width="64" height="42" rx="3" />
              <path d="M410 40l32 24 32-24" />
            </g>
            <g className="kc-phone">
              <path className="kc-base" d="M200 190h120l-14-60h-92z" />
              <circle className="kc-dial" cx="260" cy="160" r="20" />
              <circle cx="260" cy="160" r="6" className="kc-hub" />
              <path
                className="kc-receiver"
                d="M190 112c0-22 30-30 70-30s70 8 70 30l-16 6c-4-10-24-14-54-14s-50 4-54 14z"
              />
            </g>
            <g className="kc-rings">
              <path d="M340 90q14 12 0 26" />
              <path d="M354 80q24 22 0 46" />
              <path d="M180 90q-14 12 0 26" />
              <path d="M166 80q-24 22 0 46" />
            </g>
            <g className="kc-watch">
              <circle cx="110" cy="170" r="24" />
              <line className="kc-hand" x1="110" y1="170" x2="110" y2="152" />
              <circle cx="110" cy="142" r="4" />
            </g>
          </svg>
          <h3>{view === "chats" ? "Your next conversation awaits" : "No scheduled calls yet"}</h3>
          <p>
            {view === "chats"
              ? "Your client conversations and message histories will appear here."
              : "Accepted calls and new call invitations will appear here."}
          </p>
        </div>
      )}
    </>
  );
}

export function ConversationRoom({
  id,
  onBack,
  openCalls = false,
  onCallsOpened,
}: {
  id: string;
  onBack?: () => void;
  /** Open the calls panel straight away (call reminder push). */
  openCalls?: boolean;
  onCallsOpened?: () => void;
}) {
  const [d, setD] = useState<RoomData | null>(null);
  const [text, setText] = useState("");
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [selectedMediaPreviews, setSelectedMediaPreviews] = useState<
    Array<{ url: string; kind: "image" | "video" }>
  >([]);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ url: string; kind: "image" | "video" } | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const [peerOnline, setPeerOnline] = useState(false);
  const [peerLastActiveAt, setPeerLastActiveAt] = useState<Date | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [callsOpen, setCallsOpen] = useState(false);
  const [day, setDay] = useState<Date>();
  const [hour, setHour] = useState("10");
  const [minute, setMinute] = useState("00");
  const [period, setPeriod] = useState("AM");
  const [consent, setConsent] = useState(false);
  const messagesRef = useRef<HTMLDivElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const stickToBottomRef = useRef(true);
  const typingHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peerAwayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSeenSyncAtRef = useRef(0);
  const seenSyncInFlightRef = useRef(false);

  function markPeerActive(at?: string) {
    const when = at ? new Date(at) : new Date();
    setPeerLastActiveAt(when);
    setPeerOnline(true);
    if (peerAwayTimer.current) clearTimeout(peerAwayTimer.current);
    peerAwayTimer.current = setTimeout(() => setPeerOnline(false), 45000);
  }

  function lastActiveText() {
    if (!peerLastActiveAt) return "last active recently";
    const delta = Date.now() - peerLastActiveAt.getTime();
    if (delta < 60000) return "last active just now";
    const mins = Math.floor(delta / 60000);
    if (mins < 60) return `last active ${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `last active ${hrs}h ago`;
    return `last active ${peerLastActiveAt.toLocaleString("en-IN")}`;
  }

  /** Only scroll the chat pane — never the page (avoids whole-screen jump). */
  const scrollChatToLatest = useCallback(() => {
    const el = messagesRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, []);

  const load = useCallback(async () => {
    const res = await api.conversations.messages(id, { limit: 100 });
    if (res.error) throw new Error(res.error.message);
    const data = unwrapData(res.data) as RoomData;
    const user = getStoredUser();
    stickToBottomRef.current = true;
    setD({
      conversation: data.conversation,
      messages: Array.isArray(data.messages)
        ? data.messages.map((m) => ({
          ...m,
          media: mediaItemsFromMessage(m),
          seen_by_peer: Boolean((m as { seen_by_peer?: boolean }).seen_by_peer),
        }))
        : [],
      meetings: Array.isArray(data.meetings) ? data.meetings : [],
      userId: data.userId || user?.id || "",
    });
  }, [id]);

  const markSeenNow = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    const now = Date.now();
    if (seenSyncInFlightRef.current || now - lastSeenSyncAtRef.current < 1500) return;
    seenSyncInFlightRef.current = true;
    try {
      await api.conversations.markSeen(id);
      lastSeenSyncAtRef.current = Date.now();
    } finally {
      seenSyncInFlightRef.current = false;
    }
  }, [id]);

  useEffect(() => {
    void load().catch((e) => setError(e instanceof Error ? e.message : "Could not load chat."));
    void markSeenNow();
  }, [load, markSeenNow]);

  // From a call reminder: show the panel, and refetch in case this chat was already open.
  useEffect(() => {
    if (!openCalls) return;
    setCallsOpen(true);
    void load().catch(() => {});
    onCallsOpened?.();
    // onCallsOpened is a fresh closure each render; only react to the flag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCalls, load]);

  // Pin chat pane to latest message after load / new messages only (not on typing ticks).
  useEffect(() => {
    const frame = requestAnimationFrame(() => scrollChatToLatest());
    return () => cancelAnimationFrame(frame);
  }, [d?.messages.length, scrollChatToLatest]);

  useEffect(() => {
    connectChatSocket();
    joinConversationRoom(id);
    const offMessage = onChatMessage((message: ChatSocketMessage) => {
      if (message.conversationId !== id) return;
      if (typingHideTimer.current) clearTimeout(typingHideTimer.current);
      setPeerTyping(false);
      stickToBottomRef.current = true;
      setD((prev) => {
        if (!prev) return prev;
        if (prev.messages.some((m) => m.id === message.id)) return prev;
        return {
          ...prev,
          messages: [
            ...prev.messages,
            {
              id: message.id,
              sender_id: message.senderUserId,
              body: message.body,
              image_path: message.imagePath ?? null,
              image_url: message.imageUrl ?? null,
              media_mime: message.mediaMime ?? null,
              media: mediaItemsFromMessage(message),
              created_at: message.createdAt,
            },
          ],
        };
      });
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        void markSeenNow();
      }
    });
    const offTyping = onChatTyping((event) => {
      if (event.conversationId !== id) return;
      const me = getStoredUser()?.id;
      if (me && event.userId === me) return;
      if (event.type === "typing:start") {
        if (typingHideTimer.current) clearTimeout(typingHideTimer.current);
        setPeerTyping(true);
        // Auto-clear if stop events are sparse — reserved typing slot avoids layout jump
        typingHideTimer.current = setTimeout(() => setPeerTyping(false), 2500);
      } else {
        if (typingHideTimer.current) clearTimeout(typingHideTimer.current);
        setPeerTyping(false);
      }
    });
    const offSeen = onChatSeen((event) => {
      if (event.conversationId !== id) return;
      const me = getStoredUser()?.id;
      if (me && event.userId === me) return;
      markPeerActive(event.seenAt);
      setD((prev) => {
        if (!prev) return prev;
        const seenAt = new Date(event.seenAt).getTime();
        return {
          ...prev,
          messages: prev.messages.map((m) => {
            const mine = m.sender_id === prev.userId;
            if (!mine) return m;
            const created = new Date(m.created_at).getTime();
            if (created <= seenAt) return { ...m, seen_by_peer: true };
            return m;
          }),
        };
      });
    });
    const offPresence = onChatPresence((event) => {
      if (event.conversationId !== id) return;
      const me = getStoredUser()?.id;
      if (me && event.userId === me) return;
      if (event.type === "presence:offline") {
        if (peerAwayTimer.current) clearTimeout(peerAwayTimer.current);
        setPeerOnline(false);
        setPeerLastActiveAt(event.at ? new Date(event.at) : new Date());
      }
    });
    return () => {
      offMessage();
      offTyping();
      offSeen();
      offPresence();
      if (typingHideTimer.current) clearTimeout(typingHideTimer.current);
      if (peerAwayTimer.current) clearTimeout(peerAwayTimer.current);
      stopTyping(id);
      leaveConversationRoom(id);
    };
  }, [id, markSeenNow]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") void markSeenNow();
    };
    const onFocus = () => void markSeenNow();
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
    if (typeof window !== "undefined") window.addEventListener("focus", onFocus);
    return () => {
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
      if (typeof window !== "undefined") window.removeEventListener("focus", onFocus);
    };
  }, [markSeenNow]);

  useEffect(() => {
    if (!mediaFiles.length) {
      setSelectedMediaPreviews([]);
      return;
    }
    const next = mediaFiles.map((file) => ({
      url: URL.createObjectURL(file),
      kind: (file.type.startsWith("video/") ? "video" : "image") as "image" | "video",
    }));
    setSelectedMediaPreviews(next);
    return () => {
      for (const item of next) URL.revokeObjectURL(item.url);
    };
  }, [mediaFiles]);

  async function act(f: () => Promise<unknown>) {
    setBusy(true);
    try {
      await f();
      await load();
    } catch (e) {
      // Action errors (send, media, calls) → red toast; the typed text stays in the box.
      showChatError(e instanceof Error ? e.message : "Could not save.");
      setUploadPct(null);
    } finally {
      setBusy(false);
    }
  }

  async function book() {
    if (!day) return;
    const h = (Number(hour) % 12) + (period === "PM" ? 12 : 0);
    const local = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}T${String(h).padStart(2, "0")}:${minute}:00+05:30`;
    await act(async () => {
      await callApi(
        api.meetings.request(id, {
          eventAt: new Date(local).toISOString(),
          durationMinutes: 5, // TODO: TESTING ONLY, change back to 30
          recordingConsent: consent,
        }),
      );
      setOpen(false);
    });
  }

  const participantLabel =
    d?.conversation?.participant_name?.trim() ||
    d?.conversation?.artist_name?.trim() ||
    "Participant";
  const calls = callCounts(d?.meetings ?? []);
  // Skip the popup while this chat has a pending request or a confirmed call not yet ended.
  const nudge = useCallNudge(id, {
    callsLoaded: d?.conversation?.id === id,
    hasOpenCall: hasActiveCall(d?.meetings ?? []),
  });

  return (
    <>
      <div className="ka-section-title">
        <MessageSquare size={30} />
        <div>
          <h2>{participantLabel || "Your conversation"}</h2>
          <p>Private Kalzo chat</p>
        </div>
        <Button className="ml-auto" onClick={() => setOpen(true)}>
          <Video size={16} />
          Schedule a call
        </Button>
      </div>
      {error && (
        <p role="alert" className="kl-error">
          {error}
        </p>
      )}
      <div className="kl-form kc-room-grid kc-room-grid--solo">
        <section className="kc-room-main">
          <h2>Conversation</h2>
          <div className="kc-chat-shell">
            <div className="kc-chat-topbar">
              <div className="kc-chat-person">
                <span className="kc-chat-avatar" aria-hidden="true">
                  {(participantLabel || "P").charAt(0)}
                </span>
                <div>
                  <b>{participantLabel}</b>
                  <small className={peerOnline ? "kc-presence kc-presence-on" : "kc-presence"}>
                    <i aria-hidden="true" />
                    {peerOnline ? "online" : lastActiveText()}
                  </small>
                </div>
              </div>
              <button
                type="button"
                className="kc-calls-btn"
                onClick={() => setCallsOpen(true)}
                aria-haspopup="dialog"
                aria-label={`Calls, ${calls.upcoming} upcoming${calls.incoming ? `, ${calls.incoming} new invite${calls.incoming > 1 ? "s" : ""}` : ""}`}
              >
                <Video size={14} aria-hidden="true" />
                Calls <span className="kc-calls-count">({calls.upcoming})</span>
                {calls.incoming > 0 && (
                  <span className="kc-calls-badge" aria-hidden="true">
                    {calls.incoming}
                  </span>
                )}
              </button>

            </div>
            <div
              className="ka-chat-messages"
              ref={messagesRef}
              onScroll={() => {
                const el = messagesRef.current;
                if (!el) return;
                const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                stickToBottomRef.current = dist < 80;
              }}
            >
              {d?.messages.map((m) => {
                const mine = m.sender_id === d.userId;
                const seen = Boolean(m.seen_by_peer);
                return (
                  <article
                    key={m.id}
                    className={mine ? "ka-chat-bubble ka-chat-own" : "ka-chat-bubble"}
                  >
                    <header className="kc-msg-meta">
                      <span>
                        {mine ? "You" : participantLabel} ·{" "}
                        {new Date(m.created_at).toLocaleString("en-IN")}
                      </span>
                      {mine ? (
                        <span
                          className={seen ? "kc-ticks is-seen" : "kc-ticks"}
                          title={seen ? "Seen" : "Sent"}
                          aria-label={seen ? "Seen" : "Sent"}
                        >
                          {seen ? (
                            <CheckCheck size={15} strokeWidth={2.25} aria-hidden />
                          ) : (
                            <Check size={15} strokeWidth={2.25} aria-hidden />
                          )}
                        </span>
                      ) : null}
                    </header>
                    {m.body ? <p className="kc-msg-body">{m.body}</p> : null}
                    {(() => {
                      const items = mediaItemsFromMessage(m);
                      if (!items.length) return null;
                      return (
                        <div className={items.length > 1 ? "kc-chat-media-grid" : undefined}>
                          {items.map((item, idx) => (
                            <button
                              key={`${m.id}-media-${idx}`}
                              type="button"
                              className="kc-chat-image-btn"
                              onClick={() =>
                                setPreview({
                                  url: item.url,
                                  kind: item.mime.startsWith("video/") ? "video" : "image",
                                })
                              }
                              aria-label={
                                item.mime.startsWith("video/")
                                  ? "Open video preview"
                                  : "Open image preview"
                              }
                            >
                              {item.mime.startsWith("video/") ? (
                                <video className="kc-chat-media" src={item.url} muted playsInline />
                              ) : (
                                <img src={item.url} alt="Shared in chat" className="kc-chat-media" />
                              )}
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                  </article>
                );
              })}
              {!d?.messages.length && <p className="kc-chat-empty">No messages yet.</p>}
              <div className="ka-chat-typing-slot" aria-live="polite">
                {peerTyping ? (
                  <div className="kl-typing-indicator" aria-label="Participant is typing">
                    <span />
                    <span />
                    <span />
                  </div>
                ) : null}
              </div>
            </div>
            <form
              className="kc-chat-composer"
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  stopTyping(id);
                  stickToBottomRef.current = true;
                  const trimmed = text.trim();
                  const uploaded: Array<{ mediaPath: string; mediaMime: string }> = [];
                  if (mediaFiles.length) {
                    setUploadPct(0);
                    for (let i = 0; i < mediaFiles.length; i++) {
                      const file = mediaFiles[i]!;
                      const mime = ((file.type || "").split(";")[0] ?? "").toLowerCase();
                      const purpose: UploadPurpose = mime.startsWith("video/")
                        ? "chatVideo"
                        : "chatImage";
                      const mediaPath = await uploadArtistMedia(file, purpose, {
                        fileName: file.name,
                        onProgress: (ratio) => {
                          const overall = ((i + ratio) / mediaFiles.length) * 100;
                          setUploadPct(Math.max(0, Math.min(100, Math.round(overall))));
                        },
                      });
                      uploaded.push({
                        mediaPath,
                        mediaMime: mime || (purpose === "chatVideo" ? "video/webm" : "image/jpeg"),
                      });
                    }
                    setUploadPct(100);
                  }
                  const payload: {
                    body?: string;
                    media?: Array<{ mediaPath: string; mediaMime: string }>;
                  } = {};
                  if (trimmed) payload.body = trimmed;
                  if (uploaded.length) payload.media = uploaded;
                  const res = await api.conversations.send(id, payload);
                  if (res.error) throw new Error(res.error.message);
                  setText("");
                  setMediaFiles([]);
                  setUploadPct(null);
                  if (mediaInputRef.current) mediaInputRef.current.value = "";
                });
              }}
            >
              <label className="kc-chat-label">
                <div
                  className={
                    mediaFiles.length
                      ? "kc-chat-compose-box kc-chat-compose-box-media"
                      : "kc-chat-compose-box"
                  }
                >
                  {selectedMediaPreviews.length ? (
                    <div className="kc-selected-media-row">
                      {selectedMediaPreviews.map((item, idx) => (
                        <div className="kc-selected-media-chip" key={`${item.url}-${idx}`}>
                          <button
                            type="button"
                            className="kc-selected-media-open"
                            aria-label="Open selected media preview"
                            onClick={() => setPreview({ url: item.url, kind: item.kind })}
                          >
                            {item.kind === "video" ? (
                              <video className="kc-selected-media-preview" src={item.url} muted />
                            ) : (
                              <img className="kc-selected-media-preview" src={item.url} alt="" />
                            )}
                          </button>
                          <button
                            type="button"
                            className="kc-selected-media-remove"
                            aria-label="Remove selected media"
                            onClick={() => {
                              setMediaFiles((prev) => prev.filter((_, i) => i !== idx));
                              setUploadPct(null);
                              setPreview(null);
                              if (mediaInputRef.current) mediaInputRef.current.value = "";
                            }}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <textarea
                    className="kc-chat-input"
                    aria-label="Message to participant"
                    value={text}
                    maxLength={2000}
                    placeholder={mediaFiles.length ? "Add a caption" : "Type a message"}
                    onChange={(e) => {
                      const next = e.target.value;
                      setText(next);
                      if (next.trim()) notifyTyping(id);
                      else stopTyping(id);
                    }}
                    rows={3}
                  />
                </div>
                <input
                  ref={mediaInputRef}
                  className="kc-media-input-hidden"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                  onChange={(e) => {
                    setUploadPct(null);
                    const picked = Array.from(e.target.files ?? []);
                    if (!picked.length) return;
                    setMediaFiles((prev) => {
                      const merged = [...prev, ...picked];
                      return merged.slice(0, MAX_CHAT_MEDIA);
                    });
                    e.target.value = "";
                  }}
                />
                {uploadPct !== null ? (
                  <small className="kl-note">Uploading media: {uploadPct}%</small>
                ) : null}
              </label>
              <div className="kc-chat-actions">
                <Button
                  type="button"
                  variant="outline"
                  className="kc-chat-media-trigger"
                  onClick={() => mediaInputRef.current?.click()}
                  aria-label="Upload media"
                  disabled={busy || mediaFiles.length >= MAX_CHAT_MEDIA}
                >
                  <ImagePlus size={18} />
                </Button>
                <Button
                  disabled={busy || (!text.trim() && !mediaFiles.length)}
                  type="submit"
                  className="kc-chat-send"
                >
                  <Send size={16} />
                </Button>
              </div>
            </form>
          </div>
          <p className="kl-note kc-chat-note">
            Keep bookings and payments on Kalzo. Contact and off-platform payment details are
            blocked.
          </p>
        </section>
      </div>
      <Toaster
        position="top-center"
        closeButton
        duration={4500}
        toastOptions={{ unstyled: true, classNames: { toast: "kc-toast", title: "kc-toast-title", description: "kc-toast-desc", icon: "kc-toast-icon", closeButton: "kc-toast-close" } }}
      />
      <CallNudgeDialog
        open={nudge.show}
        participantName={participantLabel}
        onDismiss={nudge.close}
        onSchedule={() => {
          nudge.close();
          setOpen(true);
        }}
      />
      <CallsDrawer
        open={callsOpen}
        onOpenChange={setCallsOpen}
        meetings={d?.meetings ?? []}
        participantName={participantLabel}
        busy={busy}
        onDecide={(mid, accept) => void act(() => callApi(api.meetings.decide(mid, accept)))}
        onCancel={(mid) => void act(() => callApi(api.meetings.cancel(mid)))}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Schedule a Zoom call</DialogTitle>
          <DialogDescription>
            A 30-minute Zoom call hosted by Kalzo. Once the other person accepts, the join link
            appears here in your chat.
          </DialogDescription>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline">
                <CalendarIcon size={16} />
                {day ? day.toLocaleDateString("en-IN") : "Select date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 pointer-events-auto">
              <Calendar
                mode="single"
                selected={day}
                onSelect={setDay}
                disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))}
              />
            </PopoverContent>
          </Popover>
          <div className="kl-actions">
            <label>
              Hour
              <VintageFilterSelect
                variant="field"
                aria-label="Meeting hour"
                value={hour}
                options={Array.from({ length: 12 }, (_, i) => {
                  const h = String(i + 1);
                  return { value: h, label: h };
                })}
                onChange={(e) => setHour(e.target.value)}
              />
            </label>
            <label>
              Minutes
              <VintageFilterSelect
                variant="field"
                aria-label="Meeting minute"
                value={minute}
                options={["00", "15", "30", "45"].map((m) => ({ value: m, label: m }))}
                onChange={(e) => setMinute(e.target.value)}
              />
            </label>
            <label>
              AM / PM
              <VintageFilterSelect
                variant="field"
                aria-label="AM or PM"
                value={period}
                options={[
                  { value: "AM", label: "AM" },
                  { value: "PM", label: "PM" },
                ]}
                onChange={(e) => setPeriod(e.target.value)}
              />
            </label>
          </div>
          <p>All times are India Standard Time (IST).</p>
          <p className="kl-note">
            This call is going to be recorded. Do not discuss off-platform deals; doing so may lead
            to suspension of your account.
          </p>
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            I agree that this call may be recorded and shared privately with the participants.
          </label>
          <Button disabled={!day || !consent || busy} onClick={() => void book()}>
            Send meeting invitation
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={!!preview} onOpenChange={(next) => !next && setPreview(null)}>
        <DialogContent className="kc-image-preview-modal">
          <DialogTitle className="sr-only">Media preview</DialogTitle>
          <button
            type="button"
            className="kc-image-preview-close"
            aria-label="Close media preview"
            onClick={() => setPreview(null)}
          >
            <X size={16} />
          </button>
          {preview?.kind === "video" ? (
            <video src={preview.url} className="kc-image-preview" controls autoPlay playsInline />
          ) : preview ? (
            <img src={preview.url} alt="Chat media preview" className="kc-image-preview" />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
