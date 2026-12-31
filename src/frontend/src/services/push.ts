import api from "./api";

function isIOS() {
  const ua = navigator.userAgent || "";
  const classicIOS = /iPad|iPhone|iPod/.test(ua);
  const iPadDesktopMode =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;

  return classicIOS || iPadDesktopMode;
}

export function isStandalonePwa() {
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    window.navigator.standalone === true
  );
}

export function pushCapability() {
  if (!window.isSecureContext) return "insecure";

  // iOS/iPadOS chỉ cho Web Push với web app đã Add to Home Screen.
  if (isIOS() && !isStandalonePwa()) return "ios-needs-install";

  if (
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return "unsupported";
  }

  if (Notification.permission === "denied") return "denied";
  return "supported";
}

export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return null;

  const registration = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
  });

  return registration;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

async function saveSubscription(subscription: PushSubscription) {
  const json = subscription.toJSON();

  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error("Browser trả về PushSubscription không đầy đủ.");
  }

  await api.post("/push/subscriptions", {
    endpoint: json.endpoint,
    keys: {
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
    },
  });
}

export async function enablePushNotifications() {
  const capability = pushCapability();

  if (capability !== "supported") {
    return { subscribed: false, reason: capability };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return {
      subscribed: false,
      reason: permission === "denied" ? "denied" : "not-granted",
    };
  }

  const registration = await registerServiceWorker();
  if (!registration) {
    return { subscribed: false, reason: "unsupported" };
  }

  const { data } = await api.get<{ publicKey: string }>("/push/public-key");
  if (!data?.publicKey) {
    throw new Error("Backend chưa cấu hình VAPID public key.");
  }

  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(data.publicKey) as BufferSource,
    });
  }

  await saveSubscription(subscription);
  return { subscribed: true, reason: "subscribed" };
}

// Không tự bật popup xin quyền. Hàm này chỉ đồng bộ lại subscription đã được
// người dùng cho phép từ trước, ví dụ sau khi reload hoặc backend/database restart.
export async function syncExistingPushSubscription() {
  if (pushCapability() !== "supported") {
    return false;
  }

  if (Notification.permission !== "granted") {
    return false;
  }

  const registration = await registerServiceWorker();
  if (!registration) return false;

  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return false;

  await saveSubscription(subscription);
  return true;
}

// Logout phải gỡ subscription khỏi backend để user đã đăng xuất không còn
// nhận notification của tài khoản cũ. Browser subscription cũng được unsubscribe.
export async function disablePushNotifications() {
  if (!("serviceWorker" in navigator)) return;

  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration) return;

  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;

  try {
    await api.post("/push/subscriptions/remove", {
      endpoint: subscription.endpoint,
    });
  } catch (error) {
    console.warn("Không thể xóa PushSubscription khỏi backend:", error);
  } finally {
    await subscription.unsubscribe();
  }
}
