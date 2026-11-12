import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import RedButton from "@/components/RedButton";
import Screen from "@/components/Screen";
import {
  ADDRESS_FIELDS, CANONICAL_LOCATION, PROBLEMS, RED_FLAG_NOT_BREATHING, RED_FLAG_NOT_CONSCIOUS, previewPriority,
} from "@/constants/canonical";
import { colors, font, radius, shadow } from "@/constants/theme";
import { ApiError, apiFetch } from "@/lib/api";
import { useI18n, type TKey } from "@/lib/i18n";

type Answer = boolean | null;
type AddrKey = (typeof ADDRESS_FIELDS)[number] | "orientir";

/** Report flow (02 screen 2): Məlumatlar → Lokasiya → Təsdiq. */
export default function ReportScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ for?: string }>();
  const forWhom = params.for === "other" ? "other" : "self";
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [conscious, setConscious] = useState<Answer>(null);
  const [breathing, setBreathing] = useState<Answer>(null);
  const [address, setAddress] = useState(CANONICAL_LOCATION.address);
  const [details, setDetails] = useState<Record<AddrKey, string>>({ bina: "", "giriş": "", "mərtəbə": "", "mənzil": "", domofon: "", orientir: "" });
  const [hint, setHint] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [netErr, setNetErr] = useState(false);

  const problems = PROBLEMS.filter((p) => picked.includes(p.key));
  const flags = [
    ...problems.filter((p) => p.redFlag).map((p) => p.symptom),
    ...(conscious === false ? [RED_FLAG_NOT_CONSCIOUS] : []),
    ...(breathing === false ? [RED_FLAG_NOT_BREATHING] : []),
  ];
  const priority = previewPriority(flags);

  const next = () => {
    if (step === 0 && !picked.length) return setHint(t("report.pickProblem"));
    if (step === 1 && address.trim().length < 3) return setHint(t("report.address"));
    setHint(null);
    setStep((s) => s + 1);
  };

  const submit = async () => {
    setSending(true);
    setError(null);
    setNetErr(false);
    const address_details = Object.fromEntries(Object.entries(details).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]));
    const body = {
      symptoms: [...problems.map((p) => p.symptom), ...(note.trim() ? [note.trim().slice(0, 100)] : [])],
      red_flags: flags,
      address: address.trim(),
      address_details,
      lat: CANONICAL_LOCATION.lat,
      lng: CANONICAL_LOCATION.lng,
    };
    try {
      const inc = await apiFetch<{ id: number }>("/incidents", { method: "POST", body: JSON.stringify(body) });
      router.replace({ pathname: "/request/[id]", params: { id: String(inc.id) } });
    } catch (e) {
      setError(t("report.error", { msg: e instanceof Error ? e.message : String(e) }));
      setNetErr(!(e instanceof ApiError)); // HTTP errors are shown inline; network failures get the banner
      setSending(false);
    }
  };

  const back = () => (step > 0 ? setStep(step - 1) : router.back());
  const bottom = step < 2
    ? <RedButton label={t("report.next")} onPress={next} testID="report-next" />
    : <RedButton label={sending ? t("report.sending") : t("report.submit")} busy={sending} onPress={submit} testID="report-submit" />;

  return (
    <Screen title={t("report.header")} onBack={back} bottom={bottom} offline={netErr} onRetry={submit}>
      <Stepper step={step} />

      {step === 0 && (
        <>
          <Text style={s.h}>{t("report.problem")}</Text>
          {PROBLEMS.map((p) => {
            const on = picked.includes(p.key);
            const Icon = p.lib === "ion" ? Ionicons : MaterialCommunityIcons;
            return (
              <Pressable key={p.key} testID={`problem-${p.key}`} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                onPress={() => { setHint(null); setPicked((cur) => (on ? cur.filter((k) => k !== p.key) : [...cur, p.key])); }}
                style={[s.row, shadow.card, on && s.rowOn]}>
                <Icon name={p.icon as never} size={26} color={colors.primary} />
                <Text style={s.rowText}>{t(p.label as TKey)}</Text>
                {on ? <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
                  : <Ionicons name="chevron-forward" size={22} color={colors.ink} />}
              </Pressable>
            );
          })}

          <Text style={[s.h, { marginTop: 8 }]}>{t("report.extra")} <Text style={s.optional}>{t("report.optional")}</Text></Text>
          <TextInput value={note} onChangeText={setNote} placeholder={t("report.placeholder")} placeholderTextColor={colors.ink400}
            multiline maxLength={100} style={s.textarea} testID="report-note" />

          <Text style={[s.h, { marginTop: 8 }]}>{t("report.redflags")}</Text>
          <YesNo label={t("report.conscious")} value={conscious} onChange={setConscious} id="conscious" />
          <YesNo label={t("report.breathing")} value={breathing} onChange={setBreathing} id="breathing" />
          {priority === "CRITICAL" && (
            <View style={s.alert} testID="critical-alert">
              <Ionicons name="warning" size={20} color={colors.redOnTint} />
              <Text style={s.alertText}>{t("report.critical")}</Text>
            </View>
          )}
        </>
      )}

      {step === 1 && (
        <>
          <View style={[s.loc, shadow.card]}>
            <Ionicons name="location" size={26} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={s.label}>{t("home.location")}</Text>
              <TextInput value={address} onChangeText={setAddress} placeholder={t("report.addressPh")} style={s.addrInput} multiline testID="report-address" />
            </View>
            <Ionicons name="checkmark-circle" size={24} color={colors.success} />
          </View>
          <Text style={s.h}>{t("report.details")}</Text>
          <View style={s.grid}>
            {ADDRESS_FIELDS.map((k) => (
              <View key={k} style={s.cell}>
                <Text style={s.label}>{t(`addr.${k}` as TKey)}</Text>
                <TextInput value={details[k]} onChangeText={(v) => setDetails((d) => ({ ...d, [k]: v }))} style={s.input} maxLength={50} testID={`addr-${k}`} />
              </View>
            ))}
          </View>
          <Text style={s.label}>{t("addr.orientir")}</Text>
          <TextInput value={details.orientir} onChangeText={(v) => setDetails((d) => ({ ...d, orientir: v }))} placeholder={t("report.orientirPh")}
            placeholderTextColor={colors.ink400} style={s.input} maxLength={200} testID="addr-orientir" />
        </>
      )}

      {step === 2 && (
        <View style={[s.card, shadow.card]}>
          <Text style={s.cardTitle}>{t("report.summary")}</Text>
          <Line label={t("report.for")} value={t(forWhom === "self" ? "home.self" : "home.other")} />
          <Line label={t("report.symptoms")} value={[...problems.map((p) => t(p.label as TKey)), ...(note.trim() ? [note.trim()] : [])].join(", ")} />
          <Line label={t("report.answers")} value={`${t("report.conscious")} ${ans(t, conscious)} · ${t("report.breathing")} ${ans(t, breathing)}`} />
          <Line label={t("report.address")} value={address} />
          {Object.entries(details).some(([, v]) => v.trim()) && (
            <Line label={t("report.details")} value={Object.entries(details).filter(([, v]) => v.trim()).map(([k, v]) => `${t(`addr.${k}` as TKey)}: ${v.trim()}`).join(" · ")} />
          )}
          <View style={s.line}>
            <Text style={s.label}>{t("report.priority")}</Text>
            <View style={[s.pill, priority === "MEDIUM" && { backgroundColor: colors.warningSoft }]} testID="priority-pill">
              <Text style={[s.pillText, priority === "MEDIUM" && { color: colors.warning }]}>{t(`prio.${priority}` as TKey)}</Text>
            </View>
          </View>
        </View>
      )}

      {hint && <Text style={s.error}>{hint}</Text>}
      {error && <Text style={s.error} testID="report-error">{error}</Text>}
    </Screen>
  );
}

