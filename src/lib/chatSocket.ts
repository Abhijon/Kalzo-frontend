import { API_BASE_URL, getAuthToken } from "@/lib/api";

export type ChatSocketMessage = {
  id: string;
  conversationId: string;
  senderUserId: string;
  body: string;
  imagePath?: string | null;
  imageUrl?: string | null;
  mediaMime?: string | null;
  media?: Array<{ path: string; mime: string; url: string }>;
  createdAt: string;
};

export type ChatTypingEvent = {
  type: "typing:start" | "typing:stop";
  conversationId: string;
  userId: string;
};

export type ChatPresenceEvent = {
  type: "presence:online" | "presence:offline";
  conversationId: string;
  userId: string;
  at?: string;
};

export type ChatSeenEvent = {
  type: "message:seen";
  conversationId: string;
  userId: string;
  seenAt: string;
  seenMessageId?: string;
};

type MessageHandler = (message: ChatSocketMessage) => void;
type TypingHandler = (event: ChatTypingEvent) => void;
type PresenceHandler = (event: ChatPresenceEvent) => void;
type SeenHandler = (event: ChatSeenEvent) => void;

function wsBaseUrl(): string {
  // API_BASE_URL is like http://localhost:8000/api/v1 or /api/v1
  let httpBase = API_BASE_URL.replace(/\/api\/v1\/?$/, "");
  if (httpBase.startsWith("/")) {
    httpBase = `${window.location.origin}`;
  }
  if (httpBase.startsWith("https://")) return httpBase.replace(/^https/, "wss");
  if (httpBase.startsWith("http://")) return httpBase.replace(/^http/, "ws");
  return `ws://${httpBase}`;
}

let socket: WebSocket | null = null;
let joinedConversationId: string | null = null;
const messageHandlers = new Set<MessageHandler>();
const typingHandlers = new Set<TypingHandler>();
const presenceHandlers = new Set<PresenceHandler>();
const seenHandlers = new Set<SeenHandler>();
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let typingIdleTimer: ReturnType<typeof setTimeout> | null = null;
let typingActive = false;

function emitMessage(message: ChatSocketMessage) {
  for (const h of messageHandlers) h(message);
}

function emitTyping(event: ChatTypingEvent) {
  for (const h of typingHandlers) h(event);
}

function emitPresence(event: ChatPresenceEvent) {
  for (const h of presenceHandlers) h(event);
}

function emitSeen(event: ChatSeenEvent) {
  for (const h of seenHandlers) h(event);
}

function clearReconnect() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect() {
  clearReconnect();
  reconnectTimer = setTimeout(() => {
    void connectChatSocket();
  }, 2500);
}

function sendRaw(payload: unknown) {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

export function connectChatSocket() {
  if (typeof window === "undefined") return;
  const token = getAuthToken();
  if (!token) {
    disconnectChatSocket();
    return;
  }
  if (
    socket &&
    (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  const url = `${wsBaseUrl()}/ws/chat?token=${encodeURIComponent(token)}`;
  const ws = new WebSocket(url);
  socket = ws;

  ws.onopen = () => {
    console.log("[chat-ws] connected");
    if (joinedConversationId) {
      ws.send(JSON.stringify({ type: "join", conversationId: joinedConversationId }));
    }
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(String(event.data));
      if (data?.type === "message:new" && data.message) {
        emitMessage(data.message as ChatSocketMessage);
        return;
      }
      if (
        (data?.type === "typing:start" || data?.type === "typing:stop") &&
        data.conversationId &&
        data.userId
      ) {
        emitTyping({
          type: data.type,
          conversationId: String(data.conversationId),
          userId: String(data.userId),
        });
        return;
      }
      if (
        (data?.type === "presence:online" || data?.type === "presence:offline") &&
        data.conversationId &&
        data.userId
      ) {
        emitPresence({
          type: data.type,
          conversationId: String(data.conversationId),
          userId: String(data.userId),
          at: typeof data.at === "string" ? data.at : undefined,
        });
        return;
      }
      if (
        data?.type === "message:seen" &&
        data.conversationId &&
        data.userId &&
        data.seenAt
      ) {
        emitSeen({
          type: "message:seen",
          conversationId: String(data.conversationId),
          userId: String(data.userId),
          seenAt: String(data.seenAt),
          seenMessageId:
            typeof data.seenMessageId === "string" ? data.seenMessageId : undefined,
        });
      }
    } catch {
      /* ignore */
    }
  };

  ws.onclose = () => {
    if (socket === ws) socket = null;
    scheduleReconnect();
  };

  ws.onerror = () => {
    try {
      ws.close();
    } catch {
      /* ignore */
    }
  };
}

export function disconnectChatSocket() {
  clearReconnect();
  if (typingIdleTimer) {
    clearTimeout(typingIdleTimer);
    typingIdleTimer = null;
  }
  typingActive = false;
  joinedConversationId = null;
  if (socket) {
    try {
      socket.close();
    } catch {
      /* ignore */
    }
    socket = null;
  }
}

export function joinConversationRoom(conversationId: string) {
  joinedConversationId = conversationId;
  connectChatSocket();
  sendRaw({ type: "join", conversationId });
}

export function leaveConversationRoom(conversationId?: string) {
  const id = conversationId || joinedConversationId;
  if (id) {
    if (typingActive) {
      sendRaw({ type: "typing:stop", conversationId: id });
      typingActive = false;
    }
    sendRaw({ type: "leave", conversationId: id });
  }
  if (!conversationId || joinedConversationId === conversationId) {
    joinedConversationId = null;
  }
}

/** Call while the user is typing; auto-sends typing:stop after idle. */
export function notifyTyping(conversationId: string) {
  if (!conversationId) return;
  if (!typingActive) {
    typingActive = true;
    sendRaw({ type: "typing:start", conversationId });
  }
  if (typingIdleTimer) clearTimeout(typingIdleTimer);
  typingIdleTimer = setTimeout(() => {
    typingActive = false;
    sendRaw({ type: "typing:stop", conversationId });
    typingIdleTimer = null;
  }, 1800);
}

export function stopTyping(conversationId: string) {
  if (typingIdleTimer) {
    clearTimeout(typingIdleTimer);
    typingIdleTimer = null;
  }
  if (!typingActive) return;
  typingActive = false;
  sendRaw({ type: "typing:stop", conversationId });
}

export function onChatMessage(handler: MessageHandler): () => void {
  messageHandlers.add(handler);
  return () => messageHandlers.delete(handler);
}

export function onChatTyping(handler: TypingHandler): () => void {
  typingHandlers.add(handler);
  return () => typingHandlers.delete(handler);
}

export function onChatPresence(handler: PresenceHandler): () => void {
  presenceHandlers.add(handler);
  return () => presenceHandlers.delete(handler);
}

export function onChatSeen(handler: SeenHandler): () => void {
  seenHandlers.add(handler);
  return () => seenHandlers.delete(handler);
}
