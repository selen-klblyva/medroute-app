import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Image, Pressable, Share, StyleSheet, Text, View } from "react-native";
import Screen from "@/components/Screen";
import { PROBLEMS } from "@/constants/canonical";
import { colors, font, radius, shadow } from "@/constants/theme";
import { useI18n, type TKey } from "@/lib/i18n";
import { chosen, dec, hhmm, legMinutes, longDate, type Incident } from "@/lib/incident";
import { usePolling } from "@/lib/usePolling";

const DONE = ["ARRIVED", "HANDED_OVER", "CLOSED"];
/** Timeline rows: status changes (CLOSED is administrative) + the crew's vitals record. */
const SHOWN = (e: Incident["timeline"][number]) =>
  (e.type === "STATUS_CHANGE" && e.status !== "CLOSED") || e.type === "VITALS_RECORDED";

/**
 * History detail. The timeline comes from ONE incident's incident_events: seeded incidents carry
 * fixed canonical times, live ones real timestamps, so the two are never mixed (SPEC §11).
 */
export default function HistoryDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tx, ts } = useI18n();
  const [fallback, setFallback] = useState<string | null>(null);
  const { data: inc, offline, retry } = usePolling<Incident>(id ? `/incidents/${id}?profile=false` : null, 10000);
  const months = t("months").split(",");

  if (!inc) {
    return <Screen title={t("hist.detail")} offline={offline} onRetry={retry}><ActivityIndicator color={colors.primary} /></Screen>;
  }

  const sym = (x: string) => {
    const p = PROBLEMS.find((q) => q.symptom === x);
    return p ? t(p.label as TKey) : x.charAt(0).toUpperCase() + x.slice(1);
  };
  const events = inc.timeline.filter(SHOWN).filter((e, i, arr) =>
    e.type !== "STATUS_CHANGE" || i === 0 || arr[i - 1].type !== "STATUS_CHANGE" || e.status !== arr[i - 1].status);
  const evLabel = (e: (typeof events)[number]) => {
    const base = tx("ev", e.type === "VITALS_RECORDED" ? "VITALS_RECORDED" : e.status);
    return e.status === "DISPATCHED" && e.type === "STATUS_CHANGE" && inc.ambulance ? `${base} (${inc.ambulance.code})` : base;
  };
  const vit = inc.vitals?.[inc.vitals.length - 1];
  const rawAssessment = vit?.assessment || inc.preliminary_assessment?.assessment || null;
  const assessment = rawAssessment ? ts(rawAssessment) : null;
  const hd = (inc.dispatch_decisions ?? []).filter((d) => d.kind === "HOSPITAL").pop();
  // Freshness lines ("Məlumat təzədir/köhnədir …") are live-ops detail, not a reason for the citizen.
  const reasons = (hd?.override_reason ? [hd.override_reason]
    : (chosen(inc, "HOSPITAL")?.reasons ?? []).filter((r) => !r.startsWith("Məlumat ")).slice(0, 3)).map(ts);
  const response = legMinutes(inc, "CREATED", "ON_SCENE");
  const transport = legMinutes(inc, "TRANSPORTING", "ARRIVED");
  const k = inc.status === "CANCELLED" ? "cancelled" : DONE.includes(inc.status) ? "done" : "active";
  const pill = k === "done" ? { bg: colors.greenPillBg, fg: colors.greenPillFg, key: "pill.done" }
    : k === "cancelled" ? { bg: colors.redTint200, fg: colors.redOnTint, key: "pill.cancelled" }
    : { bg: colors.infoSoft, fg: colors.info, key: "pill.active" };
  const min = (n: number | null) => (n == null ? "—" : t("unit.min", { n }));

  const chips: { label: string; value: string; tone?: "red" | "amber" }[] = vit ? [
    { label: "AT", value: `${vit.bp_sys ?? "—"}/${vit.bp_dia ?? "—"} mmHg`, tone: (vit.bp_sys ?? 0) >= 140 ? "red" : undefined },
    { label: t("vit.pulse"), value: `${vit.pulse ?? "—"}/${t("vit.perMin")}`, tone: (vit.pulse ?? 0) > 100 ? "red" : undefined },
    { label: "SpO₂", value: `${vit.spo2 ?? "—"}%`, tone: vit.spo2 != null && vit.spo2 < 95 ? "amber" : undefined },
    { label: "T°", value: vit.temp == null ? "—" : `${dec(vit.temp)}°C` },
  ] : [];

  const summary = [
    `MedRoute — ${t("hd.shareTitle")}`,
    `${inc.code} · ${longDate(inc.created_at, months)} · ${t(pill.key as TKey)}`,
    `${t("hd.symptoms")}: ${inc.symptoms.map(sym).join(", ")}`,
    inc.ambulance ? `${t("hd.ambulance")}: ${inc.ambulance.code} (${inc.ambulance.type})` : null,
    inc.hospital ? `${t("hd.hospital")}: ${inc.hospital.name}${inc.hospital.is_demo ? " (DEMO)" : ""}` : null,
    `${t("hd.response")}: ${min(response)} · ${t("hd.transport")}: ${min(transport)}`,
    ...events.map((e) => `${hhmm(e.timestamp)}  ${evLabel(e)}`),
    t("footer.disclaimer"),
  ].filter(Boolean).join("\n");
  const share = async () => {
    try {
      await Share.share({ title: t("hd.shareTitle"), message: summary });
      setFallback(null);
    } catch {
      setFallback(summary); // e.g. web without navigator.share
    }
  };

  return (
    <Screen title={t("hist.detail")} offline={offline} onRetry={retry}>
      {/* Header: code, date, status, ambulance, symptoms */}
      <View style={[s.card, shadow.card, { gap: 12 }]}>
        <View style={s.top}>
          <View style={s.ambIcon}><MaterialCommunityIcons name="ambulance" size={26} color={colors.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.code} testID="detail-code">{inc.code}</Text>
            <Text style={s.date}>{longDate(inc.created_at, months, " • ")}</Text>
          </View>
          <View style={[s.pill, { backgroundColor: pill.bg }]}><Text style={[s.pillText, { color: pill.fg }]}>{t(pill.key as TKey)}</Text></View>
        </View>
        <View style={s.divider} />
        <Row icon={<MaterialCommunityIcons name="ambulance" size={20} color={colors.primary} />} label={t("hd.ambulance")}
          value={inc.ambulance ? `${inc.ambulance.code} · ${inc.ambulance.type}` : "—"} testID="detail-ambulance" />
        <Row icon={<MaterialCommunityIcons name="heart-pulse" size={20} color={colors.success} />} label={t("hd.symptoms")}
          value={inc.symptoms.map(sym).join(", ")} />
        {inc.cancelled_reason && <Row icon={<Ionicons name="close-circle" size={20} color={colors.primary} />} label={t("hd.reasonCancel")} value={inc.cancelled_reason} />}
      </View>

      {/* Timeline from incident_events */}
      <View style={[s.card, shadow.card]}>
        <View style={s.hRow}>
          <Text style={s.h}>{t("hd.timeline")}</Text>
          <Text style={s.source} testID="timeline-source">{t(inc.is_seeded ? "hd.seeded" : "hd.live")}</Text>
        </View>
        <View style={{ marginTop: 12 }} testID="history-timeline">
          {events.map((e, i) => {
            const last = i === events.length - 1;
            const cancelled = e.status === "CANCELLED";
            return (
              <View key={e.id} style={s.tRow}>
                <Text style={s.tTime}>{hhmm(e.timestamp)}</Text>
                <View style={s.tRail}>
                  <Ionicons name={cancelled ? "close-circle" : "checkmark-circle"} size={22} color={cancelled ? colors.primary : colors.success} />
                  {!last && <View style={s.tBar} />}
                </View>
                <Text style={[s.tLabel, last && { ...font.b }]}>{evLabel(e)}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* Response / transport time (computed from events) */}
      <View style={s.stats}>
        <Stat icon="time-outline" label={t("hd.response")} sub={t("hd.responseSub")} value={min(response)} testID="stat-response" />
        <Stat icon="medkit-outline" label={t("hd.transport")} sub={t("hd.transportSub")} value={min(transport)} testID="stat-transport" />
      </View>

      {/* Vitals + preliminary assessment (crew) */}
      <View style={[s.card, shadow.card, { gap: 10 }]}>
        <View style={s.hRow}>
          <MaterialCommunityIcons name="heart-pulse" size={22} color={colors.primary} />
          <Text style={[s.h, { flex: 1 }]}>{t("hd.vitals")}</Text>
        </View>
        {vit ? (
          <>
            <Text style={s.muted}>{t("hd.vitalsBy", { t: hhmm(vit.recorded_at) })}</Text>
            <View style={s.chips} testID="detail-vitals">
              {chips.map((c) => (
                <View key={c.label} style={[s.chip, c.tone === "amber" && { backgroundColor: colors.warningSoft }]}>
                  <Text style={[s.chipText, c.tone === "red" && { color: colors.primary }, c.tone === "amber" && { color: colors.warning }]}>
                    {c.label}: <Text style={{ ...font.b }}>{c.value}</Text>
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : <Text style={s.muted}>{t("hd.noVitals")}</Text>}
        {assessment && (
          <View style={s.assess} testID="detail-assessment">
            <Text style={s.assessLabel}>{t("hd.assessment")} <Text style={s.assessBy}>({t("hd.assessmentBy")})</Text></Text>
            <Text style={s.assessValue}>{assessment.charAt(0).toUpperCase() + assessment.slice(1)}</Text>
            <Text style={s.assessNote}>{t("hd.assessmentNote")}</Text>
          </View>
        )}
      </View>

      {/* Destination hospital + reason */}
      {inc.hospital && (
        <View style={[s.card, shadow.card, { gap: 10 }]}>
          <Text style={s.h}>{t("hd.hospital")}</Text>
          <View style={s.hosp}>
            <View>
              <Image source={require("../../assets/hospital-thumb.png")} style={s.thumb} accessibilityIgnoresInvertColors />
              {inc.hospital.is_demo && <View style={s.demo}><Text style={s.demoText}>DEMO</Text></View>}
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.hospName} testID="detail-hospital">{inc.hospital.name}</Text>
              {inc.hospital.district && (
                <View style={s.addr}>
                  <Ionicons name="location-outline" size={15} color={colors.ink700} />
                  <Text style={s.date}>{t("hosp.address", { d: inc.hospital.district })}</Text>
                </View>
              )}
            </View>
          </View>
          {reasons.length > 0 && (
            <View style={s.reason} testID="detail-reason">
              <Ionicons name="star" size={16} color={colors.teal} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.reasonText, { ...font.sb }]}>{t("hd.reason")}</Text>
                {reasons.map((r) => <Text key={r} style={s.reasonText}>• {r}</Text>)}
              </View>
            </View>
          )}
        </View>
      )}

      <Pressable onPress={share} style={s.share} accessibilityRole="button" testID="detail-share">
        <Ionicons name="share-social-outline" size={20} color={colors.primary} />
        <Text style={s.shareText}>{t("hd.share")}</Text>
      </Pressable>
      {fallback && (
        <View style={[s.card, { gap: 6 }]} testID="share-fallback">
          <Text style={s.muted}>{t("hd.shareFallback")}</Text>
          <Text selectable style={s.fallback}>{fallback}</Text>
        </View>
      )}
    </Screen>
  );
}

function Row({ icon, label, value, testID }: { icon: React.ReactNode; label: string; value: string; testID?: string }) {
  return (
    <View style={s.row}>
      <View style={{ width: 28, alignItems: "center" }}>{icon}</View>
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={s.rowValue} testID={testID}>{value}</Text>
    </View>
  );
}

function Stat({ icon, label, sub, value, testID }: { icon: keyof typeof Ionicons.glyphMap; label: string; sub: string; value: string; testID: string }) {
  return (
    <View style={[s.card, shadow.card, s.stat]}>
      <Ionicons name={icon} size={22} color={colors.success} />
      <Text style={s.statLabel}>{label}</Text>
      <Text style={s.statValue} testID={testID}>{value}</Text>
      <Text style={s.muted}>{sub}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { padding: 14, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  ambIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  code: { fontSize: 16, color: colors.ink, ...font.b },
  date: { fontSize: 13, color: colors.ink700, ...font.r, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, alignSelf: "flex-start" },
  pillText: { fontSize: 12, ...font.sb },
  divider: { height: 1, backgroundColor: colors.divider },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  rowLabel: { width: 96, fontSize: 14, color: colors.inkMuted, ...font.m, paddingTop: 1 },
  rowValue: { flex: 1, fontSize: 15, color: colors.ink, ...font.sb },
  hRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  h: { fontSize: 17, color: colors.ink, ...font.b },
  source: { marginLeft: "auto", fontSize: 11, color: colors.inkMuted, ...font.m, backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  tRow: { flexDirection: "row", gap: 10, minHeight: 38 },
  tTime: { width: 44, fontSize: 14, color: colors.ink700, ...font.sb, paddingTop: 2, fontVariant: ["tabular-nums"] },
  tRail: { alignItems: "center", width: 22 },
  tBar: { width: 2, flex: 1, backgroundColor: colors.success, opacity: 0.6 },
  tLabel: { flex: 1, fontSize: 15, color: colors.ink, ...font.m, paddingTop: 1, paddingBottom: 10 },
  stats: { flexDirection: "row", gap: 12 },
  stat: { flex: 1, gap: 2 },
  statLabel: { fontSize: 13, color: colors.ink700, ...font.m, marginTop: 4 },
  statValue: { fontSize: 24, color: colors.success, ...font.b },
  muted: { fontSize: 12, color: colors.inkMuted, ...font.r },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.chip, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  chipText: { fontSize: 13, color: colors.ink700, ...font.m },
  assess: { padding: 12, borderRadius: radius.panel, backgroundColor: colors.primarySoft, gap: 2 },
  assessLabel: { fontSize: 13, color: colors.redOnTint, ...font.sb },
  assessBy: { ...font.r, fontStyle: "italic" },
  assessValue: { fontSize: 16, color: colors.ink, ...font.b },
  assessNote: { fontSize: 11, color: colors.inkMuted, ...font.r, marginTop: 2 },
  hosp: { flexDirection: "row", alignItems: "center", gap: 12 },
  thumb: { width: 96, height: 74, borderRadius: radius.panel },
  demo: { position: "absolute", top: 5, left: 5, backgroundColor: colors.primary, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  demoText: { color: colors.white, fontSize: 10, ...font.b, letterSpacing: 0.5 },
  hospName: { fontSize: 17, lineHeight: 22, color: colors.ink, ...font.b },
  addr: { flexDirection: "row", gap: 4, alignItems: "center" },
  reason: { flexDirection: "row", gap: 8, alignItems: "flex-start", paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.panel, backgroundColor: "#E5F7F9" },
  reasonText: { fontSize: 13, lineHeight: 18, color: colors.ink700, ...font.r },
  share: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 52, borderRadius: radius.btn, borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.white },
  shareText: { fontSize: 17, color: colors.primary, ...font.sb },
  fallback: { fontSize: 12, lineHeight: 17, color: colors.ink700, ...font.r },
});
