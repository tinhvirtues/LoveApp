// Firework effects are purely visual: the .NET API and database do not need new fields.
// All participants pick the same template when given the same interaction/gift ID.
export const FIREWORK_SHOW_MS = 5600;

export const FIREWORK_TEMPLATES = [
  {
    id: "bloom",
    title: "Hoa nở rực rỡ",
    symbol: "🎆",
    description: "Những chùm sáng nở tròn nhiều tầng.",
  },
  {
    id: "rings",
    title: "Vòng sáng đôi",
    symbol: "✨",
    description: "Hai vòng sáng lan tỏa nối tiếp nhau.",
  },
  {
    id: "hearts",
    title: "Trái tim trên trời",
    symbol: "💗",
    description: "Từng trái tim phát sáng trên bầu trời.",
  },
  {
    id: "comets",
    title: "Mưa sao băng",
    symbol: "🌠",
    description: "Những vệt sao dài lao qua màn đêm.",
  },
  {
    id: "willow",
    title: "Thác vàng",
    symbol: "🌟",
    description: "Tia vàng rủ xuống như cành liễu.",
  },
  {
    id: "spiral",
    title: "Xoắn ốc ngân hà",
    symbol: "🌀",
    description: "Hai dải sáng cuộn thành vòng xoắn.",
  },
  {
    id: "stars",
    title: "Ngôi sao ước nguyện",
    symbol: "⭐",
    description: "Pháo hoa nở thành hình ngôi sao.",
  },
  {
    id: "finale",
    title: "Đại tiệc sắc màu",
    symbol: "🌈",
    description: "Liên hoàn pháo hoa bùng nổ rực rỡ.",
  },
];

export function randomFireworkTemplate(except = "") {
  const candidates = FIREWORK_TEMPLATES.filter((entry) => entry.id !== except);
  const pool = candidates.length ? candidates : FIREWORK_TEMPLATES;
  return pool[Math.floor(Math.random() * pool.length)].id;
}

