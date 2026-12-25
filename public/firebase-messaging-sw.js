/* Kalzo FCM service worker — config passed as query params from the app. */
/* eslint-disable no-undef */
importScripts("https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js");

function unwrapData(raw) {
  if (!raw || typeof raw !== "object") return {};
  // Some Chrome/FCM builds nest payload data
  if (raw.FCM_MSG && raw.FCM_MSG.data) return raw.FCM_MSG.data;
  if (
    raw.data &&
    typeof raw.data === "object" &&
    (raw.data.bookingId || raw.data.audience || raw.data.ticketId || raw.data.url)
  ) {
    return raw.data;
  }
  return raw;
}

function pathFromPushData(data) {
  data = unwrapData(data);
  var bookingId = String(data.bookingId || data.booking_id || "").trim();
  var conversationId = String(data.conversationId || data.conversation_id || "").trim();
  var ticketId = String(data.ticketId || data.ticket_id || "").trim();
  var audience = String(data.audience || "").trim().toLowerCase();
  var explicit = String(data.url || data.link || data.path || "").trim();

  if (explicit.charAt(0) === "/") return explicit;
  if (explicit.indexOf("http") === 0) {
    try {
      var u = new URL(explicit);
      var route = u.pathname + u.search;
      if (
        u.pathname.indexOf("/bookings") === 0 ||
        u.pathname.indexOf("/artist") === 0 ||
        u.pathname.indexOf("/account") === 0 ||
        u.pathname.indexOf("/conversations") === 0 ||
        u.pathname.indexOf("/support") === 0
      ) {
        return route;
      }
    } catch (e) {}
  }

  if (ticketId) return "/support?ticket=" + encodeURIComponent(ticketId);

  if (conversationId) return "/conversations/" + conversationId;

  if (audience === "artist") {
    return bookingId ? "/artist/bookings/" + bookingId : "/artist";
  }
  if (audience === "customer") {
    return bookingId ? "/bookings/" + bookingId : "/account";
  }
  if (bookingId) return "/bookings/" + bookingId;
  return "/";
}

(function () {
  try {
    var params = new URL(self.location.href).searchParams;
    var config = {
      apiKey: params.get("apiKey") || "",
      authDomain: params.get("authDomain") || "",
      projectId: params.get("projectId") || "",
      messagingSenderId: params.get("messagingSenderId") || "",
      appId: params.get("appId") || "",
    };
    if (!config.apiKey || !config.projectId) {
      console.warn("[kalzo-sw] Missing Firebase config query params");
      return;
    }
    firebase.initializeApp(config);
    var messaging = firebase.messaging();
    messaging.onBackgroundMessage(function (payload) {
      var title =
        (payload.notification && payload.notification.title) ||
        (payload.data && payload.data.title) ||
        "Kalzo";
      var body =
        (payload.notification && payload.notification.body) ||
        (payload.data && payload.data.body) ||
        "";
      var data = unwrapData(payload.data || {});
      // Ensure deep-link fields survive into notificationclick
      data.url = pathFromPushData(data);
      var tag =
        data.tag ||
        (data.ticketId
          ? "kalzo-support-" + data.ticketId
          : data.bookingId
            ? "kalzo-booking-" + data.bookingId
            : data.conversationId
              ? "kalzo-chat-" + data.conversationId
              : "kalzo-push");
      self.registration.showNotification(title, {
        body: body,
        data: data,
        icon: "/favicon.png",
        badge: "/favicon.png",
        tag: tag,
        renotify: true,
      });
    });
  } catch (err) {
    console.warn("[kalzo-sw] init failed", err);
  }
})();

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var data = unwrapData(event.notification.data || {});
  var path = pathFromPushData(data);
  var origin = self.location.origin;
  var targetUrl = origin + (path || "/");
  if ((!path || path === "/") && typeof data.link === "string" && data.link.indexOf(origin) === 0) {
    try {
      var linked = new URL(data.link);
      path = linked.pathname + linked.search;
      targetUrl = origin + path;
    } catch (e) {}
  }

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        var clientUrl;
        try {
          clientUrl = new URL(client.url);
        } catch (e) {
          continue;
        }
        if (clientUrl.origin !== origin) continue;
        if (!("focus" in client)) continue;

        // Soft nav via postMessage — avoid client.navigate() hard reload that
        // drops the page's FCM onMessage listener until re-register.
        return client.focus().then(function (focused) {
          var c = focused || client;
          c.postMessage({ type: "KALZO_PUSH_NAV", path: path });
          return c;
        });
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    }),
  );
});
