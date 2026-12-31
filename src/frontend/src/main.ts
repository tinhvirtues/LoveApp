import { createApp } from "vue";
import { createPinia } from "pinia";

import App from "./App.vue";
import router from "./router";
import faviconUrl from "./assets/favicon.svg";
import { registerServiceWorker } from "./services/push";

import "./assets/main.css";

function ensureLink(rel: string, href: string, attributes: Record<string, string> = {}) {
  let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);

  if (!link) {
    link = document.createElement("link");
    link.rel = rel;
    document.head.appendChild(link);
  }

  link.href = href;
  Object.entries(attributes).forEach(([key, value]) => link.setAttribute(key, value));
  return link;
}

function ensureMeta(name: string, content: string) {
  let meta = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);

  if (!meta) {
    meta = document.createElement("meta");
    meta.name = name;
    document.head.appendChild(meta);
  }

  meta.content = content;
}

function installPwaMetadata() {
  ensureLink("icon", faviconUrl, { type: "image/svg+xml" });
  ensureLink("manifest", "/manifest.webmanifest");
  ensureLink("apple-touch-icon", "/icons/apple-touch-icon.png", {
    sizes: "180x180",
  });

  ensureMeta("theme-color", "#f45b83");
  ensureMeta("apple-mobile-web-app-capable", "yes");
  ensureMeta("apple-mobile-web-app-status-bar-style", "default");
  ensureMeta("apple-mobile-web-app-title", "Our Love");
}

installPwaMetadata();

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount("#app");

// Đăng ký trước Service Worker để PWA sẵn sàng. Việc xin quyền notification
// vẫn chỉ xảy ra khi người dùng chủ động bấm nút 🔔.
registerServiceWorker().catch((error) => {
  console.warn("Không thể đăng ký Service Worker:", error);
});
