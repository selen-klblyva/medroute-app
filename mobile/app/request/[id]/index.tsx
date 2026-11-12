import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import CancelSheet from "@/components/CancelSheet";
import Screen from "@/components/Screen";
import StepTimeline from "@/components/StepTimeline";
import { colors, font, radius, shadow } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";
import { canCancel, longDate, type Incident } from "@/lib/incident";
import { usePolling } from "@/lib/usePolling";

/** "Müraciət təsdiqləndi" (02 screen 3): number, time, status, live step list, cancel. */
export default function RequestConfirmed() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tx } = useI18n();
  const router = useRouter();
  const { data: inc, offline, retry, setData } = usePolling<Incident>(id ? `/incidents/${id}?profile=false` : null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const months = t("months").split(",");
  const cancelled = inc?.status === "CANCELLED";

  return (
    <Screen title={t("status.header")} onBack={() => router.replace("/home")} offline={offline} onRetry={retry}>
      <View style={s.halo2}><View style={s.halo1}><View style={[s.check, cancelled && { backgroundColor: colors.primary }]}>
        <Ionicons name={cancelled ? "close" : "checkmark"} size={36} color={colors.white} />
      </View></View></View>

      <View style={[s.accepted, cancelled && { backgroundColor: colors.redTint100 }]}>
        <Text style={s.acceptedTitle}>{t(cancelled ? "status.cancelled" : "status.accepted")}</Text>
        <Text style={s.acceptedBody}>{cancelled ? inc?.cancelled_reason : t("status.acceptedBody")}</Text>
      </View>

      {!inc ? (
        <Text style={s.muted}>{t("status.loading")}</Text>
      ) : (
        <>
          <Row icon={<MaterialCommunityIcons name="briefcase-plus-outline" size={26} color={colors.ink700} />} label={t("status.code")}>
            <Text style={s.value} testID="incident-code">{inc.code}</Text>
          </Row>
          <Row icon={<Ionicons name="time-outline" size={26} color={colors.ink700} />} label={t("status.time")}>
            <Text style={s.valueR}>{longDate(inc.created_at, months)}</Text>
          </Row>
          <Row icon={<Ionicons name="timer-outline" size={26} color={colors.ink700} />} label={t("status.status")} last>
            <View style={[s.pill, cancelled && { backgroundColor: colors.redTint200 }]} testID="status-pill">
              <Text style={[s.pillText, cancelled && { color: colors.redOnTint }]}>{tx("st", inc.status)}</Text>
            </View>
          </Row>

          <View style={[s.card, shadow.card]}>
            <Text style={s.cardTitle}>{t("status.steps")}</Text>
            <StepTimeline inc={inc} />
          </View>

          <View style={s.notice}>
            <Ionicons name="information-circle-outline" size={24} color={colors.teal} />
            <Text style={s.noticeText}>{t("status.notice")}</Text>
          </View>

          {!cancelled && (
            <View style={[s.links, shadow.card]}>
              <NavRow testID="go-track" icon="map-marker-path" label={t("nav.track")} onPress={() => router.push({ pathname: "/request/[id]/track", params: { id: String(inc.id) } })} />
              <View style={s.sep} />
              <NavRow testID="go-hospital" icon="hospital-building" label={t("nav.hospital")} onPress={() => router.push({ pathname: "/request/[id]/hospital", params: { id: String(inc.id) } })} />
            </View>
          )}

          {canCancel(inc) && (
            <Pressable onPress={() => setCancelOpen(true)} style={s.cancel} accessibilityRole="button" testID="cancel-open">
              <Text style={s.cancelText}>{t("cancel.open")}</Text>
            </Pressable>
          )}
          <CancelSheet inc={inc} visible={cancelOpen} onClose={() => setCancelOpen(false)} onDone={setData} />
        </>
      )}
    </Screen>
  );
}

function Row({ icon, label, children, last }: { icon: React.ReactNode; label: string; children: React.ReactNode; last?: boolean }) {
  return (
    <View style={[s.row, !last && s.rowBorder]}>
      <View style={s.rowIcon}>{icon}</View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.label}>{label}</Text>
        {children}
      </View>
    </View>
  );
}

function NavRow({ icon, label, onPress, testID }: { icon: "map-marker-path" | "hospital-building"; label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable onPress={onPress} style={s.navRow} accessibilityRole="button" testID={testID}>
      <MaterialCommunityIcons name={icon} size={24} color={colors.teal} />
      <Text style={s.navText}>{label}</Text>
      <Ionicons name="chevron-forward" size={20} color={colors.ink} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  halo2: { alignSelf: "center", width: 132, height: 132, borderRadius: 66, backgroundColor: "#EEF8F2", alignItems: "center", justifyContent: "center", marginTop: 4, marginBottom: -34, zIndex: 1 },
  halo1: { width: 100, height: 100, borderRadius: 50, backgroundColor: "#D9F2E3", alignItems: "center", justifyContent: "center" },
  check: { width: 66, height: 66, borderRadius: 33, backgroundColor: colors.success, alignItems: "center", justifyContent: "center", ...shadow.card },
  accepted: { backgroundColor: colors.successSoft, borderRadius: radius.card, paddingTop: 42, paddingBottom: 22, paddingHorizontal: 34, gap: 8 },
  acceptedTitle: { fontSize: 20, color: colors.ink, ...font.b, textAlign: "center" },
  acceptedBody: { fontSize: 18, lineHeight: 25, color: colors.ink700, ...font.r, textAlign: "center" },
  row: { flexDirection: "row", gap: 14, paddingVertical: 12, paddingHorizontal: 4 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowIcon: { width: 30, alignItems: "center", paddingTop: 6 },
  label: { fontSize: 15, color: colors.ink, ...font.m },
  value: { fontSize: 17, color: colors.ink, ...font.b },
  valueR: { fontSize: 15, color: colors.ink700, ...font.r },
  pill: { alignSelf: "flex-start", backgroundColor: colors.infoSoft, paddingHorizontal: 16, paddingVertical: 7, borderRadius: radius.pill },
  pillText: { color: colors.info, fontSize: 14, ...font.sb },
  card: { padding: 16, gap: 10, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  cardTitle: { fontSize: 16, color: colors.ink, ...font.b },
  notice: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: radius.panel, padding: 16 },
  noticeText: { flex: 1, fontSize: 15, color: colors.ink700, ...font.r },
  links: { borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  navRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 16 },
  navText: { flex: 1, fontSize: 16, color: colors.ink, ...font.sb },
  sep: { height: 1, backgroundColor: colors.divider, marginHorizontal: 16 },
  cancel: { alignSelf: "center", minHeight: 48, justifyContent: "center", paddingHorizontal: 16 },
  cancelText: { fontSize: 16, color: colors.primary, ...font.sb, textDecorationLine: "underline" },
  muted: { color: colors.inkMuted, textAlign: "center", ...font.r },
});
