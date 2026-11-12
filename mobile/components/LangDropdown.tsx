import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { colors, font, radius, shadow } from "@/constants/theme";
import { useI18n, type Lang } from "@/lib/i18n";

function Flag({ lang }: { lang: Lang }) {
  return (
    <Svg width={20} height={14} viewBox="0 0 20 14" style={{ borderRadius: 2 }}>
      {lang === "az" ? (
        <>
          <Rect width="20" height="4.67" fill="#00B5E2" />
          <Rect y="4.67" width="20" height="4.67" fill="#EF3340" />
          <Rect y="9.33" width="20" height="4.67" fill="#509E2F" />
          <Circle cx="9.4" cy="7" r="2" fill="#FFF" />
          <Circle cx="10" cy="7" r="1.6" fill="#EF3340" />
        </>
      ) : (
        <>
          <Rect width="20" height="14" fill="#012169" />
          <Path d="M0 0L20 14M20 0L0 14" stroke="#FFF" strokeWidth="2.8" />
          <Path d="M0 0L20 14M20 0L0 14" stroke="#C8102E" strokeWidth="1" />
          <Path d="M10 0V14M0 7H20" stroke="#FFF" strokeWidth="4" />
          <Path d="M10 0V14M0 7H20" stroke="#C8102E" strokeWidth="2.2" />
        </>
      )}
    </Svg>
  );
}

/** 02 top-right "Dil / Language" dropdown: globe, flags, check on the active language. */
export default function LangDropdown() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <View style={s.wrap}>
      <Pressable style={s.btn} onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityLabel={t("lang.title")} testID="lang-toggle" hitSlop={8}>
        <Ionicons name="globe-outline" size={16} color={colors.teal} />
        <Text style={s.btnText}>{lang.toUpperCase()}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={14} color={colors.ink700} />
      </Pressable>
      {open && (
        <View style={[s.menu, shadow.card]}>
          <Text style={s.menuTitle}>{t("lang.title")}</Text>
          {(["az", "en"] as Lang[]).map((l) => (
            <Pressable key={l} style={s.item} onPress={() => { setLang(l); setOpen(false); }} accessibilityRole="button" testID={`lang-${l}`}>
              <View style={{ width: 16 }}>{lang === l && <Ionicons name="checkmark" size={16} color={colors.success} />}</View>
              <Flag lang={l} />
              <Text style={s.itemText}>{t(l === "az" ? "lang.az" : "lang.en")}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: "relative", zIndex: 20 },
  btn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 30, borderRadius: radius.chip, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  btnText: { fontSize: 12, color: colors.ink700, ...font.sb },
  menu: { position: "absolute", top: 36, right: 0, width: 190, backgroundColor: colors.white, borderRadius: radius.panel, borderWidth: 1, borderColor: colors.line, paddingVertical: 6 },
  menuTitle: { fontSize: 12, color: colors.inkMuted, ...font.m, paddingHorizontal: 12, paddingVertical: 6 },
  item: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, minHeight: 40 },
  itemText: { fontSize: 14, color: colors.ink700, ...font.m },
});
