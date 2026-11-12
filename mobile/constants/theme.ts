/** Design tokens shared with web/tailwind.config.ts (SPEC §12). */
export const colors = {
  primary: "#D32F2F",
  primaryDark: "#B71C1C",
  primarySoft: "#FDECEC",
  success: "#1F9D6B",
  successSoft: "#E6F6EF",
  warning: "#E08A00",
  warningSoft: "#FFF4DC",
  info: "#2563EB",
  infoSoft: "#E8F0FE",
  navy: "#0F1F3D",
  ink: "#1A2233",
  inkMuted: "#5B6475",
  line: "#E5E9F0",
  surface: "#F5F7FB",
  white: "#FFFFFF",
};

export const radius = { card: 14, btn: 12, pill: 999 };

export const shadow = {
  card: { shadowColor: "#101828", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  cta: { shadowColor: "#D32F2F", shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
};
