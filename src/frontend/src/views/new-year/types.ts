export interface NewYearWish {
  icon: string;
  text: string;
}

export interface NewYearPhoto {
  id: string;
  imageUrl: string;
  title: string;
  caption: string;
  date: string;
}

export type LuckyEnvelopeContentType = "text" | "image" | "both";

export interface NewYearLuckyEnvelope {
  id: string;
  label: string;
  emoji: string;
  contentType: LuckyEnvelopeContentType;
  prizeText: string;
  fortuneText: string;
  imageUrl?: string | null;
}

export interface NewYearLantern {
  id: string;
  text: string;
  author: string;
  createdAtUtc: string;
}

export interface NewYearGreeting {
  isEnabled: boolean;
  unlockAtUtc: string | null;
  yearLabel: string;
  title: string;
  subtitle: string;
  senderDisplayName: string;
  receiverDisplayName: string;
  letterBody: string;
  signature: string;
  highlightTitle: string;
  fireworkSubline: string;
  fireworkTheme: "gold-rose" | "romantic-pink" | "midnight-violet";
  wishes: NewYearWish[];
  photos: NewYearPhoto[];
  luckyEnvelopes: NewYearLuckyEnvelope[];
  lanterns: NewYearLantern[];
  updatedAtUtc: string;
}

export interface NewYearStats {
  daysTogether: number;
  momentsCount: number;
  interactionsCount: number;
  placesCount: number;
}

export interface NewYearPayload {
  greeting: NewYearGreeting;
  canManage: boolean;
  isUnlocked: boolean;
  serverUtc: string;
  stats: NewYearStats;
}
