import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import RedButton from "@/components/RedButton";
import Screen from "@/components/Screen";
import { colors, font, radius, shadow } from "@/constants/theme";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Profile = { blood_type: string | null; allergies: string | null; chronic_conditions: string | null; emergency_contact: string | null };
type Resp = { profile: Profile | null; consent: boolean };
const BLOOD = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
const EMPTY: Profile = { blood_type: null, allergies: null, chronic_conditions: null, emergency_contact: null };

/** Optional (SPEC §9) citizen medical profile; visibility gated by the medical_profile consent (R8). */
export default function MedicalProfile() {
  const { t } = useI18n();
  const [p, setP] = useState<Profile>(EMPTY);
  const [consent, setConsent] = useState<boolean | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | string>("idle");
  const [offline, setOffline] = useState(false);

  const load = useCallback(() => {
    apiFetch<Resp>("/medical-profile").then((r) => {
      setP(r.profile ?? EMPTY);
      setConsent(r.consent);
      setOffline(false);
    }).catch(() => setOffline(true));
  }, []);
  useEffect(load, [load]);

  const save = async () => {
    setState("saving");
    try {
      const clean = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === "string" && !v.trim() ? null : v]));
      const r = await apiFetch<Resp>("/medical-profile", { method: "PUT", body: JSON.stringify(clean) });
      setP(r.profile ?? EMPTY);
      setState("saved");
    } catch (e) {
      setState(t("mp.error", { msg: (e as Error).message }));
    }
  };
  const field = (key: Exclude<keyof Profile, "blood_type">, label: string) => (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput value={p[key] ?? ""} onChangeText={(v) => { setP({ ...p, [key]: v }); setState("idle"); }}
        style={s.input} placeholderTextColor={colors.ink400} testID={`mp-${key}`} />
    </View>
  );

  return (
    <Screen title={t("mp.header")} offline={offline} onRetry={load}
      bottom={<RedButton label={state === "saving" ? t("mp.saving") : t("mp.save")} onPress={save} busy={state === "saving"} testID="mp-save" />}>
      {consent !== null && (
        <View style={[s.note, { backgroundColor: consent ? colors.successSoft : colors.warningSoft }]} testID="mp-consent">
          <Ionicons name={consent ? "shield-checkmark" : "eye-off-outline"} size={20} color={consent ? colors.success : colors.warning} />
          <Text style={s.noteText}>{t(consent ? "mp.consentOn" : "mp.consentOff")}</Text>
        </View>
      )}
      <View style={[s.card, shadow.card]}>
        <Text style={s.label}>{t("mp.blood")}</Text>
        <View style={s.blood}>
          {BLOOD.map((b) => {
            const on = p.blood_type === b;
            return (
              <Pressable key={b} onPress={() => { setP({ ...p, blood_type: on ? null : b }); setState("idle"); }}
                style={[s.bt, on && s.btOn]} accessibilityRole="radio" accessibilityState={{ selected: on }} testID={`mp-blood-${b}`}>
                <Text style={[s.btText, on && { color: colors.primary }]}>{b}</Text>
              </Pressable>
            );
          })}
        </View>
        {field("allergies", t("mp.allergies"))}
        {field("chronic_conditions", t("mp.chronic"))}
        {field("emergency_contact", t("mp.contact"))}
      </View>
      {state === "saved" && <Text style={[s.status, { color: colors.success }]} testID="mp-saved">✓ {t("mp.saved")}</Text>}
      {state !== "idle" && state !== "saving" && state !== "saved" && <Text style={[s.status, { color: colors.primary }]}>{state}</Text>}
    </Screen>
  );
}

const s = StyleSheet.create({
  note: { flexDirection: "row", gap: 10, padding: 12, borderRadius: radius.panel, alignItems: "center" },
  noteText: { flex: 1, fontSize: 14, color: colors.ink700, ...font.m },
  card: { padding: 16, gap: 14, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 14, color: colors.ink, ...font.sb },
  input: { height: 48, borderRadius: radius.panel, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 12, fontSize: 15, color: colors.ink, ...font.r },
  blood: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: -6 },
  bt: { width: 64, height: 40, borderRadius: radius.chip, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  btOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary, borderWidth: 1.5 },
  btText: { fontSize: 15, color: colors.ink, ...font.sb },
  status: { textAlign: "center", fontSize: 14, ...font.sb },
});
