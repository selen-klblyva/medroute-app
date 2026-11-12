import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, font, radius } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";
import Footer, { call103 } from "./Footer";
import LangDropdown from "./LangDropdown";

type Props = {
  children: React.ReactNode;
  /** Nav bar title (02: back chevron + centred title). */
  title?: string;
  onBack?: () => void;
  /** Show the "Dil / Language" dropdown top right. */
  lang?: boolean;
  /** Inside the tab navigator: the tab bar owns the bottom safe area. */
  tabs?: boolean;
  /** Fixed action area above the 103 strip (e.g. "Davam et"). */
  bottom?: React.ReactNode;
  offline?: boolean;
  onRetry?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
};

/** Common frame: nav bar, network banner, scroll content, fixed action, 103 strip + demo footer. */
export default function Screen({ children, title, onBack, lang, tabs, bottom, offline, onRetry, contentStyle }: Props) {
  const router = useRouter();
  const { t } = useI18n();
  const back = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/home")));
  return (
    <SafeAreaView style={s.safe} edges={tabs ? ["top"] : ["top", "bottom"]}>
      {title ? (
        <View style={s.nav}>
          <Pressable onPress={back} style={s.navBtn} accessibilityRole="button" accessibilityLabel={t("back")} hitSlop={10} testID="nav-back">
            <Ionicons name="chevron-back" size={26} color={colors.ink} />
          </Pressable>
          <Text style={s.navTitle} numberOfLines={1}>{title}</Text>
          <View style={[s.navBtn, { alignItems: "flex-end" }]}>{lang && <LangDropdown />}</View>
        </View>
      ) : lang ? (
        <View style={s.langRow}><LangDropdown /></View>
      ) : null}

      {offline && (
        <View style={s.banner} testID="network-banner" accessibilityRole="alert">
          <Ionicons name="cloud-offline-outline" size={18} color={colors.redOnTint} />
          <Text style={s.bannerText}>{t("net.error")}</Text>
          {onRetry && (
            <Pressable onPress={onRetry} style={s.bannerBtn} accessibilityRole="button" testID="network-retry">
              <Text style={s.bannerBtnText}>{t("net.retry")}</Text>
            </Pressable>
          )}
          <Pressable onPress={call103} style={[s.bannerBtn, { backgroundColor: colors.primary }]} accessibilityRole="button">
            <Text style={[s.bannerBtnText, { color: colors.white }]}>103</Text>
          </Pressable>
        </View>
      )}

      <ScrollView style={{ zIndex: 0 }} contentContainerStyle={[s.content, contentStyle]} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {bottom && <View style={s.bottom}>{bottom}</View>}
      <Footer />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  nav: { flexDirection: "row", alignItems: "center", height: 52, paddingHorizontal: 12, zIndex: 10 },
  navBtn: { width: 64, justifyContent: "center" },
  navTitle: { flex: 1, textAlign: "center", fontSize: 18, color: colors.ink, ...font.sb },
  langRow: { position: "absolute", top: 8, right: 14, zIndex: 10 },
  banner: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 16, marginBottom: 6, padding: 10, borderRadius: radius.panel, backgroundColor: colors.redTint100, borderWidth: 1, borderColor: colors.redTint200 },
  bannerText: { flex: 1, fontSize: 13, color: colors.redOnTint, ...font.m },
  bannerBtn: { paddingHorizontal: 10, height: 32, borderRadius: radius.chip, backgroundColor: colors.white, justifyContent: "center" },
  bannerBtnText: { fontSize: 13, color: colors.redOnTint, ...font.sb },
  content: { paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
  bottom: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
});
