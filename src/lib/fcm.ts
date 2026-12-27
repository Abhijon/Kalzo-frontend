import { getToken, onMessage } from "firebase/messaging";
import { api } from "@/lib/api";
import { getFirebaseMessaging, readFirebaseWebConfig } from "@/lib/firebaseClient";
import { navigateFromPushData, pathFromPushData } from "@/lib/pushDeepLink";

const TOKEN_KEY = "kalzo_fcm_token";
let foregroundListening = false;
let pushNavListening = false;
let registerInFlight: Promise<string | null> | null = null;
let messagingSwReg: ServiceWorkerRegistration | null = null;

/** Website-only clients — always "web" so Android/iOS Chrome get webpush, not native FCM. */
function detectPlatform(): "web" | "android" | "ios" {
  return "web";
}

/** Mobile browsers often suppress page-level `new Notification` while the tab is focused. */
function isMobileWeb(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  // iPadOS 13+ desktop UA still has touch
  if (navigator.maxTouchPoints > 1 && /Macintosh/i.test(ua)) return true;
  return false;
}

async function ensureMessagingSw(cfg: NonNullable<ReturnType<typeof readFirebaseWebConfig>>) {
  if (!("serviceWorker" in navigator)) return null;
  if (messagingSwReg) return messagingSwReg;
  const qs = new URLSearchParams({
    apiKey: cfg.apiKey,
    authDomain: cfg.authDomain,
    projectId: cfg.projectId,
    messagingSenderId: cfg.messagingSenderId,
    appId: cfg.appId,
  });
  const reg = await navigator.serviceWorker.register(
    `/firebase-messaging-sw.js?${qs.toString()}`,
    { scope: "/" },
  );
  await navigator.serviceWorker.ready;
  messagingSwReg = reg;
  return reg;
}

/** Prefer SW showNotification — works on mobile Chrome foreground; page Notification often does not. */
async function showForegroundNotification(
  title: string,
  body: string,
  data: Record<string, string>,
) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

  const tag =
    data["tag"] ||
    (data.ticketId
      ? `kalzo-support-${data.ticketId}`
      : data.bookingId
        ? `kalzo-booking-${data.bookingId}`
        : data.conversationId
          ? `kalzo-chat-${data.conversationId}`
          : "kalzo-push");
  const opts: NotificationOptions = {
    body,
    data,
    icon: "/favicon.png",
    tag,
    renotify: true,
  };

  const useSw = isMobileWeb() || !("Notification" in window);
  if (useSw && "serviceWorker" in navigator) {
    try {
      const reg = messagingSwReg || (await navigator.serviceWorker.ready);
      await reg.showNotification(title, opts);
      console.log("[fcm] foreground shown via service worker");
      return;
    } catch (err) {
      console.warn("[fcm] SW showNotification failed, trying page Notification", err);
    }
  }

  try {
    const n = new Notification(title, opts);
    n.onclick = () => {
      n.close();
      navigateFromPushData(data);
    };
  } catch (err) {
    console.warn("[fcm] foreground Notification failed", err);
    // Last resort: SW even on desktop
    if ("serviceWorker" in navigator) {
      try {
        const reg = messagingSwReg || (await navigator.serviceWorker.ready);
        await reg.showNotification(title, opts);
      } catch {
        /* ignore */
      }
    }
  }
}

/** Listen for SW postMessage when notificationclick can't navigate(). */
export function listenPushNavigation() {
  if (typeof window === "undefined" || pushNavListening) return;
  if (!("serviceWorker" in navigator)) return;
  pushNavListening = true;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.type !== "KALZO_PUSH_NAV") return;
    const path =
      typeof data.path === "string" && data.path.startsWith("/")
        ? data.path
        : pathFromPushData(data as Record<string, string>);
    console.log("[fcm] SW navigation message", path);
    if (!path) return;
    navigateFromPushData({ url: path });
  });
}

/** Ask permission, get FCM token, POST /devices. No-op if Firebase env is missing. */
export async function registerFcmToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (registerInFlight) return registerInFlight;

  registerInFlight = (async () => {
    const cfg = readFirebaseWebConfig();
    if (!cfg) {
      console.info("[fcm] Skipped — set VITE_FIREBASE_* in .env to enable push.");
      return null;
    }

    try {
      listenPushNavigation();

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        console.warn("[fcm] notification permission not granted:", permission);
        return null;
      }

      const messaging = await getFirebaseMessaging();
      if (!messaging) return null;

      const swReg = await ensureMessagingSw(cfg);
      const token = await getToken(messaging, {
        vapidKey: cfg.vapidKey,
        serviceWorkerRegistration: swReg ?? undefined,
      });
      if (!token) return null;

      localStorage.setItem(TOKEN_KEY, token);

      const res = await api.devices.register({ token, platform: detectPlatform() });
      if (res.error) {
        console.warn("[fcm] device register failed:", res.error.message);
        return token;
      }
      console.log("[fcm] device registered OK, starting foreground listener");
      void listenForegroundMessages();
      return token;
    } catch (err) {
      console.warn("[fcm] register failed", err);
      return null;
    } finally {
      registerInFlight = null;
    }
  })();

  return registerInFlight;
}

export async function unregisterFcmToken() {
  if (typeof window === "undefined") return;
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  try {
    await api.devices.unregister(token);
  } catch {
    /* ignore */
  }
  localStorage.removeItem(TOKEN_KEY);
}

/** Foreground: show system notification (SW on mobile) + click → soft deep link. */
export async function listenForegroundMessages(
  onMsg?: (payload: { title?: string; body?: string; data?: Record<string, string> }) => void,
) {
  if (foregroundListening) return () => {};
  const messaging = await getFirebaseMessaging();
  if (!messaging) return () => {};
  foregroundListening = true;

  return onMessage(messaging, (payload) => {
    const title = payload.notification?.title || payload.data?.title || "Kalzo";
    const body = payload.notification?.body || payload.data?.body || "";
    const data = { ...((payload.data as Record<string, string>) || {}) };
    // Normalize deep link onto data for click handler / SW notificationclick
    data.url = pathFromPushData(data);
    console.log("[fcm] foreground message", { title, body, data, mobile: isMobileWeb() });

    void showForegroundNotification(title, body, data);
    onMsg?.({ title, body, data });
  });
}
