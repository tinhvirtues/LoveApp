export const CATEGORIES = [
  { value: "date", icon: "☕", label: "Hẹn hò" },
  { value: "confession", icon: "💌", label: "Tỏ tình" },
  { value: "travel", icon: "🧳", label: "Du lịch" },
  { value: "anniversary", icon: "🎂", label: "Kỷ niệm" },
  { value: "other", icon: "💗", label: "Khác" },
];

export function categoryMeta(value: string) {
  return CATEGORIES.find((item) => item.value === value) || CATEGORIES.at(-1);
}

export function displayDate(value: string | null | undefined) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || "")
    ? value.split("-").reverse().join("/")
    : "";
}

// Không dùng new Date(string) để tránh lệch múi giờ khi chuyển ngày.
export function parseDisplayDate(value: string | null | undefined) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((value || "").trim());
  if (!match) return "";
  const [, dd, mm, yyyy] = match;
  const d = Number(dd), m = Number(mm), y = Number(yyyy);
  if (y < 1 || y > 9999 || m < 1 || m > 12) return "";
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (d < 1 || d > days[m - 1]) return "";
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function todayIso() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
  });
  const parts = Object.fromEntries(formatter.formatToParts(new Date()).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function apiError(error: any, fallback: string) {
  if (error?.response?.status === 403) return "Chỉ người tạo địa điểm mới có thể sửa hoặc xóa.";
  return error?.response?.data?.message || fallback;
}
