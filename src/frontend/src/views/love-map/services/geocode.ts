import type { MapAddressSuggestion, MapLocation } from "../../../types/models";
import {
  decode,
  isValid,
  isShort,
  isFull,
  recoverNearest,
} from "@erikmichelson/open-location-code-ts";
/** Gợi ý Photon có thêm lat/lng, không đổi interface dùng chung của dự án. */
export type MapSearchSuggestion = MapAddressSuggestion & MapLocation;

/**
 * Photon là dịch vụ tìm địa điểm dựa trên dữ liệu OpenStreetMap và có hỗ trợ
 * search-as-you-type. Không sử dụng Nominatim công cộng cho autocomplete:
 * https://operations.osmfoundation.org/policies/nominatim/
 *
 * Máy chủ demo của komoot chỉ phù hợp lưu lượng nhỏ. Có thể thay bằng một
 * máy chủ Photon riêng qua VITE_PHOTON_URL khi dự án phát triển.
 */
const PHOTON_URL =
  import.meta.env.VITE_PHOTON_URL?.trim() || "https://photon.komoot.io/api/";
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ITEMS = 60;
const MAX_RESULTS = 7;

interface PhotonProperties {
  name?: string;
  street?: string;
  housenumber?: string;
  postcode?: string;
  district?: string;
  locality?: string;
  city?: string;
  county?: string;
  state?: string;
  country?: string;
  countrycode?: string;
  osm_type?: string;
  osm_id?: number | string;
}
interface PhotonFeature {
  type?: string;
  properties?: PhotonProperties;
  geometry?: { type?: string; coordinates?: number[] };
}
interface PhotonResponse {
  features?: PhotonFeature[];
}
interface CachedSuggestions {
  expiresAt: number;
  results: MapSearchSuggestion[];
}

const cache = new Map<string, CachedSuggestions>();

