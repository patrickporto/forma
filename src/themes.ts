export const themes = [
  {
    id: "cotton-candy",
    name: "Cotton Candy",
    colors: ["#FFD6EC", "#FFB3DE", "#D6B8FF", "#A9C8FF", "#C9F2FF"],
    accent: "#74265f",
  },
  {
    id: "deep-ocean",
    name: "Deep Ocean",
    colors: ["#E0F7FF", "#7FD4F5", "#2A8FD8", "#1446A0", "#0A1A4A"],
    accent: "#103d7c",
  },
  {
    id: "steel-sky",
    name: "Steel Sky",
    colors: ["#F1F5F9", "#CBD5E1", "#94A3B8", "#475569", "#0F172A"],
    accent: "#303e56",
  },
  {
    id: "grape-soda",
    name: "Grape Soda",
    colors: ["#F3E8FF", "#C084FC", "#9333EA", "#6B21A8", "#2E1065"],
    accent: "#501778",
  },
  {
    id: "midnight-bloom",
    name: "Midnight Bloom",
    colors: ["#0A0A1F", "#2A1650", "#7B2CBF", "#E05297", "#FFC2E0"],
    accent: "#792167",
  },
  {
    id: "lilac-haze",
    name: "Lilac Haze",
    colors: ["#F6F0FF", "#DCC8FF", "#B49CFF", "#7C6CF2", "#3B2E9E"],
    accent: "#44278f",
  },
  {
    id: "neon-citrus",
    name: "Neon Citrus",
    colors: ["#F4FF61", "#B8F94A", "#4FE08A", "#12B5A6", "#0A5C7A"],
    accent: "#095543",
  },
  {
    id: "aurora-night",
    name: "Aurora Night",
    colors: ["#0B1033", "#3B1E8A", "#2E8BC0", "#4FF0B4", "#D6FFE9"],
    accent: "#233885",
  },
] as const;
export const defaultTheme = themes[0].id;
export type ThemeId = (typeof themes)[number]["id"];
export function getTheme(id?: string) {
  return themes.find((t) => t.id === id) ?? themes[0];
}
export function canvasColor(id: ThemeId) {
  if (id === "midnight-bloom") return "#211e27";
  if (id === "aurora-night") return "#19232c";
  return "#fcfbf9";
}
