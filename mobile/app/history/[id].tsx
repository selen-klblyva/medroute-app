import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Screen from "@/components/Screen";
import { colors, font, radius, shadow } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";
import { hhmm, longDate, type Incident } from "@/lib/incident";
import { usePolling } from "@/lib/usePolling";

/** History detail: the incident's own event timeline (seeded = canonical times, live = real; never mixed). */
export default function HistoryDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, tx } = useI18n();
  const { data: inc, offline, retry } = usePolling<Incident>(id ? `/incidents/${id}?profile=false` : null, 10000);
  const months = t("months").split(",");
  const events = (inc?.timeline ?? []).filter((e, i, arr) => i === 0 || e.status !== arr[i - 1].status);

  return (
    <Screen title={t("hist.detail")} offline={offline} onRetry={retry}>
      {!inc ? <ActivityIndicator color={colors.primary} /> : (
        <View style={[s.card, shadow.card]}>
          <Text style={s.code}>{inc.code}</Text>
          <Text style={s.date}>{longDate(inc.created_at, months)}</Text>
          {inc.hospital && <Text style={s.date}>{inc.hospital.name}{inc.hospital.is_demo ? "  · DEMO" : ""}</Text>}
          <View style={{ marginTop: 10 }} testID="history-timeline">
            {events.map((e, i) => (
              <View key={e.id} style={s.row}>
                <View style={{ alignItems: "center", width: 24 }}>
                  <Ionicons name={e.status === "CANCELLED" ? "close-circle" : "checkmark-circle"} size={22} color={e.status === "CANCELLED" ? colors.primary : colors.success} />
                  {i < events.length - 1 && <View style={s.bar} />}
                </View>
                <Text style={s.label}>{tx("st", e.status)}</Text>
                <Text style={s.time}>{hhmm(e.timestamp)}</Text>
              </View>
            ))}
          </View>
          {inc.cancelled_reason && <Text style={s.date}>{inc.cancelled_reason}</Text>}
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { padding: 16, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, gap: 4 },
  code: { fontSize: 18, color: colors.ink, ...font.b },
  date: { fontSize: 14, color: colors.ink700, ...font.r },
  row: { flexDirection: "row", gap: 10, minHeight: 40 },
  bar: { width: 2, flex: 1, backgroundColor: colors.success },
  label: { flex: 1, fontSize: 15, color: colors.ink, ...font.m, paddingTop: 1 },
  time: { fontSize: 14, color: colors.ink700, ...font.sb },
});