export function isMapSearchCanceled(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function mapSearchError(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Không thể tìm địa điểm lúc này. Vui lòng thử lại.";
}

function normalizeKeyword(text: string): string {
  return text.trim().replace(/\s+/g, " ").slice(0, 160);
}

function formatSuggestion(feature: PhotonFeature): MapSearchSuggestion | null {
  const properties = feature.properties;
  const coords = feature.geometry?.coordinates;
  if (
    !properties ||
    feature.geometry?.type !== "Point" ||
    !Array.isArray(coords)
  ) {
    return null;
  }

  // GeoJSON dùng [kinh độ, vĩ độ], ngược thứ tự Leaflet [vĩ độ, kinh độ].
  const [lng, lat] = coords;
  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  )
    return null;

  const street = [properties.housenumber, properties.street]
    .filter(Boolean)
    .join(" ");
  const name = (
    properties.name ||
    street ||
    properties.city ||
    properties.locality ||
    properties.district ||
    properties.state ||
    "Địa điểm trên bản đồ"
  ).trim();

  const segments = [
    street,
    properties.locality,
    properties.district,
    properties.city,
    properties.county,
    properties.state,
    properties.country,
  ]
    .map((part) => (part || "").trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const address = segments
    .filter((part) => {
      const normalized = part.toLocaleLowerCase("vi");
      if (normalized === name.toLocaleLowerCase("vi") || seen.has(normalized))
        return false;
      seen.add(normalized);
      return true;
    })
    .join(", ");

  const id =
    properties.osm_id !== undefined && properties.osm_type
      ? `osm:${properties.osm_type}:${properties.osm_id}`
      : `point:${lat.toFixed(7)},${lng.toFixed(7)}`;

  return {
    id,
    name,
    address: address || name,
    lat,
    lng,
  };
}

/** Gợi ý khi gõ từ khóa; chọn mục đã có đủ tọa độ, không cần request thứ hai. */
export async function searchMapAddress(
  value: string,
  { signal }: { signal?: AbortSignal } = {},
): Promise<MapSearchSuggestion[]> {
  if (signal?.aborted) throw new DOMException("Đã hủy tìm kiếm", "AbortError");

  const text = normalizeKeyword(value);
  if (text.length < 3) return [];

  // Ưu tiên xử lý Plus Code trước khi tìm bằng Photon.
  const plusCodeResults = await searchPlusCode(text, signal);

  if (plusCodeResults !== null) {
    return plusCodeResults;
  }
  const key = text.toLocaleLowerCase("vi");
  const previous = cache.get(key);
  if (previous && previous.expiresAt > Date.now()) {
    return previous.results;
  }

  const url = new URL(PHOTON_URL);
  url.searchParams.set("q", text);
  url.searchParams.set("limit", String(MAX_RESULTS));
  // Máy chủ Photon public không hỗ trợ "vi" và trả HTTP 400.
  // "default" ưu tiên tên địa phương có trong dữ liệu OSM.
  url.searchParams.set("lang", "default");
  // Ưu tiên kết quả ở Việt Nam nhưng vẫn tìm được địa điểm ở nước ngoài.
  url.searchParams.set("lat", "16.05");
  url.searchParams.set("lon", "107.75");
  url.searchParams.set("zoom", "6");

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      signal,
      headers: { Accept: "application/json" },
    });
  } catch (error: unknown) {
    if (isMapSearchCanceled(error)) throw error;
    throw new Error("Không kết nối được dịch vụ tìm kiếm. Vui lòng thử lại.");
  }
  if (response.status === 429) {
    throw new Error(
      "Dịch vụ tìm kiếm đang giới hạn lượt gọi. Bạn thử lại sau nhé.",
    );
  }
  if (!response.ok) {
    if (response.status === 400) {
      throw new Error(
        "Yêu cầu Photon không hợp lệ. Hãy cập nhật bản sửa ngôn ngữ của Love Map.",
      );
    }
    throw new Error(
      "Photon tạm thời không khả dụng. Bạn có thể dùng nút Tìm thủ công phía dưới.",
    );
  }

  let data: PhotonResponse;
  try {
    data = (await response.json()) as PhotonResponse;
  } catch {
    throw new Error("Dữ liệu trả về không hợp lệ.");
  }
  if (!Array.isArray(data.features))
    throw new Error("Kết quả tìm kiếm không hợp lệ.");

  const unique = new Set<string>();
  const results = data.features
    .map(formatSuggestion)
    .filter((item): item is MapSearchSuggestion => {
      if (!item || unique.has(item.id)) return false;
      unique.add(item.id);
      return true;
    })
    .slice(0, MAX_RESULTS);

  // Không lưu dữ liệu từ các yêu cầu đã bị hủy.
  if (signal?.aborted) throw new DOMException("Đã hủy tìm kiếm", "AbortError");
  if (cache.size >= MAX_CACHE_ITEMS) cache.delete(cache.keys().next().value!);
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, results });
  return results;
}

/**
 * Chỉ dùng Nominatim theo thao tác chủ động của người dùng (bấm nút / Enter).
 * Chính sách máy chủ OSM công cộng cấm autocomplete và giới hạn tối đa 1 req/s.
 * https://operations.osmfoundation.org/policies/nominatim/
 */
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const MANUAL_INTERVAL_MS = 1200;
const MANUAL_CACHE_TTL_MS = 5 * 60 * 1000;
const manualCache = new Map<string, CachedSuggestions>();
let nextManualRequestAt = 0;

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted)
    return Promise.reject(new DOMException("Đã hủy", "AbortError"));
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      reject(new DOMException("Đã hủy", "AbortError"));
    };
    signal?.addEventListener("abort", abort, { once: true });
  });
}

interface NominatimPlace {
  osm_type?: string;
  osm_id?: number | string;
  place_id?: number | string;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
}

