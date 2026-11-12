import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import LangDropdown from "@/components/LangDropdown";
import Screen from "@/components/Screen";
import { colors, font, radius, shadow } from "@/constants/theme";
import { apiFetch } from "@/lib/api";
import { useI18n, type TKey } from "@/lib/i18n";

type Consents = Record<"location" | "medical_profile" | "data_sharing", boolean>;
const ITEMS: { type: keyof Consents; title: TKey; body: TKey }[] = [
  { type: "location", title: "onb.location", body: "onb.locationBody" },
  { type: "medical_profile", title: "onb.medical", body: "onb.medicalBody" },
  { type: "data_sharing", title: "onb.sharing", body: "onb.sharingBody" },
];
const LINKS: { href: Href; icon: keyof typeof Ionicons.glyphMap; title: TKey; sub: TKey; testID: string }[] = [
  { href: "/access-log", icon: "document-text-outline", title: "profile.accessLog", sub: "profile.accessLogSub", testID: "profile-access-log" },
  { href: "/medical-profile", icon: "medkit-outline", title: "profile.medical", sub: "profile.medicalSub", testID: "profile-medical" },
];

/** Profil: language, consents (each toggle stored via POST /consents), privacy links. */
export default function Profile() {
  const { t } = useI18n();
  const router = useRouter();
  const [c, setC] = useState<Consents | null>(null);
  const [offline, setOffline] = useState(false);
  const load = useCallback(() => {
    apiFetch<Consents>("/consents").then((v) => { setC(v); setOffline(false); }).catch(() => setOffline(true));
  }, []);
  useFocusEffect(load);

  const toggle = async (type: keyof Consents, granted: boolean) => {
    setC((cur) => (cur ? { ...cur, [type]: granted } : cur));
    try {
      setC(await apiFetch<Consents>("/consents", { method: "POST", body: JSON.stringify({ type, granted }) }));
    } catch {
      setOffline(true);
      load();
    }
  };

  return (
    <Screen tabs title={t("profile.header")} offline={offline} onRetry={load}>
      <View style={[s.card, shadow.card, { zIndex: 5 }]}>
        <Text style={s.h}>{t("profile.language")}</Text>
        <View style={s.row}>
          <Text style={s.label}>{t("lang.title")}</Text>
          <LangDropdown />
        </View>
      </View>
      <View style={[s.card, shadow.card]}>
        <Text style={s.h}>{t("profile.consents")}</Text>
        {ITEMS.map((it, i) => (
          <View key={it.type} style={[s.row, i > 0 && s.sep]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={s.label}>{t(it.title)}</Text>
              <Text style={s.sub}>{t(it.body)}</Text>
            </View>
            <Switch value={!!c?.[it.type]} disabled={!c} onValueChange={(v) => toggle(it.type, v)} testID={`profile-consent-${it.type}`}
              trackColor={{ true: colors.success, false: "#C9D2DC" }} thumbColor={colors.white} />
          </View>
        ))}
        <View style={s.note}>
          <Ionicons name="information-circle-outline" size={18} color={colors.inkMuted} />
          <Text style={s.noteText}>{t("profile.consentNote")}</Text>
        </View>
      </View>
      <View style={[s.card, shadow.card]}>
        <Text style={s.h}>{t("profile.privacy")}</Text>
        {LINKS.map((l, i) => (
          <Pressable key={l.testID} onPress={() => router.push(l.href)} style={[s.row, i > 0 && s.sep]} accessibilityRole="button" testID={l.testID}>
            <View style={s.icon}><Ionicons name={l.icon} size={22} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>{t(l.title)}</Text>
              <Text style={s.sub}>{t(l.sub)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.ink} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { padding: 16, gap: 8, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  h: { fontSize: 17, color: colors.ink, ...font.b },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 6 },
  sep: { borderTopWidth: 1, borderTopColor: colors.divider },
  label: { fontSize: 15, color: colors.ink, ...font.sb },
  sub: { fontSize: 12, lineHeight: 16, color: colors.inkMuted, ...font.r, marginTop: 2 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  note: { flexDirection: "row", gap: 8, padding: 10, borderRadius: radius.panel, backgroundColor: colors.surface, alignItems: "flex-start" },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.ink700, ...font.r },
});
