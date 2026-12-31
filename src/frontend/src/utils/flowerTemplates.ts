export const FLOWER_SHOW_MS = 6000;

export const FLOWER_TEMPLATES = [
  {
    id: "bouquet",
    title: "Bó hoa tình yêu",
    symbol: "💐",
    description: "Những bông hoa hội tụ thành bó.",
  },
  {
    id: "petal-rain",
    title: "Mưa hoa dịu dàng",
    symbol: "🌸",
    description: "Cánh hoa rơi lả lướt trong gió.",
  },
  {
    id: "bloom",
    title: "Hoa nở khắp trời",
    symbol: "🌷",
    description: "Những chùm hoa tỏa rộng nhiều tầng.",
  },
  {
    id: "garden",
    title: "Vườn hoa nhún nhảy",
    symbol: "🌻",
    description: "Hoa lớn lên từ chân trời.",
  },
  {
    id: "heart",
    title: "Trái tim bằng hoa",
    symbol: "💗",
    description: "Những bông hoa kết thành trái tim.",
  },
  {
    id: "spiral",
    title: "Xoáy hoa cổ tích",
    symbol: "🌀",
    description: "Các bông hoa tỏa theo vòng xoắn.",
  },
  {
    id: "rainbow",
    title: "Cầu vồng hoa",
    symbol: "🌈",
    description: "Dải hoa cong như chiếc cầu vồng.",
  },
  {
    id: "butterflies",
    title: "Bướm mang hoa",
    symbol: "🦋",
    description: "Bướm và hoa cùng bay qua khung hình.",
  },
];

export function randomFlowerTemplate(except = "") {
  const candidates = FLOWER_TEMPLATES.filter((entry) => entry.id !== except);
  const pool = candidates.length ? candidates : FLOWER_TEMPLATES;
  return pool[Math.floor(Math.random() * pool.length)].id;
}

export function flowerTemplateFromId(value) {
  if (value == null || value === "") return randomFlowerTemplate();
  let hash = 2166136261;
  for (const char of String(value)) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return FLOWER_TEMPLATES[(hash >>> 0) % FLOWER_TEMPLATES.length].id;
}

function emojiForTheme(theme = "rose", index = 0) {
  const map = {
    rose: ["🌹", "🌺", "💗", "🌹"],
    tulip: ["🌷", "🌸", "💗", "🌷"],
    sunflower: ["🌻", "✨", "💛", "🌻"],
  };

  const list = map[theme] || ["💐", "🌸", "💗"];
  return list[index % list.length];
}

function piece(id: number | string, x: number | string, y: number | string, options: Record<string, any> = {}) {
  return {
    id,
    kind: options.kind || "float",
    text: options.text || "🌸",
    style: {
      left: typeof x === "number" ? `${x}%` : x,
      top: typeof y === "number" ? `${y}%` : y,
      "--dx": options.dx || "0px",
      "--dy": options.dy || "0px",
      "--dx-mid": options.dxMid || "0px",
      "--delay": `${(options.delay || 0).toFixed(2)}s`,
      "--duration": `${(options.duration || 3.4).toFixed(2)}s`,
      "--rotate": options.rotate || "0deg",
      "--scale": String(options.scale || 1),
      "--flower-size": options.size || "28px",
      "--opacity": String(options.opacity || 1),
    },
  };
}

