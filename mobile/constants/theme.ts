/** Design tokens — docs/DESIGN_SYSTEM.md §1 (sampled from docs/design/02). */
export const colors = {
  primary: "#DA2833", // red-500
  primaryDark: "#B10A16", // red-700
  redTop: "#F2303A",
  redMid: "#CE1E2B",
  redBottom: "#BE0D19",
  primarySoft: "#FEEBED", // red-tint-50
  redTint100: "#FEE5E5",
  redTint200: "#FED4D6",
  redOnTint: "#A4252A",
  success: "#0FA04F", // green-500
  successCheck: "#03B067",
  teal: "#027A70",
  tealRoute: "#1CAABC",
  routeTeal: "#0FA185",
  successSoft: "#E1F8EB", // green-tint-50
  greenPillBg: "#CEF2D6",
  greenPillFg: "#2F7A3F",
  info: "#3D6CCB", // blue-pill-fg
  infoSoft: "#CDE6FF", // blue-pill-bg
  warning: "#9A6A2E",
  warningSoft: "#F9F2E1",
  amber: "#E6AF36",
  ink: "#0B1523", // text-900
  ink700: "#272E37",
  inkMuted: "#617A92", // text-500 (02)
  ink400: "#A5ADB5",
  line: "#E3E8EF", // border
  divider: "#E9F0F8",
  surface: "#F4F7FC", // subtle / textarea
  page: "#F3F8FD", // mobile page-bg
  white: "#FFFFFF",
};

export const radius = { card: 16, panel: 12, btn: 14, chip: 8, pill: 999, tile: 12 };

/** Inter (latin-ext) — use instead of fontWeight so Android picks the right face. */
export const font = {
  r: { fontFamily: "Inter_400Regular" },
  m: { fontFamily: "Inter_500Medium" },
  sb: { fontFamily: "Inter_600SemiBold" },
  b: { fontFamily: "Inter_700Bold" },
} as const;

export const shadow = {
  card: { shadowColor: "#0B1523", shadowOpacity: 0.07, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  cta: { shadowColor: "#BE0D19", shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
};
