/** Shared frontend contracts. Keep these in sync with LoveTogether.Api DTOs. */
export interface UserSummary {
  id: string;
  displayName: string;
  avatar?: string | null;
  username?: string;
}

export interface InteractionType {
  code: string;
  label: string;
  icon: string;
  defaultMessage?: string;
  description?: string;
  isQuickAction?: boolean;
}
export interface Interaction {
  id: string;
  type: string;
  message: string;
  sender: UserSummary;
  receiver: UserSummary;
  isRead: boolean;
  scheduledGiftId?: string | null;
  createdAt?: string;
}
export interface Couple {
  id: string;

  currentUser: UserSummary;
  partner: UserSummary;

  interactionTypes?: InteractionType[];

  startDate?: string | null;
  daysTogether?: number;

  // Thông tin hiển thị
  siteName: string;
  headerText: string;
  heroTitle?: string;
  loveQuote?: string;
  sidebarNote?: string;

  // Background
  backgroundImageUrl?: string | null;
  backgroundMusicUrl?: string | null;
}
export interface ToastItem {
  id: string;
  message: string;
}

export interface DiaryEntry {
  id: string;
  title: string;
  content: string;
  diaryDate: string; // yyyy-MM-dd
  mood: string;
  createdBy: UserSummary;
  createdAt?: string;
  updatedAt?: string | null;
}
export interface DiaryPage {
  items: DiaryEntry[];
  totalCount: number;
  hasMore?: boolean;
  page?: number;
  totalPages?: number;
}

export interface Moment {
  id: string;
  caption?: string;
  imageUrl: string;
  thumbnailUrl?: string | null;
  momentDate?: string;
  createdAt?: string;
  createdBy?: UserSummary;
  [key: string]: unknown;
}
export interface MapPoint {
  lat: number;
  lng: number;
}
export interface MapLocation extends MapPoint {
  name: string;
  address: string;
  id?: string;
}

/**
 * Thông tin gợi ý địa chỉ từ dịch vụ tìm kiếm.
 */
export interface MapAddressSuggestion {
  id: string;
  name: string;
  address: string;
}
export type LovePlaceStatus = "visited" | "wishlist";
export type LovePlaceCategory =
  | "date"
  | "confession"
  | "travel"
  | "anniversary"
  | "other";
export interface LinkedDiary {
  id: string;
  title: string;
  mood?: string;
  diaryDate: string;
}
export interface LinkedMoment {
  id: string;
  momentDate?: string;
  caption?: string;
  thumbnailUrl?: string | null;
  imageUrl: string;
}
export interface LovePlace {
  id: string;
  name: string;
  address?: string;
  latitude: number;
  longitude: number;
  status: LovePlaceStatus;
  category: LovePlaceCategory;
  memoryDate?: string | null;
  note?: string;
  createdBy?: UserSummary;
  diaries?: LinkedDiary[];
  moments?: LinkedMoment[];
  isFavorite: boolean;
}
export interface PlacePayload {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  status: LovePlaceStatus;
  category: LovePlaceCategory;
  memoryDate: string | null;
  note: string;
  diaryIds: string[];
  momentIds: string[];
}
export interface LinkOptions {
  diaries: LinkedDiary[];
  moments: LinkedMoment[];
  hasMoreDiaries: boolean;
  hasMoreMoments: boolean;
}

export interface GiftSettings {
  canManage: boolean;
  canSchedule: boolean;
  fireworkEnabled?: boolean;
  flowerEnabled?: boolean;
  [key: string]: unknown;
}
export interface GiftSchedule {
  id: string;
  kind: string;
  presentation: string;
  theme: string;
  message?: string;
  sendAtUtc: string;
  status: string;
  [key: string]: unknown;
}
