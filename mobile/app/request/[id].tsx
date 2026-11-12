import { useLocalSearchParams, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Screen from "@/components/Screen";
import { colors, radius, shadow } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";
import { usePolling } from "@/lib/usePolling";

type Incident = {
  id: number;
  code: string;
  status: string;
  created_at: string;
  ambulance: { code: string } | null;
  timeline: { id: number; status: string; timestamp: string }[];
};

/** Request status (docs/design/02 screen 3) — polls GET /incidents/{id} every 1.5 s. */
export default function RequestStatusScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tx } = useI18n();
  const router = useRouter();
  const { data, reconnecting } = usePolling<Incident>(id ? `/incidents/${id}` : null);

  const months = t("months").split(",");
  const pad = (n: number) => String(n).padStart(2, "0");
  // Mockup format: "10 noyabr 2026, 09:41" (manual: Intl "az" data is not guaranteed on Hermes).
  const fmt = (iso: string) => {
    const d = new Date(iso);
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const fmtTime = (iso: string) => {
    const d = new Date(iso);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  return (
    <Screen>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t("status.back")} hitSlop={12}>
          <Text style={s.back}>‹</Text>
        </Pressable>
        <Text style={s.headerTitle}>{t("status.header")}</Text>
      </View>

      {reconnecting && (
        <View style={s.reconnect} testID="reconnecting-badge">
          <Text style={s.reconnectText}>{t("status.reconnecting")}</Text>
        </View>
      )}

      <View style={s.checkWrap}><View style={s.checkCircle}><Text style={s.checkMark}>✓</Text></View></View>
      <View style={s.accepted}>
        <Text style={s.acceptedTitle}>{t("status.accepted")}</Text>
        <Text style={s.acceptedBody}>{t("status.acceptedBody")}</Text>
      </View>

      {!data ? (
        <Text style={s.muted}>{t("status.loading")}</Text>
      ) : (
        <View style={s.card}>
          <Row label={t("status.code")} value={data.code} />
          <Row label={t("status.time")} value={fmt(data.created_at)} />
          <View style={s.row}>
            <Text style={s.rowLabel}>{t("status.status")}</Text>
            <View style={s.pill} testID="status-pill"><Text style={s.pillText}>{tx("st", data.status)}</Text></View>
          </View>
          {data.ambulance && <Row label={t("status.ambulance")} value={data.ambulance.code} />}
          <Text style={[s.rowLabel, { marginTop: 8 }]}>{t("status.timeline")}</Text>
          {data.timeline.map((e) => (
            <Text key={e.id} style={s.event}>• {fmtTime(e.timestamp)} — {tx("st", e.status)}</Text>
          ))}
        </View>
      )}
      <View style={s.notice}>
        <Text style={s.noticeIcon}>ⓘ</Text>
        <Text style={s.noticeText}>{t("status.notice")}</Text>
      </View>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.row}>
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={s.rowValue}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  back: { fontSize: 30, color: colors.ink, lineHeight: 32 },
  headerTitle: { fontSize: 18, fontWeight: "700", color: colors.ink },
  reconnect: { alignSelf: "center", backgroundColor: colors.warningSoft, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill },
  reconnectText: { color: colors.warning, fontWeight: "700", fontSize: 12 },
  checkWrap: { alignItems: "center" },
  checkCircle: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.successSoft, alignItems: "center", justifyContent: "center" },
  checkMark: { fontSize: 40, color: colors.success, fontWeight: "800" },
  accepted: { backgroundColor: colors.successSoft, borderRadius: radius.card, padding: 16, gap: 6 },
  acceptedTitle: { fontSize: 18, fontWeight: "800", color: colors.ink, textAlign: "center" },
  acceptedBody: { fontSize: 14, color: colors.inkMuted, textAlign: "center" },
  card: { backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 10, ...shadow.card },
  row: { gap: 3 },
  rowLabel: { fontSize: 12, color: colors.inkMuted, fontWeight: "600" },
  rowValue: { fontSize: 16, color: colors.ink, fontWeight: "700" },
  pill: { alignSelf: "flex-start", backgroundColor: colors.infoSoft, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill },
  pillText: { color: colors.info, fontWeight: "700", fontSize: 13 },
  event: { fontSize: 13, color: colors.ink },
  muted: { color: colors.inkMuted, textAlign: "center" },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderRadius: radius.card, padding: 14 },
  noticeIcon: { fontSize: 18, color: colors.inkMuted },
  noticeText: { flex: 1, fontSize: 13, color: colors.inkMuted },
});
