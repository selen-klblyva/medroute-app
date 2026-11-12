import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Screen from "@/components/Screen";
import { CANONICAL_LOCATION, QUICK_REQUEST } from "@/constants/canonical";
import { colors, radius, shadow } from "@/constants/theme";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

/** Home (docs/design/02 screen 1): big red "Təcili yardım çağır" → POST /incidents. */
export default function HomeScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const callAmbulance = async () => {
    setSending(true);
    setError(null);
    try {
      const inc = await apiFetch<{ id: number }>("/incidents", { method: "POST", body: JSON.stringify(QUICK_REQUEST) });
      router.push({ pathname: "/request/[id]", params: { id: String(inc.id) } });
    } catch (e) {
      setError(t("home.error", { msg: e instanceof Error ? e.message : String(e) }));
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen>
      <Image source={require("../assets/logo.png")} style={s.logo} resizeMode="contain" accessibilityLabel="MedRoute" />
      <View style={s.heading}>
        <Text style={s.title}>{t("home.title")}</Text>
        <Text style={s.subtitle}>{t("home.subtitle")}</Text>
      </View>

      <Pressable
        testID="call-ambulance"
        style={({ pressed }) => [s.cta, shadow.cta, (pressed || sending) && { backgroundColor: colors.primaryDark }]}
        onPress={callAmbulance}
        disabled={sending}
        accessibilityRole="button"
      >
        <Text style={s.ctaIcon}>🚑</Text>
        <Text style={s.ctaText}>{sending ? t("home.sending") : t("home.cta")}</Text>
        <Text style={s.ctaChevron}>›</Text>
      </Pressable>
      {error && <Text style={s.error}>{error}</Text>}

      <View style={s.locCard}>
        <Text style={s.pin}>📍</Text>
        <View style={{ flex: 1 }}>
          <Text style={s.locTitle}>{t("home.location")}</Text>
          <Text style={s.locAddr}>{CANONICAL_LOCATION.address}</Text>
        </View>
        <View style={s.check}><Text style={s.checkText}>✓</Text></View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  logo: { width: 170, height: 44, alignSelf: "center" },
  heading: { gap: 6 },
  title: { fontSize: 26, fontWeight: "800", color: colors.ink },
  subtitle: { fontSize: 15, color: colors.inkMuted },
  cta: { flexDirection: "row", alignItems: "center", backgroundColor: colors.primary, borderRadius: radius.btn, paddingVertical: 20, paddingHorizontal: 18, gap: 12 },
  ctaIcon: { fontSize: 24 },
  ctaText: { flex: 1, color: colors.white, fontWeight: "800", fontSize: 19 },
  ctaChevron: { color: colors.white, fontSize: 26, fontWeight: "300" },
  error: { color: colors.primary, fontSize: 13 },
  locCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, ...shadow.card },
  pin: { fontSize: 22 },
  locTitle: { fontWeight: "700", color: colors.ink, fontSize: 15 },
  locAddr: { color: colors.inkMuted, fontSize: 13, marginTop: 2 },
  check: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.success, alignItems: "center", justifyContent: "center" },
  checkText: { color: colors.white, fontWeight: "800", fontSize: 13 },
});
