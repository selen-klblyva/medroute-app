import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { FIRST_AID_TIPS } from "@/constants/firstAid";
import { colors, font, radius, shadow } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";

const ICON = { people: "account-group-outline", door: "door-open", eye: "eye-outline" } as const;

/** "Gözləyərkən nə etməli": 3 generic tips from constants/firstAid.ts, marked "ümumi məlumat". */
export default function FirstAidCard() {
  const { t, lang } = useI18n();
  return (
    <View style={[s.card, shadow.card]} testID="first-aid">
      <View style={s.head}>
        <Text style={s.title}>{t("aid.title")}</Text>
        <View style={s.tag}><Text style={s.tagText}>{t("aid.general")}</Text></View>
      </View>
      {FIRST_AID_TIPS.map((tip, i) => (
        <View key={i} style={s.row}>
          <View style={s.icon}><MaterialCommunityIcons name={ICON[tip.icon]} size={20} color={colors.teal} /></View>
          <Text style={s.text}>{tip[lang]}</Text>
        </View>
      ))}
      <View style={s.foot}>
        <Ionicons name="information-circle-outline" size={16} color={colors.inkMuted} />
        <Text style={s.footText}>{t("aid.disclaimer")}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { padding: 16, gap: 12, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { flex: 1, fontSize: 17, color: colors.ink, ...font.b },
  tag: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.infoSoft },
  tagText: { fontSize: 12, color: colors.info, ...font.sb },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.successSoft, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink700, ...font.r },
  foot: { flexDirection: "row", gap: 6, alignItems: "center", paddingTop: 4, borderTopWidth: 1, borderTopColor: colors.divider },
  footText: { flex: 1, fontSize: 12, color: colors.inkMuted, ...font.r, paddingTop: 6 },
});
