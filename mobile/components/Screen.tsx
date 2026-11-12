import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "@/constants/theme";
import { useI18n, type Lang } from "@/lib/i18n";
import Footer from "./Footer";

/** Common screen frame: language switch, scroll content, "103 ilə zəng et" and the demo footer. */
export default function Screen({ children, show103 = true }: { children: React.ReactNode; show103?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
      <View style={s.topBar}>
        <View style={s.langSwitch}>
          {(["az", "en"] as Lang[]).map((l) => (
            <Pressable key={l} onPress={() => setLang(l)} style={[s.langBtn, lang === l && s.langBtnOn]} accessibilityRole="button">
              <Text style={[s.langText, lang === l && s.langTextOn]}>{t(l === "az" ? "lang.az" : "lang.en")}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <ScrollView contentContainerStyle={s.content}>{children}</ScrollView>
      {show103 && (
        <Pressable style={s.call} onPress={() => Linking.openURL("tel:103")} accessibilityRole="button">
          <Text style={s.callText}>📞 {t("call103")}</Text>
        </Pressable>
      )}
      <Footer />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white },
  topBar: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 16, paddingTop: 6 },
  langSwitch: { flexDirection: "row", borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, padding: 2 },
  langBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  langBtnOn: { backgroundColor: colors.primary },
  langText: { fontSize: 12, fontWeight: "700", color: colors.inkMuted },
  langTextOn: { color: colors.white },
  content: { padding: 20, gap: 16 },
  call: { marginHorizontal: 20, marginBottom: 8, paddingVertical: 12, borderRadius: radius.btn, borderWidth: 1.5, borderColor: colors.success, alignItems: "center", backgroundColor: colors.successSoft },
  callText: { color: colors.success, fontWeight: "700", fontSize: 15 },
});
