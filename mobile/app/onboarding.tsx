import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Image, StyleSheet, Switch, Text, View } from "react-native";
import RedButton from "@/components/RedButton";
import Screen from "@/components/Screen";
import { colors, font, radius, shadow } from "@/constants/theme";
import { apiFetch } from "@/lib/api";
import { useI18n, type TKey } from "@/lib/i18n";
import { markOnboarded } from "@/lib/session";

type ConsentType = "location" | "medical_profile" | "data_sharing";
type Consents = Record<ConsentType, boolean>;

const ITEMS: { type: ConsentType; title: TKey; body: TKey; icon: React.ReactNode }[] = [
  { type: "location", title: "onb.location", body: "onb.locationBody", icon: <Ionicons name="location" size={22} color={colors.primary} /> },
  { type: "medical_profile", title: "onb.medical", body: "onb.medicalBody", icon: <MaterialCommunityIcons name="heart-pulse" size={22} color={colors.primary} /> },
  { type: "data_sharing", title: "onb.sharing", body: "onb.sharingBody", icon: <Ionicons name="share-social-outline" size={22} color={colors.primary} /> },
];

/** Onboarding + consent (SPEC R8): three separate toggles, each stored via POST /consents. */
export default function Onboarding() {
  const { t } = useI18n();
  const router = useRouter();
  const [values, setValues] = useState<Consents>({ location: true, medical_profile: false, data_sharing: false });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Consents>("/consents").then((c) => {
      // Server state wins; location defaults on for a first run (needed to send an ambulance).
      if (c.location || c.medical_profile || c.data_sharing) setValues(c);
    }).catch(() => undefined);
  }, []);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      for (const it of ITEMS) {
        await apiFetch("/consents", { method: "POST", body: JSON.stringify({ type: it.type, granted: values[it.type] }) });
      }
      markOnboarded();
      router.replace("/home");
    } catch (e) {
      setError(t("onb.error", { msg: e instanceof Error ? e.message : String(e) }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen lang offline={!!error} onRetry={save}
      bottom={<RedButton label={saving ? t("onb.saving") : t("onb.continue")} busy={saving} onPress={save} testID="onb-continue" />}>
      <Image source={require("../assets/logo.png")} style={s.logo} resizeMode="contain" accessibilityLabel="MedRoute" />
      <Text style={s.title}>{t("onb.title")}</Text>
      <Text style={s.sub}>{t("onb.subtitle")}</Text>
      {ITEMS.map((it) => (
        <View key={it.type} style={[s.card, shadow.card]}>
          <View style={s.icon}>{it.icon}</View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.cardTitle}>{t(it.title)}</Text>
            <Text style={s.cardBody}>{t(it.body)}</Text>
          </View>
          <Switch
            testID={`consent-${it.type}`}
            value={values[it.type]}
            onValueChange={(v) => setValues((cur) => ({ ...cur, [it.type]: v }))}
            trackColor={{ true: colors.success, false: "#C9D2DC" }}
            thumbColor={colors.white}
            accessibilityLabel={t(it.title)}
          />
        </View>
      ))}
      <View style={s.note}>
        <Ionicons name="lock-closed-outline" size={18} color={colors.inkMuted} />
        <Text style={s.noteText}>{t("onb.note")}</Text>
      </View>
      {error && <Text style={s.error}>{error}</Text>}
    </Screen>
  );
}

const s = StyleSheet.create({
  logo: { width: 176, height: 36, alignSelf: "center", marginTop: 44, marginBottom: 6 },
  title: { fontSize: 26, color: colors.ink, ...font.b },
  sub: { fontSize: 15, lineHeight: 21, color: colors.ink700, ...font.r },
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line },
  icon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 16, color: colors.ink, ...font.sb },
  cardBody: { fontSize: 13, lineHeight: 18, color: colors.inkMuted, ...font.r },
  note: { flexDirection: "row", gap: 8, alignItems: "center", padding: 12, borderRadius: radius.panel, backgroundColor: colors.surface },
  noteText: { flex: 1, fontSize: 13, color: colors.inkMuted, ...font.r },
  error: { color: colors.primary, fontSize: 13, ...font.m },
});
