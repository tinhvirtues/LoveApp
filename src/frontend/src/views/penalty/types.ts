export type GameMode = "2p" | "online" | "1p";

export type AccessoryType = "none" | "bunny" | "cat" | "crown" | "heart";

export type HairStyleType = "short" | "bob" | "ponytail" | "none";

export type BallStyle = "classic" | "face-full" | "face-soccer";

export interface ImageCrop {
  zoom: number; // 1 to 2.8
  offsetX: number; // -50 to 50 (%)
  offsetY: number; // -50 to 50 (%)
}

export type Outfit = 'casual' | 'sport' | 'denim' | 'garden';

export interface PlayerConfig {
  outfit?: Outfit;
  id: "p1" | "p2";
  name: string;
  imageUrl: string | null;
  crop: ImageCrop;
  jerseyColor: string;
  accessory: AccessoryType;
  hairStyle?: HairStyleType;
  skinTone: string;
}

export interface BallConfig {
  style: BallStyle;
  imageUrl: string | null;
  crop: ImageCrop;
}

export type ShotTargetIndex = 0 | 1 | 2 | 3 | 4; // 0: Trái cao, 1: Trái thấp, 2: Giữa, 3: Phải thấp, 4: Phải cao

export type DiveDirection = "left-high" | "left-low" | "center" | "right-low" | "right-high";

export interface ShotOutcome {
  round: number;
  shooter: "p1" | "p2";
  keeper: "p1" | "p2";
  target: ShotTargetIndex;
  dive: ShotTargetIndex;
  scored: boolean;
  saved: boolean;
  missed: boolean;
  reason: string;
}

export type TurnPhase =
  | "setup"
  | "p1-aim"
  | "handoff-to-keeper"
  | "waiting-keeper"
  | "keeper-dive"
  | "waiting-reveal"
  | "animating"
  | "round-result"
  | "match-over";