// FNV-1a 32-bit hash, stable on both sender and recipient.
export function fireworkTemplateFromId(value) {
  if (value == null || value === "") return randomFireworkTemplate();
  let hash = 2166136261;
  for (const char of String(value)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return FIREWORK_TEMPLATES[(hash >>> 0) % FIREWORK_TEMPLATES.length].id;
}

const PALETTES = {
  pink: ["#ff5598", "#ffc0d7", "#ffdb74", "#ff79d5"],
  gold: ["#fff2a1", "#ffb936", "#ff802d", "#ffe0ad"],
  lavender: ["#9f7dff", "#e6bcff", "#7bdfff", "#ff9dd4"],
  rainbow: ["#ff6fa9", "#ffd45e", "#69e6ff", "#c49bff", "#8ef8ba"],
};

function spark(id: number | string, x: number, y: number, dx: string | number, dy: string | number, delay: number, duration: number, color: string, options: Record<string, any> = {}) {
  return {
    id,
    kind: options.kind || "burst",
    text: options.text || "",
    style: {
      left: `${x}%`,
      top: `${y}%`,
      "--dx": dx,
      "--dy": dy,
      "--delay": `${delay.toFixed(2)}s`,
      "--duration": `${duration.toFixed(2)}s`,
      "--spark-color": color,
      "--spark-size": `${options.size || 4}px`,
      "--drop": options.drop || "0vmin",
      "--turn": options.turn || "0deg",
    },
  };
}

export function makeFireworkSparks(variant, theme = "") {
  const palette = PALETTES[theme] || PALETTES.rainbow;
  const result = [];
  let id = 0;
  const colorAt = (i) => palette[i % palette.length];
  const put = (x, y, dx, dy, delay, duration, color, options) => {
    result.push(spark(id++, x, y, dx, dy, delay, duration, color, options));
  };

  if (variant === "comets") {
    for (let rocket = 0; rocket < 7; rocket++) {
      const x = 12 + ((rocket * 27) % 75);
      const launchDelay = rocket * 0.26;
      for (let trail = 0; trail < 17; trail++) {
        const offset = (trail - 8) * 1.3;
        const horizontal = (rocket % 2 ? -1 : 1) * (11 + rocket * 1.4) + offset;
        const vertical = -(65 + (rocket % 3) * 11 - Math.abs(offset) * 0.45);
        put(
          x,
          104,
          `${horizontal.toFixed(2)}vw`,
          `${vertical.toFixed(2)}vh`,
          launchDelay + trail * 0.045,
          1.85 + (trail % 4) * 0.09,
          colorAt(rocket + trail),
          { kind: "comet", size: trail % 4 === 0 ? 5 : 2 },
        );
      }
    }
    return result;
  }

  if (variant === "willow") {
    const centers = [
      [22, 27],
      [73, 24],
      [49, 17],
      [34, 39],
      [67, 42],
    ];
    centers.forEach(([x, y], burst) => {
      for (let i = 0; i < 34; i++) {
        const angle = (i / 33) * Math.PI;
        const spread = 9 + (i % 4) * 2.2;
        const dx = Math.cos(angle) * spread;
        const dy = -Math.sin(angle) * (7 + (i % 3) * 3);
        put(
          x,
          y,
          `${dx.toFixed(2)}vmin`,
          `${dy.toFixed(2)}vmin`,
          0.12 + burst * 0.44 + (i % 6) * 0.025,
          2.1 + (i % 4) * 0.11,
          PALETTES.gold[(i + burst) % PALETTES.gold.length],
          {
            kind: "willow",
            size: i % 4 === 0 ? 4 : 2,
            drop: `${22 + (i % 6) * 3}vmin`,
          },
        );
      }
    });
    return result;
  }

  if (variant === "spiral") {
    const centers = [
      [27, 34],
      [72, 31],
      [49, 52],
      [44, 22],
    ];
    centers.forEach(([x, y], burst) => {
      for (let arm = 0; arm < 2; arm++) {
        for (let i = 0; i < 28; i++) {
          const t = i / 27;
          const angle = t * 3.9 * Math.PI + arm * Math.PI + burst * 0.55;
          const radius = 2 + t * 17;
          const dx = Math.cos(angle) * radius;
          const dy = Math.sin(angle) * radius;
          put(
            x,
            y,
            `${dx.toFixed(2)}vmin`,
            `${dy.toFixed(2)}vmin`,
            0.14 + burst * 0.63 + t * 0.38,
            1.4 + t * 0.3,
            colorAt(i + arm * 2 + burst),
            {
              kind: "spiral",
              size: i % 7 === 0 ? 5 : 3,
              turn: `${Math.round(t * 300 + arm * 180)}deg`,
            },
          );
        }
      }
    });
    return result;
  }

  if (variant === "stars") {
    const centers = [
      [27, 31],
      [75, 32],
      [48, 55],
      [51, 17],
    ];
    centers.forEach(([x, y], burst) => {
      // Interpolate along the edges of an actual 5-point star outline.
      const vertices = Array.from({ length: 10 }, (_, point) => {
        const angle = -Math.PI / 2 + (point * Math.PI) / 5;
        const radius = point % 2 === 0 ? 18 : 7.8;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius];
      });
      for (let edge = 0; edge < vertices.length; edge++) {
        const a = vertices[edge];
        const b = vertices[(edge + 1) % vertices.length];
        for (let step = 0; step < 4; step++) {
          const t = step / 4;
          const dx = a[0] * (1 - t) + b[0] * t;
          const dy = a[1] * (1 - t) + b[1] * t;
          put(
            x,
            y,
            `${dx.toFixed(2)}vmin`,
            `${dy.toFixed(2)}vmin`,
            0.1 + burst * 0.73 + edge * 0.016 + step * 0.008,
            1.45,
            colorAt(edge + burst),
            { kind: "star", text: edge % 2 ? "✦" : "✧", size: 4 },
          );
        }
      }
    });
    return result;
  }

  if (variant === "finale") {
    const centers = [
      [16, 43],
      [83, 37],
      [50, 24],
      [31, 60],
      [69, 59],
      [23, 22],
      [77, 19],
      [44, 42],
      [58, 39],
      [50, 52],
    ];
    centers.forEach(([x, y], burst) => {
      const count = burst === 9 ? 52 : 30;
      for (let i = 0; i < count; i++) {
        const angle = (i * Math.PI * 2) / count + burst * 0.17;
        const radius = (burst === 9 ? 19 : 12) + (i % 3) * 2;
        const dx = Math.cos(angle) * radius;
        const dy = Math.sin(angle) * radius;
        put(
          x,
          y,
          `${dx.toFixed(2)}vmin`,
          `${dy.toFixed(2)}vmin`,
          0.08 + burst * 0.35 + (i % 5) * 0.016,
          1.4 + (i % 4) * 0.12,
          PALETTES.rainbow[(i + burst * 2) % PALETTES.rainbow.length],
          { kind: "finale", size: i % 6 === 0 ? 6 : 3 },
        );
      }
    });
    return result;
  }

  // Original four templates remain backwards-compatible.
  const positions = [
    [20, 32],
    [78, 34],
    [49, 23],
    [35, 59],
    [68, 60],
    [51, 45],
  ];
  for (
    let burst = 0;
    burst < (variant === "rings" || variant === "hearts" ? 5 : 6);
    burst++
  ) {
    const [x, y] = positions[burst];
    const delay = 0.12 + burst * 0.34;

    if (variant === "hearts") {
      for (let i = 0; i < 32; i++) {
        const angle = (i * 2 * Math.PI) / 32;
        const hx = 16 * Math.sin(angle) ** 3 * 0.77;
        const hy =
          -(
            13 * Math.cos(angle) -
            5 * Math.cos(2 * angle) -
            2 * Math.cos(3 * angle) -
            Math.cos(4 * angle)
          ) * 0.77;
        put(
          x,
          y,
          `${hx.toFixed(2)}vmin`,
          `${hy.toFixed(2)}vmin`,
          delay + (i % 3) * 0.017,
          1.28,
          colorAt(i + burst),
          { kind: "heart", text: "♥", size: 4 },
        );
      }
      continue;
    }

    const isRing = variant === "rings";
    const count = isRing ? 36 : 26;
    for (let i = 0; i < count; i++) {
      const angle = (i * Math.PI * 2) / count + burst * 0.17;
      const radius = isRing ? (i % 2 ? 10.4 : 17.5) : 9 + (i % 6) * 1.5;
      const dx = Math.cos(angle) * radius;
      const dy = Math.sin(angle) * radius;
      put(
        x,
        y,
        `${dx.toFixed(2)}vmin`,
        `${dy.toFixed(2)}vmin`,
        delay + (i % 4) * 0.02,
        1.15 + (i % 4) * 0.12,
        colorAt(i + burst * 2),
        { kind: isRing ? "ring" : "burst", size: i % 5 === 0 ? 6 : 3 },
      );
    }
  }
  return result;
}
