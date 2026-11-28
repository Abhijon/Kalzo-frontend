import { getToken, onMessage } from "firebase/messaging";
import { api } from "@/lib/api";
import { getFirebaseMessaging, readFirebaseWebConfig } from "@/lib/firebaseClient";
import { navigateFromPushData, pathFromPushData } from "@/lib/pushDeepLink";

const TOKEN_KEY = "kalzo_fcm_token";
let foregroundListening = false;
let pushNavListening = false;
let registerInFlight: Promise<string | null> | null = null;

function detectPlatform(): "web" | "android" | "ios" {
  if (typeof navigator === "undefined") return "web";
  const ua = navigator.userAgent || "";
  if (/android/i.test(ua)) return "android";
  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  return "web";
}

async function ensureMessagingSw(cfg: NonNullable<ReturnType<typeof readFirebaseWebConfig>>) {
  if (!("serviceWorker" in navigator)) return null;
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
  return reg;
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

/** Foreground: show Notification + click → deep link (Win+N / toast click). */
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
    // Normalize deep link onto data for click handler
    data.url = pathFromPushData(data);
    console.log("[fcm] foreground message", { title, body, data });

    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        const n = new Notification(title, {
          body,
          data,
          icon: "/favicon.png",
          tag: data.bookingId ? `kalzo-booking-${data.bookingId}` : "kalzo-push",
        });
        n.onclick = () => {
          n.close();
          navigateFromPushData(data);
        };
      } catch (err) {
        console.warn("[fcm] foreground Notification failed", err);
      }
    }
    onMsg?.({ title, body, data });
  });
}
