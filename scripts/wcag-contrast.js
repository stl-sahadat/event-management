// WCAG Contrast calculator utility & auditor
// WCAG 2.1 AA Relative Luminance & Contrast Ratio calculation

function parseColor(str) {
  if (!str) return [255, 255, 255, 1];
  str = str.trim();
  if (str.startsWith("#")) {
    let hex = str.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((c) => c + c)
        .join("");
    }
    const num = parseInt(hex, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 1];
  }
  const match = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (match) {
    return [
      parseInt(match[1], 10),
      parseInt(match[2], 10),
      parseInt(match[3], 10),
      match[4] !== undefined ? parseFloat(match[4]) : 1,
    ];
  }
  return [255, 255, 255, 1];
}

function rgbToHex(r, g, b) {
  return (
    "#" +
    [r, g, b]
      .map((x) => Math.round(x).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function composite(fg, bg) {
  const alpha = fg[3] !== undefined ? fg[3] : 1;
  if (alpha >= 1) return [fg[0], fg[1], fg[2]];
  const r = Math.round(fg[0] * alpha + bg[0] * (1 - alpha));
  const g = Math.round(fg[1] * alpha + bg[1] * (1 - alpha));
  const b = Math.round(fg[2] * alpha + bg[2] * (1 - alpha));
  return [r, g, b];
}

function getLuminance(r, g, b) {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    c = c / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function getContrast(rgb1, rgb2) {
  const l1 = getLuminance(rgb1[0], rgb1[1], rgb1[2]);
  const l2 = getLuminance(rgb2[0], rgb2[1], rgb2[2]);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

const auditPairs = [
  { name: "Site B Main Text on White", fg: [15, 41, 32], bg: [255, 255, 255] },
  {
    name: "Site B Primary Green on White",
    fg: [0, 122, 61],
    bg: [255, 255, 255],
  },
  {
    name: "Site B White on Primary Green",
    fg: [255, 255, 255],
    bg: [0, 122, 61],
  },
  { name: "Site B Gold on White", fg: [180, 83, 9], bg: [255, 255, 255] },
  {
    name: "Site B Light Gold on Primary Green",
    fg: [232, 182, 93],
    bg: [0, 122, 61],
  },
  {
    name: "Site A Orange Nav Link on White",
    fg: [251, 146, 60],
    bg: [255, 255, 255],
  },
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    parseColor,
    rgbToHex,
    composite,
    getLuminance,
    getContrast,
    auditPairs,
  };
}

if (typeof require !== "undefined" && require.main === module) {
  console.log("--- WCAG Contrast Analysis ---");
  auditPairs.forEach((p) => {
    const ratio = getContrast(p.fg, p.bg);
    const passAA =
      ratio >= 4.5 ? "PASS (AA)" : ratio >= 3.0 ? "PASS (Large AA)" : "FAIL";
    const passAAA = ratio >= 7.0 ? "PASS (AAA)" : "FAIL";
    console.log(
      `${p.name}: ${ratio.toFixed(2)}:1 -> ${passAA} | AAA: ${passAAA}`,
    );
  });
}
