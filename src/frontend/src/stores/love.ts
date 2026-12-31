import { defineStore } from "pinia";
import api from "../services/api";
import type { Couple, Interaction, ToastItem, InteractionType } from "../types/models";

export const useLoveStore = defineStore("love", {
  state: () => ({
    couple: null as Couple | null,

    history: [] as Interaction[],

    loading: false,

    // Interaction đang được InteractionModal hiện tại sử dụng.
    incoming: null as Interaction | null,

    toasts: [] as ToastItem[],

    /*
     * ID các interaction đã được thông báo trong phiên hiện tại.
     *
     * Mục đích:
     * SignalR và GET /interactions/unread có thể cùng trả về
     * một interaction.
     *
     * Ta vẫn giữ IsRead trong database như logic hiện tại,
     * nhưng không popup/toast cùng một interaction 2 lần
     * trong cùng một phiên web.
     */
    notifiedInteractionIds: [] as string[],

    // Cấu hình menu sự kiện / dịp lễ động trên Sidebar.
    eventMenu: {
      loaded: false,
      error: "",
      menuEnabled: true,
      menuLabel: "Năm mới",
      menuIcon: "🧧",
      eventType: "new-year" as "new-year" | "valentine" | "christmas" | "mid-autumn" | "anniversary",
      canManage: false,
    },
  }),

  getters: {
    unreadCount: (state) =>
      state.history.filter(
        (x) => !x.isRead && x.receiver.id === state.couple?.currentUser.id,
      ).length,

    interactionTypes: (state) => state.couple?.interactionTypes || [],

    quickInteractionTypes: (state) =>
      (state.couple?.interactionTypes || []).filter((x) => x.isQuickAction),

    interactionCatalog: (state) =>
      Object.fromEntries(
        (state.couple?.interactionTypes || []).map((x) => [x.code, x]),
      ),

    eventMenuRoute: (state) =>
      state.eventMenu.eventType === "new-year"
        ? "/new-year"
        : `/event/${state.eventMenu.eventType}`,
  },

  actions: {
    async loadCouple() {
      const { data } = await api.get<Couple>("/couples/me");

      this.couple = data;
    },

    async loadEventMenu() {
      try {
        const { data } = await api.get<{
          menuEnabled: boolean;
          menuLabel: string;
          menuIcon: string;
          eventType: "new-year" | "valentine" | "christmas" | "mid-autumn" | "anniversary";
          canManage: boolean;
        }>("/new-year/menu");
        this.eventMenu = {
          loaded: true,
          error: "",
          menuEnabled: data.menuEnabled,
          menuLabel: data.menuLabel || "Năm mới",
          menuIcon: data.menuIcon || "🧧",
          eventType: data.eventType || "new-year",
          canManage: data.canManage === true,
        };
      } catch (err: any) {
        const status = err?.response?.status;
        const serverMsg = err?.response?.data?.message;
        this.eventMenu.loaded = true;
        this.eventMenu.error =
          serverMsg ||
          (status === 404
            ? "Backend chưa có API /api/new-year/menu. Hãy rebuild và khởi động lại Backend API."
            : `Không thể tải cấu hình menu sự kiện (HTTP ${status || "network"}).`);
      }
    },

    async updateEventMenu(payload: {
      menuEnabled: boolean;
      menuLabel: string;
      menuIcon: string;
      eventType: "new-year" | "valentine" | "christmas" | "mid-autumn" | "anniversary";
    }) {
      const { data } = await api.put<{
        menuEnabled: boolean;
        menuLabel: string;
        menuIcon: string;
        eventType: "new-year" | "valentine" | "christmas" | "mid-autumn" | "anniversary";
        canManage: boolean;
      }>("/new-year/menu", payload);
      this.eventMenu = {
        loaded: true,
        error: "",
        menuEnabled: data.menuEnabled,
        menuLabel: data.menuLabel,
        menuIcon: data.menuIcon,
        eventType: data.eventType,
        canManage: data.canManage === true,
      };
      return data;
    },

    async updateStartDate(startDate: string) {
      if (!this.couple?.id) {
        throw new Error("Không tìm thấy thông tin cặp đôi.");
      }

      const { data } = await api.post("/couples/selectStartDate", {
        id: this.couple.id,
        startDate,
      });

      await this.loadCouple();

      return data;
    },

    async uploadAvatar(file: File) {
      const form = new FormData();
      form.append("file", file);

      const { data } = await api.post("/couples/avatar", form);
      await this.loadCouple();
      return data;
    },

    async removeAvatar() {
      const { data } = await api.delete("/couples/avatar");
      await this.loadCouple();
      return data;
    },

    async uploadBackground(file: File) {
      const form = new FormData();
      form.append("file", file);

      const { data } = await api.post("/couples/background", form);
      await this.loadCouple();
      return data;
    },

    async removeBackground() {
      const { data } = await api.delete("/couples/background");
      await this.loadCouple();
      return data;
    },

    async uploadMusic(file: File) {
      const form = new FormData();
      form.append("file", file);

      const { data } = await api.post("/couples/music", form);
      await this.loadCouple();
      return data;
    },

    async removeMusic() {
      const { data } = await api.delete("/couples/music");
      await this.loadCouple();
      return data;
    },

    async loadHistory() {
      const { data } = await api.get<Interaction[]>("/interactions?take=100");

      this.history = data;
    },

    async initialize() {
      this.loading = true;

      try {
        await Promise.all([
          this.loadCouple(),
          this.loadHistory(),
          this.loadEventMenu(),
        ]);
      } finally {
        this.loading = false;
      }
    },

    interactionMeta(type: string): InteractionType {
      if (type === "gift_flower") {
        return {
          code: type,
          label: "Quà hoa đặc biệt",
          icon: "💐",
        };
      }

      if (type === "gift_firework") {
        return {
          code: type,
          label: "Pháo hoa đặc biệt",
          icon: "🎆",
        };
      }

      return (
        this.couple?.interactionTypes?.find((x) => x.code === type) || {
          code: type,
          label: "Tương tác",
          icon: "💗",
          description: "",
          defaultMessage: "",
        }
      );
    },

    async sendInteraction(type: string, message: string) {
      const { data } = await api.post<Interaction>("/interactions", {
        type,
        message,
      });

      /*
       * Interaction gửi đi được thêm ngay
       * vào lịch sử phía người gửi.
       */
      const exists = this.history.some((item) => item.id === data.id);

      if (!exists) {
        this.history.unshift(data);
      }

      const meta = this.interactionMeta(type);

      this.pushToast(
        `${meta.icon} Đã gửi ${meta.label} tới ${data.receiver.displayName}.`,
      );

      return data;
    },

    /*
     * Hàm dùng chung cho:
     *
     * 1. SignalR InteractionReceived
     * 2. fallback GET /interactions/unread
     *
     * InteractionModal hiện tại KHÔNG cần sửa.
     *
     * Chỉ cần this.incoming = interaction
     * là modal hiện tại sẽ tự xuất hiện.
     */
    receiveInteraction(interaction: Interaction) {
      if (!interaction?.id) {
        return false;
      }

      /*
       * An toàn thêm một lớp:
       * chỉ xử lý interaction gửi tới user hiện tại.
       */
      const currentUserId = this.couple?.currentUser?.id;

      if (currentUserId && interaction.receiver?.id !== currentUserId) {
        return false;
      }

      /*
       * Nếu history đã có item thì không thêm trùng.
       *
       * Lưu ý:
       * KHÔNG dùng history để xác định đã notification chưa,
       * vì initialize() đã load history trước.
       *
       * Nếu dùng history để chặn, fallback /unread
       * sẽ không thể bật modal cho interaction bị miss.
       */
      const alreadyInHistory = this.history.some(
        (item) => item.id === interaction.id,
      );

      if (!alreadyInHistory) {
        this.history.unshift(interaction);
      }

      const interactionId = String(interaction.id);

      /*
       * SignalR vừa gửi xong, polling cũng chạy ngay sau đó
       * thì chỉ xử lý một lần.
       */
      if (this.notifiedInteractionIds.includes(interactionId)) {
        return false;
      }

      this.notifiedInteractionIds.push(interactionId);

      /*
       * Không cho array tăng vô hạn.
       * 200 interaction gần nhất là quá đủ
       * cho dedupe trong một phiên.
       */
      if (this.notifiedInteractionIds.length > 200) {
        this.notifiedInteractionIds.shift();
      }

      /*
       * Dòng này sử dụng chính modal hiện tại của bạn.
       * Không cần chỉnh InteractionModal.vue.
       */
      this.incoming = interaction;

      const meta = this.interactionMeta(interaction.type);

      this.pushToast(
        `${meta.icon} ${interaction.sender.displayName} vừa gửi: ${meta.label}`,
      );

      /*
       * true = interaction này vừa thực sự được notify.
       *
       * AppLayout dùng giá trị này để quyết định
       * có bật browser notification hay không.
       */
      return true;
    },

    /*
     * Fallback khi SignalR bị miss.
     */
    async syncUnreadInteractions() {
      const { data } = await api.get<Interaction[]>("/interactions/unread?take=50");

      const newlyReceived = [];

      for (const interaction of data) {
        const isNew = this.receiveInteraction(interaction);

        if (isNew) {
          newlyReceived.push(interaction);
        }
      }

      return newlyReceived;
    },

    async markAllRead() {
      await api.put("/interactions/read-all");

      this.history = this.history.map((x) => ({
        ...x,
        isRead: true,
      }));
    },

    /*
     * GIỮ NGUYÊN logic modal hiện tại.
     *
     * Không tự gọi API mark-read ở đây.
     */
    clearIncoming() {
      this.incoming = null;
    },

    pushToast(message: string) {
      const id = `${Date.now()}-${Math.random()}`;

      this.toasts.push({
        id,
        message,
      });

      window.setTimeout(() => this.removeToast(id), 4000);
    },

    removeToast(id: string) {
      this.toasts = this.toasts.filter((x) => x.id !== id);
    },
  },
});
