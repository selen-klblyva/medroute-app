import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import RedButton from "@/components/RedButton";
import Screen from "@/components/Screen";
import { CANONICAL_LOCATION } from "@/constants/canonical";
import { colors, font, radius, shadow } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";
import type { Incident } from "@/lib/incident";
import { usePolling } from "@/lib/usePolling";

const HERO = { w: 968, h: 236, cropX: 300, cropR: 60 }; // hero-skyline.png: towers + ambulance (ECG line cropped off)

/** Home (02 screen 1). */
export default function HomeScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const [forWhom, setForWhom] = useState<"self" | "other">("self");
  const [heroW, setHeroW] = useState(0);
  const { data: mine, offline, retry } = usePolling<Incident[]>("/incidents", 5000);
  const active = mine?.find((i) => !i.is_seeded && !["CLOSED", "CANCELLED", "HANDED_OVER"].includes(i.status));

  const scale = heroW / (HERO.w - HERO.cropX - HERO.cropR);
  return (
    <Screen tabs lang offline={offline} onRetry={retry} contentStyle={{ gap: 0 }}>
      <Image source={require("../../assets/logo.png")} style={s.logo} resizeMode="contain" accessibilityLabel="MedRoute" />
      <View style={s.hero} onLayout={(e) => setHeroW(e.nativeEvent.layout.width)}>
        {heroW > 0 && (
          <Image source={require("../../assets/hero-skyline.png")} accessibilityIgnoresInvertColors
            style={{ width: HERO.w * scale, height: HERO.h * scale, marginLeft: -HERO.cropX * scale }} />
        )}
      </View>

      <Text style={s.title}>{t("home.title")}</Text>
      <Text style={s.subtitle}>{t("home.subtitle")}</Text>

      <View style={s.choices}>
        {(["self", "other"] as const).map((k) => {
          const on = forWhom === k;
          return (
            <Pressable key={k} testID={`for-${k}`} onPress={() => setForWhom(k)} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[s.choice, shadow.card, on && s.choiceOn]}>
              <Ionicons name={k === "self" ? "person" : "people"} size={40} color={on ? colors.primary : "#8D9AAB"} />
              <Text style={[s.choiceText, on && { color: colors.primaryDark }]}>{t(k === "self" ? "home.self" : "home.other")}</Text>
            </Pressable>
          );
        })}
      </View>

      <RedButton
        testID="call-ambulance"
        label={t("home.cta")}
        onPress={() => router.push({ pathname: "/report", params: { for: forWhom } })}
        left={<MaterialCommunityIcons name="ambulance" size={34} color={colors.white} />}
        right={<Ionicons name="chevron-forward" size={22} color={colors.white} />}
        height={62}
        style={{ marginTop: 18 }}
      />

      {active && (
        <Pressable style={s.active} onPress={() => router.push({ pathname: "/request/[id]", params: { id: String(active.id) } })} testID="active-request">
          <MaterialCommunityIcons name="ambulance" size={20} color={colors.info} />
          <Text style={s.activeText}>{t("home.active", { code: active.code })}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.info} />
        </Pressable>
      )}

      <View style={[s.loc, shadow.card]}>
        <Ionicons name="location" size={28} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={s.locTitle}>{t("home.location")}</Text>
          <Text style={s.locAddr}>{CANONICAL_LOCATION.address}</Text>
        </View>
        <Ionicons name="checkmark-circle" size={26} color={colors.success} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  logo: { width: 190, height: 38, alignSelf: "center", marginTop: 10 },
  hero: { height: 146, marginHorizontal: -16, marginTop: 8, overflow: "hidden", justifyContent: "flex-end" },
  title: { fontSize: 29, lineHeight: 35, color: colors.ink, ...font.b, marginTop: 14, paddingRight: 30 },
  subtitle: { fontSize: 18, lineHeight: 24, color: colors.ink700, ...font.r, marginTop: 6, paddingRight: 100 },
  choices: { flexDirection: "row", gap: 12, marginTop: 20 },
  choice: { flex: 1, height: 124, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.line, alignItems: "center", justifyContent: "center", gap: 10 },
  choiceOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  choiceText: { fontSize: 17, color: colors.ink, ...font.sb },
  active: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, padding: 12, borderRadius: radius.panel, backgroundColor: colors.infoSoft },
  activeText: { flex: 1, color: colors.info, fontSize: 14, ...font.sb },
  loc: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 14, padding: 14, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  locTitle: { fontSize: 17, color: colors.ink, ...font.sb },
  locAddr: { fontSize: 15, lineHeight: 20, color: colors.ink700, ...font.r, marginTop: 3 },
});
