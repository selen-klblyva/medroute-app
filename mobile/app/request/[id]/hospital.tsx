import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import FirstAidCard from "@/components/FirstAidCard";
import Screen from "@/components/Screen";
import { colors, font, radius, shadow } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";
import { chosen, dec, hospitalConfirmed, type Incident } from "@/lib/incident";
import { usePolling } from "@/lib/usePolling";

/**
 * "Xəstəxana və müalicə" (02 screen 5). Before HOSPITAL_CONFIRMED: "Xəstəxana təyin olunur…".
 * After: hospital + DEMO badge, reason (Smart Recommendation reasons), "Qəbul hazırdır", ETA, route summary.
 */
export default function HospitalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const { data: inc, offline, retry } = usePolling<Incident>(id ? `/incidents/${id}?profile=false` : null);
  const ready = !!inc && hospitalConfirmed(inc);

  return (
    <Screen title={t("hosp.header")} offline={offline} onRetry={retry}>
      {!inc ? (
        <ActivityIndicator color={colors.primary} />
      ) : !ready ? (
        <View style={[s.green, { backgroundColor: colors.infoSoft }]} testID="hospital-pending">
          <ActivityIndicator color={colors.info} size="large" />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.greenTitle}>{t("hosp.pending")}</Text>
            <Text style={s.greenBody}>{t("hosp.pendingBody")}</Text>
          </View>
        </View>
      ) : (
        <Confirmed inc={inc} />
      )}
      <FirstAidCard />
    </Screen>
  );
}

function Confirmed({ inc }: { inc: Incident }) {
  const { t, ts } = useI18n();
  const hosp = inc.hospital!;
  const h = chosen(inc, "HOSPITAL");
  const a = chosen(inc, "AMBULANCE");
  const total = (a?.distance_km ?? 0) + (h?.distance_km ?? 0);
  const eta = inc.eta_to_hospital;
  const reason = (h?.reasons ?? []).slice(0, 2).map(ts).join(" · ");

  return (
    <>
      <View style={s.green} testID="hospital-assigned">
        <Ionicons name="checkmark-circle" size={46} color={colors.success} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.greenTitle}>{t("hosp.assigned")}</Text>
          <Text style={s.greenBody}>{t("hosp.assignedBody")}</Text>
        </View>
      </View>

      <View style={[s.card, s.hosp, shadow.card]}>
        <View>
          <Image source={require("../../../assets/hospital-thumb.png")} style={s.thumb} accessibilityIgnoresInvertColors />
          {hosp.is_demo && <View style={s.demo}><Text style={s.demoText}>DEMO</Text></View>}
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.hospName} testID="hospital-name">{hosp.name}</Text>
          {hosp.district && (
            <View style={s.addr}>
              <Ionicons name="location-outline" size={15} color={colors.ink700} />
              <Text style={s.addrText}>{t("hosp.address", { d: hosp.district })}</Text>
            </View>
          )}
        </View>
        <Ionicons name="chevron-forward" size={22} color={colors.ink} />
      </View>

      {!!reason && (
        <View style={s.reason} testID="hospital-reason">
          <Ionicons name="star" size={16} color={colors.teal} />
          <Text style={s.reasonText}><Text style={{ ...font.sb }}>{t("hosp.reason")}: </Text>{reason}</Text>
        </View>
      )}

      <View style={s.ready}>
        <Ionicons name="checkmark-circle" size={38} color={colors.success} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.readyTitle}>{t("hosp.ready")}</Text>
          <Text style={s.readyBody}>{t("hosp.readyBody")}</Text>
        </View>
      </View>

      <View style={[s.card, s.etaCard, shadow.card]}>
        <Ionicons name="time-outline" size={30} color="#2F6FE4" />
        <View style={{ gap: 4 }}>
          <Text style={s.etaLabel}>{t("hosp.eta")}</Text>
          <Text style={s.etaValue} testID="hospital-eta">
            {eta?.arrived ? t("hosp.arrived") : t("hosp.etaValue", { n: Math.ceil(eta?.minutes ?? h?.eta_min ?? 0) })}
          </Text>
        </View>
      </View>

      <Text style={s.h}>{t("hosp.summary")}</Text>
      <View>
        <SumRow icon="map-marker-path" label={t("hosp.total")} value={t("unit.km", { n: dec(total) })} testID="sum-total" />
        <SumRow icon="ambulance" label={t("hosp.ambulance")} value={inc.ambulance?.code ?? "—"} />
        <View style={s.sumRow}>
          <MaterialCommunityIcons name="hospital-building" size={24} color={colors.ink700} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.sumLabel}>{t("hosp.hospital")}</Text>
            <Text style={s.sumValue}>{hosp.name}</Text>
          </View>
        </View>
      </View>
    </>
  );
}

function SumRow({ icon, label, value, testID }: { icon: "map-marker-path" | "ambulance"; label: string; value: string; testID?: string }) {
  return (
    <View style={[s.sumRow, s.sumBorder]}>
      <MaterialCommunityIcons name={icon} size={24} color={colors.ink700} />
      <Text style={[s.sumLabel, { flex: 1 }]}>{label}</Text>
      <Text style={[s.sumValue, { minWidth: 90 }]} testID={testID}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  green: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: radius.card, backgroundColor: colors.successSoft },
  greenTitle: { fontSize: 18, color: colors.ink, ...font.b },
  greenBody: { fontSize: 15, lineHeight: 20, color: colors.ink700, ...font.r },
  card: { borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  hosp: { flexDirection: "row", alignItems: "center", gap: 14, padding: 10 },
  thumb: { width: 138, height: 106, borderRadius: radius.panel },
  demo: { position: "absolute", top: 6, left: 6, backgroundColor: colors.primary, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  demoText: { color: colors.white, fontSize: 10, ...font.b, letterSpacing: 0.5 },
  hospName: { fontSize: 19, lineHeight: 24, color: colors.ink, ...font.b },
  addr: { flexDirection: "row", gap: 4, alignItems: "flex-start" },
  addrText: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.ink700, ...font.r },
  reason: { flexDirection: "row", gap: 8, alignItems: "flex-start", paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.panel, backgroundColor: "#E5F7F9" },
  reasonText: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.ink700, ...font.r },
  ready: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.panel, backgroundColor: colors.successSoft },
  readyTitle: { fontSize: 16, color: colors.teal, ...font.b },
  readyBody: { fontSize: 13, color: colors.ink700, ...font.r },
  etaCard: { flexDirection: "row", alignItems: "center", gap: 16, padding: 16 },
  etaLabel: { fontSize: 15, color: colors.ink700, ...font.r },
  etaValue: { fontSize: 19, color: colors.ink, ...font.b },
  h: { fontSize: 18, color: colors.ink, ...font.b, marginTop: 6 },
  sumRow: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 50, paddingVertical: 8 },
  sumBorder: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  sumLabel: { fontSize: 15, color: colors.ink700, ...font.r },
  sumValue: { fontSize: 17, color: colors.ink, ...font.b },
});