const ans = (t: (k: TKey) => string, v: Answer) => (v === null ? "—" : t(v ? "yes" : "no"));

function Stepper({ step }: { step: number }) {
  const { t } = useI18n();
  const labels: TKey[] = ["report.step1", "report.step2", "report.step3"];
  return (
    <View style={s.stepper} testID="stepper">
      <View style={s.stepLine}>
        {[0, 1].map((i) => <View key={i} style={[s.connector, { backgroundColor: step > i ? colors.primary : "#C9D6E4" }]} />)}
      </View>
      {labels.map((l, i) => {
        const on = i <= step;
        return (
          <View key={l} style={s.stepItem}>
            <View style={[s.stepDot, on ? s.stepDotOn : null]}>
              {i < step ? <Ionicons name="checkmark" size={16} color={colors.white} /> : <Text style={[s.stepNum, on && { color: colors.white }]}>{i + 1}</Text>}
            </View>
            <Text style={[s.stepLabel, on && { color: colors.primary }]}>{t(l)}</Text>
          </View>
        );
      })}
    </View>
  );
}

function YesNo({ label, value, onChange, id }: { label: string; value: Answer; onChange: (v: boolean) => void; id: string }) {
  const { t } = useI18n();
  return (
    <View style={[s.yn, shadow.card]}>
      <Text style={s.rowText}>{label}</Text>
      {[true, false].map((v) => {
        const on = value === v;
        const bad = !v; // "Xeyr" raises priority
        return (
          <Pressable key={String(v)} testID={`${id}-${v ? "yes" : "no"}`} onPress={() => onChange(v)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={[s.ynBtn, on && { backgroundColor: bad ? colors.primary : colors.success, borderColor: bad ? colors.primary : colors.success }]}>
            <Text style={[s.ynText, on && { color: colors.white }]}>{t(v ? "yes" : "no")}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.line}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.value}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  stepper: { flexDirection: "row", justifyContent: "space-between", marginTop: 2, marginBottom: 6, paddingHorizontal: 10 },
  stepLine: { position: "absolute", left: 50, right: 50, top: 17, flexDirection: "row", gap: 40 },
  connector: { flex: 1, height: 2, borderRadius: 1 },
  stepItem: { alignItems: "center", gap: 6, width: 80 },
  stepDot: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#DCE5EF", alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.white },
  stepDotOn: { backgroundColor: colors.primary, borderColor: colors.primarySoft },
  stepNum: { fontSize: 15, color: colors.ink700, ...font.sb },
  stepLabel: { fontSize: 13, color: colors.ink700, ...font.m },
  h: { fontSize: 18, color: colors.ink, ...font.b },
  optional: { fontSize: 14, color: colors.ink700, ...font.r },
  row: { flexDirection: "row", alignItems: "center", gap: 16, minHeight: 60, paddingHorizontal: 16, borderRadius: radius.panel, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.white },
  rowOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  rowText: { flex: 1, fontSize: 17, color: colors.ink, ...font.m },
  textarea: { minHeight: 112, padding: 14, borderRadius: radius.panel, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, fontSize: 15, color: colors.ink, textAlignVertical: "top", ...font.r },
  yn: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 58, paddingHorizontal: 16, borderRadius: radius.panel, backgroundColor: colors.white },
  ynBtn: { minWidth: 64, height: 40, borderRadius: radius.chip, borderWidth: 1.5, borderColor: colors.line, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  ynText: { fontSize: 15, color: colors.ink700, ...font.sb },
  alert: { flexDirection: "row", gap: 8, alignItems: "center", padding: 12, borderRadius: radius.panel, backgroundColor: colors.redTint200 },
  alertText: { flex: 1, fontSize: 14, color: colors.redOnTint, ...font.sb },
  loc: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  addrInput: { fontSize: 15, color: colors.ink, ...font.sb, padding: 0, marginTop: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cell: { width: "48.5%", gap: 4 },
  label: { fontSize: 13, color: colors.inkMuted, ...font.m },
  input: { height: 48, paddingHorizontal: 12, borderRadius: radius.panel, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, fontSize: 15, color: colors.ink, ...font.r },
  card: { padding: 16, gap: 12, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  cardTitle: { fontSize: 17, color: colors.ink, ...font.b },
  line: { gap: 3 },
  value: { fontSize: 15, color: colors.ink, ...font.sb },
  pill: { alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.redTint200 },
  pillText: { fontSize: 13, color: colors.redOnTint, ...font.sb },
  error: { color: colors.primary, fontSize: 13, ...font.m },
});
