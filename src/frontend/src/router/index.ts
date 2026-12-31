import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "../stores/auth";
const LoginView = () => import("../views/auth/index.vue");
import AppLayout from "../layouts/AppLayout.vue";

// Tải từng nhóm view khi điều hướng, giúp giảm bundle ban đầu.
const HomeView = () => import("../views/home/index.vue");
const InteractionView = () => import("../views/interactions/index.vue");
const HistoryView = () => import("../views/history/index.vue");
const DiaryView = () => import("../views/diary/index.vue");
const MomentsView = () => import("../views/moments/index.vue");
const LoveMapView = () => import("../views/love-map/index.vue");
const GamesView = () => import("../views/games/index.vue");
const HomeGameView = () => import("../views/home-game/index.vue");
const PenaltyView = () => import("../views/penalty/index.vue");
const SettingsView = () => import("../views/settings/index.vue");
const SettingsStartDateView = () => import("../views/settings/components/StartDate.vue");
const SettingsProfileView = () => import("../views/settings/components/Profile.vue");
const SettingsAppearanceView = () => import("../views/settings/components/Appearance.vue");
const SettingsGiftsView = () => import("../views/settings/components/Gifts.vue");
const SettingsEventMenuView = () => import("../views/settings/components/EventMenu.vue");
const GiftOpenView = () => import("../views/gifts/open/index.vue");
const FireworksPreviewView = () => import("../views/gifts/previews/fireworks/index.vue");
const FlowersPreviewView = () => import("../views/gifts/previews/flowers/index.vue");
const NewYearView = () => import("../views/new-year/index.vue");
const HolidayEventView = () => import("../views/holiday-event/index.vue");

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/login", component: LoginView, meta: { guest: true } },
    {
      path: "/",
      component: AppLayout,
      children: [
        { path: "", component: HomeView },
        { path: "interactions", component: InteractionView },
        { path: "new-year", component: NewYearView },
        { path: "event/:type", component: HolidayEventView },
        { path: "fireworks-preview", component: FireworksPreviewView },
        { path: "flowers-preview", component: FlowersPreviewView },
        { path: "history", component: HistoryView },
        { path: "diary", component: DiaryView },
        { path: "moments", component: MomentsView },
        { path: "love-map", component: LoveMapView },
        { path: "games", component: GamesView },
        { path: "games/wardrobe", component: () => import("../views/WardrobeView.vue") },
        { path: "games/home", component: HomeGameView },
        { path: "games/penalty", component: PenaltyView },
        { path: "penalty", redirect: "/games/penalty" },
        { path: "settings", component: SettingsView },
        { path: "settings/start-date", component: SettingsStartDateView },
        { path: "settings/profile", component: SettingsProfileView },
        { path: "settings/appearance", component: SettingsAppearanceView },
        {
          path: "settings/gifts",
          component: SettingsGiftsView,
        },
        {
          path: "settings/event-menu",
          component: SettingsEventMenuView,
        },
        {
          path: "gifts/received/:id",
          component: GiftOpenView,
        },
      ],
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});

router.beforeEach((to) => {
  const auth = useAuthStore();
  if (!to.meta.guest && !auth.isAuthenticated) return "/login";
  if (to.meta.guest && auth.isAuthenticated) return "/";
});

export default router;
