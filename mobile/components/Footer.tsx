import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";

/** Mandatory demo disclaimer (SPEC §1.1) — on every screen. */
export default function Footer() {
  const { t } = useI18n();
  return (
    <View style={s.wrap} testID="demo-footer">
      <Text style={s.badge}>DEMO</Text>
      <Text style={s.text}>{t("footer.disclaimer")}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.white },
  badge: { backgroundColor: colors.primary, color: colors.white, fontSize: 9, fontWeight: "800", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: "hidden" },
  text: { color: colors.inkMuted, fontSize: 11, flexShrink: 1, textAlign: "center" },
});