export function makeFlowerPieces(variant, theme = "rose") {
  const items = [];
  let id = 0;

  if (variant === "petal-rain") {
    for (let i = 0; i < 22; i++) {
      items.push(
        piece(id++, 3 + ((i * 19) % 94), -8 - (i % 3) * 8, {
          kind: "rain",
          text: emojiForTheme(theme, i),
          dx: `${-20 + (i % 7) * 12}px`,
          dy: "120vh",
          delay: (i % 8) * 0.16,
          duration: 3.1 + (i % 6) * 0.28,
          rotate: `${-40 + (i % 9) * 16}deg`,
          size: `${22 + (i % 4) * 5}px`,
          opacity: 0.96,
        }),
      );
    }
    return items;
  }

  if (variant === "bloom") {
    const centers = [
      [28, 34],
      [71, 33],
      [50, 49],
    ];
    centers.forEach(([x, y], burstIndex) => {
      for (let i = 0; i < 16; i++) {
        const angle = (i * Math.PI * 2) / 16;
        const radius = 8 + (i % 4) * 2.2 + burstIndex * 0.8;
        items.push(
          piece(id++, x, y, {
            kind: "burst",
            text: emojiForTheme(theme, i + burstIndex),
            dx: `${(Math.cos(angle) * radius).toFixed(2)}vmin`,
            dy: `${(Math.sin(angle) * radius).toFixed(2)}vmin`,
            delay: burstIndex * 0.28 + (i % 4) * 0.03,
            duration: 1.9 + (i % 5) * 0.1,
            rotate: `${i * 21}deg`,
            size: `${20 + (i % 4) * 5}px`,
          }),
        );
      }
    });
    return items;
  }

  if (variant === "garden") {
    for (let i = 0; i < 15; i++) {
      const x = 6 + i * 6.2;
      items.push(
        piece(id++, x, 90, {
          kind: "grow",
          text: emojiForTheme(theme, i),
          dx: `${(i % 2 === 0 ? -1 : 1) * (3 + (i % 4) * 2)}px`,
          dy: `${-(34 + (i % 5) * 6)}vh`,
          delay: i * 0.09,
          duration: 2.9 + (i % 4) * 0.12,
          rotate: `${-18 + (i % 7) * 6}deg`,
          size: `${22 + (i % 3) * 6}px`,
        }),
      );
    }
    return items;
  }

  if (variant === "heart") {
    const x = 50;
    const y = 46;
    for (let i = 0; i < 34; i++) {
      const angle = (i * 2 * Math.PI) / 34;
      const hx = 16 * Math.sin(angle) ** 3 * 0.7;
      const hy =
        -(
          13 * Math.cos(angle) -
          5 * Math.cos(2 * angle) -
          2 * Math.cos(3 * angle) -
          Math.cos(4 * angle)
        ) * 0.62;
      items.push(
        piece(id++, x, y, {
          kind: "heart",
          text: emojiForTheme(theme, i),
          dx: `${hx.toFixed(2)}vmin`,
          dy: `${hy.toFixed(2)}vmin`,
          delay: (i % 5) * 0.03,
          duration: 2.4,
          rotate: `${i * 13}deg`,
          size: `${18 + (i % 4) * 4}px`,
        }),
      );
    }
    return items;
  }

  if (variant === "spiral") {
    for (let i = 0; i < 44; i++) {
      const progress = i / 43;
      const angle = progress * Math.PI * 4.5 + 0.7;
      const radius = 2 + progress * 24;
      items.push(
        piece(id++, 50, 48, {
          kind: "spiral",
          text: emojiForTheme(theme, i),
          dx: `${(Math.cos(angle) * radius).toFixed(2)}vmin`,
          dy: `${(Math.sin(angle) * radius).toFixed(2)}vmin`,
          delay: (i % 8) * 0.055,
          duration: 2.5 + (i % 4) * 0.12,
          rotate: `${(i * 31) % 360}deg`,
          size: `${18 + (i % 4) * 4}px`,
        }),
      );
    }
    return items;
  }

  if (variant === "rainbow") {
    for (let i = 0; i < 42; i++) {
      const progress = i / 41;
      const angle = Math.PI * (1 - progress);
      const layer = i % 3;
      const radius = 21 + layer * 3;
      const dx = Math.cos(angle) * radius;
      const dy = -Math.sin(angle) * radius;
      items.push(
        piece(id++, 50, 79, {
          kind: "rainbow",
          text: emojiForTheme(theme, i),
          dx: `${dx.toFixed(2)}vmin`,
          dy: `${dy.toFixed(2)}vmin`,
          delay: progress * 0.7 + layer * 0.06,
          duration: 2.8,
          rotate: `${i * 17}deg`,
          size: `${19 + layer * 5}px`,
        }),
      );
    }
    return items;
  }

  if (variant === "butterflies") {
    for (let i = 0; i < 21; i++) {
      const left = -12 - (i % 4) * 6;
      const y = 12 + ((i * 23) % 75);
      const isButterfly = i % 3 === 0;
      items.push(
        piece(id++, left, y, {
          kind: "butterfly",
          text: isButterfly ? "🦋" : emojiForTheme(theme, i),
          dx: `${115 + (i % 3) * 15}vw`,
          dxMid: `${(115 + (i % 3) * 15) * 0.55}vw`,
          dy: `${-9 + (i % 7) * 3}vh`,
          delay: (i % 10) * 0.19,
          duration: 2.5 + (i % 5) * 0.23,
          rotate: `${-20 + (i % 6) * 9}deg`,
          size: `${23 + (i % 4) * 5}px`,
        }),
      );
    }
    return items;
  }

  // bouquet
  const bouquetPositions = [
    [50, 88, "0px", "-44vh"],
    [44, 92, "-4vw", "-36vh"],
    [56, 92, "4vw", "-36vh"],
    [38, 96, "-8vw", "-30vh"],
    [62, 96, "8vw", "-30vh"],
    [47, 96, "-2vw", "-27vh"],
    [53, 96, "2vw", "-27vh"],
    [34, 98, "-11vw", "-24vh"],
    [66, 98, "11vw", "-24vh"],
  ];
  bouquetPositions.forEach(([x, y, dx, dy], index) => {
    items.push(
      piece(id++, x, y, {
        kind: "bouquet",
        text: emojiForTheme(theme, index),
        dx,
        dy,
        delay: index * 0.11,
        duration: 2.3 + (index % 3) * 0.14,
        rotate: `${-12 + index * 3}deg`,
        size: `${26 + (index % 3) * 5}px`,
      }),
    );
  });
  return items;
}
