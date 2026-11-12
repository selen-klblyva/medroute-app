import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import LangDropdown from "@/components/LangDropdown";
import Screen from "@/components/Screen";
import { colors, font, radius, shadow } from "@/constants/theme";
import { apiFetch } from "@/lib/api";
import { useI18n, type TKey } from "@/lib/i18n";

type Consents = Record<"location" | "medical_profile" | "data_sharing", boolean>;
const ITEMS: { type: keyof Consents; title: TKey }[] = [
  { type: "location", title: "onb.location" },
  { type: "medical_profile", title: "onb.medical" },
  { type: "data_sharing", title: "onb.sharing" },
];

/** Profil: language + consents (each toggle stored via POST /consents). */
export default function Profile() {
  const { t } = useI18n();
  const [c, setC] = useState<Consents | null>(null);
  const [offline, setOffline] = useState(false);
  const load = useCallback(() => {
    apiFetch<Consents>("/consents").then((v) => { setC(v); setOffline(false); }).catch(() => setOffline(true));
  }, []);
  useEffect(load, [load]);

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
        {ITEMS.map((it) => (
          <View key={it.type} style={s.row}>
            <Text style={s.label}>{t(it.title)}</Text>
            <Switch value={!!c?.[it.type]} disabled={!c} onValueChange={(v) => toggle(it.type, v)} testID={`profile-consent-${it.type}`}
              trackColor={{ true: colors.success, false: "#C9D2DC" }} thumbColor={colors.white} />
          </View>
        ))}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { padding: 16, gap: 8, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  h: { fontSize: 17, color: colors.ink, ...font.b },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 },
  label: { fontSize: 15, color: colors.ink, ...font.m },
});
