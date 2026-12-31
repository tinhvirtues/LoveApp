export const PAGE_SIZE = 12;
export const MAX_TITLE = 120;
export const MAX_CONTENT = 10000;

export const MOODS = [
  { code: "love", icon: "🥰", label: "Yêu thương", color: "love" },
  { code: "happy", icon: "😊", label: "Hạnh phúc", color: "happy" },
  { code: "grateful", icon: "🌷", label: "Biết ơn", color: "grateful" },
  { code: "miss", icon: "🥺", label: "Nhớ nhung", color: "miss" },
  { code: "calm", icon: "☁️", label: "Bình yên", color: "calm" },
  { code: "sad", icon: "🌧️", label: "Tâm sự", color: "sad" },
];

export function moodMeta(code: string) {
  return MOODS.find((mood) => mood.code === code) || MOODS[0];
}
