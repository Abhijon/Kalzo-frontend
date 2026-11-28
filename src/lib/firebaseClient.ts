import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getMessaging, isSupported, type Messaging } from "firebase/messaging";

export type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
};

export function readFirebaseWebConfig(): FirebaseWebConfig | null {
  const env = (typeof import.meta !== "undefined" ? (import.meta as any).env : {}) || {};
  const apiKey = String(env.VITE_FIREBASE_API_KEY || "").trim();
  const authDomain = String(env.VITE_FIREBASE_AUTH_DOMAIN || "").trim();
  const projectId = String(env.VITE_FIREBASE_PROJECT_ID || "").trim();
  const messagingSenderId = String(env.VITE_FIREBASE_MESSAGING_SENDER_ID || "").trim();
  const appId = String(env.VITE_FIREBASE_APP_ID || "").trim();
  const vapidKey = String(env.VITE_FIREBASE_VAPID_KEY || "").trim();
  if (!apiKey || !authDomain || !projectId || !messagingSenderId || !appId || !vapidKey) {
    return null;
  }
  return { apiKey, authDomain, projectId, messagingSenderId, appId, vapidKey };
}

let app: FirebaseApp | null = null;
let messaging: Messaging | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  const cfg = readFirebaseWebConfig();
  if (!cfg) return null;
  if (app) return app;
  app = getApps().length
    ? getApps()[0]!
    : initializeApp({
        apiKey: cfg.apiKey,
        authDomain: cfg.authDomain,
        projectId: cfg.projectId,
        messagingSenderId: cfg.messagingSenderId,
        appId: cfg.appId,
      });
  return app;
}

export async function getFirebaseMessaging(): Promise<Messaging | null> {
  if (typeof window === "undefined") return null;
  if (!(await isSupported())) return null;
  const a = getFirebaseApp();
  if (!a) return null;
  if (!messaging) messaging = getMessaging(a);
  return messaging;
}