/** Fallback tìm địa chỉ theo yêu cầu, KHÔNG gọi tự động khi người dùng gõ. */
export async function searchMapAddressManual(
  value: string,
  { signal }: { signal?: AbortSignal } = {},
): Promise<MapSearchSuggestion[]> {
  const text = normalizeKeyword(value);
  if (text.length < 3) return [];
  const cacheKey = text.toLocaleLowerCase("vi");
  const cached = manualCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.results;

  // Giới hạn lượt gọi giữa nhiều ô tìm kiếm trong cùng một tab.
  const delay = Math.max(0, nextManualRequestAt - Date.now());
  nextManualRequestAt = Date.now() + delay + MANUAL_INTERVAL_MS;
  await waitWithSignal(delay, signal);
  if (signal?.aborted) throw new DOMException("Đã hủy", "AbortError");

  const url = new URL(NOMINATIM_URL);
  url.searchParams.set("q", text);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("accept-language", "vi");
  url.searchParams.set("viewbox", "102,24,110,8");
  url.searchParams.set("bounded", "0");

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      signal,
      headers: { Accept: "application/json" },
      referrerPolicy: "strict-origin-when-cross-origin",
    });
  } catch (error: unknown) {
    if (isMapSearchCanceled(error)) throw error;
    throw new Error("Không kết nối được OpenStreetMap. Vui lòng thử lại sau.");
  }
  if (response.status === 429) {
    throw new Error(
      "OpenStreetMap đang giới hạn lượt tìm. Vui lòng thử lại sau.",
    );
  }
  if (!response.ok)
    throw new Error("Tìm kiếm OpenStreetMap tạm thời không khả dụng.");
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("Dữ liệu tìm kiếm không hợp lệ.");

  const items = (data as NominatimPlace[]).map(
    (place): MapSearchSuggestion | null => {
      const lat = Number(place.lat);
      const lng = Number(place.lon);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180
      ) {
        return null;
      }
      const address = String(place.display_name || "").trim();
      const name = String(
        place.name || address.split(",")[0] || "Địa điểm trên bản đồ",
      ).trim();
      return {
        id: `osm:${place.osm_type || "place"}:${place.osm_id || place.place_id || `${lat},${lng}`}`,
        name,
        address: address || name,
        lat,
        lng,
      };
    },
  );
  const unique = new Set<string>();
  const results = items.filter((item): item is MapSearchSuggestion => {
    if (!item || unique.has(item.id)) return false;
    unique.add(item.id);
    return true;
  });

  if (signal?.aborted) throw new DOMException("Đã hủy", "AbortError");
  if (manualCache.size >= 40)
    manualCache.delete(manualCache.keys().next().value!);
  manualCache.set(cacheKey, {
    expiresAt: Date.now() + MANUAL_CACHE_TTL_MS,
    results,
  });
  return results;
}

/**
 * Giải mã Plus Code thành tọa độ.
 * Trả về null nếu input không phải Plus Code.
 */
async function searchPlusCode(
  value: string,
  signal?: AbortSignal,
): Promise<MapSearchSuggestion[] | null> {
  const text = value.trim();

  const match = text.match(
    /^([23456789CFGHJMPQRVWX0]{2,8}\+[23456789CFGHJMPQRVWX]{2,})(?:[\s,]+(.+))?$/i,
  );

  if (!match) return null;

  const code = match[1].toUpperCase();
  const locality = (match[2] || "").trim();

  if (!isValid(code)) {
    throw new Error("Plus Code không hợp lệ.");
  }

  let fullCode = code;

  // Mã rút gọn cần tọa độ tham chiếu của thành phố.
  if (isShort(code)) {
    if (!locality) {
      throw new Error("Vui lòng nhập thêm thành phố sau Plus Code.");
    }

    const city = locality.split(",")[0].trim();

    // Tìm trung tâm thành phố bằng Photon hiện tại.
    let references = await searchMapAddress(city, { signal });

    if (!references.length && city !== locality) {
      references = await searchMapAddress(locality, {
        signal,
      });
    }

    if (!references.length) {
      throw new Error("Không xác định được khu vực của Plus Code.");
    }

    const reference = references[0];

    fullCode = recoverNearest(code, reference.lat, reference.lng);
  } else if (!isFull(code)) {
    throw new Error("Plus Code không hợp lệ.");
  }

  // Giải mã lấy tọa độ tâm của ô Plus Code.
  const area = decode(fullCode);

  return [
    {
      id: `plus:${fullCode}`,
      name: code,
      address: locality ? `${code}, ${locality}` : `Plus Code ${fullCode}`,
      lat: area.latitudeCenter,
      lng: area.longitudeCenter,
    },
  ];
}
