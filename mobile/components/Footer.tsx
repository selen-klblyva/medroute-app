import { Ionicons } from "@expo/vector-icons";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, font, radius } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";

export const call103 = () => Linking.openURL("tel:103");

/**
 * Always-visible bottom strip (SPEC §1.1, §8.3): "Bu tətbiq 103-ü əvəz etmir." +
 * red "103 ilə zəng et" (tel:103) + the mandatory demo disclaimer.
 */
export default function Footer() {
  const { t } = useI18n();
  return (
    <View style={s.wrap}>
      <View style={s.row}>
        <Ionicons name="information-circle-outline" size={15} color={colors.inkMuted} />
        <Text style={s.note} testID="not-replace-103">{t("notReplace103")}</Text>
        <Pressable style={({ pressed }) => [s.call, pressed && { backgroundColor: colors.primaryDark }]} onPress={call103} accessibilityRole="button" accessibilityLabel={t("call103")} testID="call-103" hitSlop={6}>
          <Ionicons name="call" size={15} color={colors.white} />
          <Text style={s.callText}>{t("call103")}</Text>
        </Pressable>
      </View>
      <Text style={s.disclaimer} testID="demo-footer">{t("footer.disclaimer")}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.divider, paddingHorizontal: 14, paddingTop: 7, paddingBottom: 5, gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 5 },
  note: { flex: 1, fontSize: 12, color: colors.ink700, ...font.m },
  call: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 14, height: 36 },
  callText: { color: colors.white, fontSize: 14, ...font.sb },
  disclaimer: { fontSize: 11, color: colors.inkMuted, textAlign: "center", ...font.r },
});
