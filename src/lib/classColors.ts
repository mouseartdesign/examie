export const PRESET_CLASS_COLORS = [
  { hex: "#2563eb", name: "Blue" },
  { hex: "#4f46e5", name: "Indigo" },
  { hex: "#7c3aed", name: "Violet" },
  { hex: "#9333ea", name: "Purple" },
  { hex: "#c026d3", name: "Fuchsia" },
  { hex: "#db2777", name: "Pink" },
  { hex: "#e11d48", name: "Rose" },
  { hex: "#dc2626", name: "Red" },
  { hex: "#ea580c", name: "Orange" },
  { hex: "#d97706", name: "Amber" },
  { hex: "#ca8a04", name: "Yellow" },
  { hex: "#65a30d", name: "Lime" },
  { hex: "#16a34a", name: "Green" },
  { hex: "#059669", name: "Emerald" },
  { hex: "#0d9488", name: "Teal" },
  { hex: "#0891b2", name: "Cyan" },
  { hex: "#0284c7", name: "Sky" },
  { hex: "#475569", name: "Slate" },
];

/**
 * Calculates luminance to determine if text should be white or dark slate
 */
export function getContrastTextColor(hexColor?: string): string {
  if (!hexColor) return "#ffffff";

  let hex = hexColor.replace("#", "").trim();
  if (hex.length === 3) {
    hex = hex.split("").map((c) => c + c).join("");
  }
  if (hex.length !== 6) return "#ffffff";

  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);

  // Perceived brightness formula
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 165 ? "#0f172a" : "#ffffff";
}

/**
 * Automatically assigns a unique color from the preset palette to each class
 */
export function autoAssignClassColors(classes: string[], existingColors: Record<string, string> = {}): Record<string, string> {
  const result: Record<string, string> = { ...existingColors };
  classes.forEach((cls, index) => {
    if (!result[cls]) {
      const colorIndex = index % PRESET_CLASS_COLORS.length;
      result[cls] = PRESET_CLASS_COLORS[colorIndex].hex;
    }
  });
  return result;
}
