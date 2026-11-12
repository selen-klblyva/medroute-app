import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import Screen from "@/components/Screen";
import { colors, font, radius, shadow } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";
import { longDate } from "@/lib/incident";
import { usePolling } from "@/lib/usePolling";

type Entry = {
  actor_role: string; actor_name: string | null; resource: string; incident_code: string | null;
  count: number; first_at: string; last_at: string;
};
type Log = { total_reads: number; entries: Entry[] };

const ROLE_ICON: Record<string, React.ReactNode> = {
  dispatcher: <Ionicons name="headset" size={22} color={colors.primary} />,
  crew: <MaterialCommunityIcons name="ambulance" size={24} color={colors.primary} />,
  hospital: <MaterialCommunityIcons name="hospital-building" size={22} color={colors.primary} />,
  admin: <Ionicons name="settings-outline" size={22} color={colors.primary} />,
};

/** "Məlumat giriş jurnalı" (SPEC R8): who read my data — role, time, resource. */
export default function AccessLog() {
  const { t, tx } = useI18n();
  const { data, offline, retry } = usePolling<Log>("/citizens/me/access-log");
  const months = t("months").split(",");

  return (
    <Screen title={t("log.header")} offline={offline} onRetry={retry}>
      <View style={s.intro}>
        <Ionicons name="shield-checkmark" size={24} color={colors.success} />
        <View style={{ flex: 1 }}>
          <Text style={s.introText}>{t("log.intro")}</Text>
          {data && <Text style={s.total} testID="log-total">{t("log.total")}: {data.total_reads}</Text>}
        </View>
      </View>

      {data && !data.entries.length && <Text style={s.empty}>{t("log.empty")}</Text>}
      {data?.entries.map((e, i) => {
        const medical = e.resource === "medical_profile";
        return (
          <View key={`${e.actor_role}-${e.resource}-${e.incident_code}-${i}`} style={[s.card, shadow.card]} testID={`log-${e.actor_role}-${e.resource}`}>
            <View style={s.top}>
              <View style={s.icon}>{ROLE_ICON[e.actor_role] ?? <Ionicons name="person" size={22} color={colors.primary} />}</View>
              <View style={{ flex: 1 }}>
                <Text style={s.role}>{tx("role", e.actor_role)}</Text>
                {e.actor_name && <Text style={s.muted}>{e.actor_name}</Text>}
              </View>
              <View style={[s.pill, medical ? { backgroundColor: colors.redTint200 } : { backgroundColor: colors.infoSoft }]}>
                <Text style={[s.pillText, { color: medical ? colors.redOnTint : colors.info }]}>{tx("res", e.resource)}</Text>
              </View>
            </View>
            <View style={s.bottom}>
              <Ionicons name="time-outline" size={18} color={colors.inkMuted} />
              <Text style={s.time}>{longDate(e.last_at, months)}</Text>
              {e.incident_code && <Text style={s.code}>{e.incident_code}</Text>}
            </View>
            {e.count > 1 && (
              <Text style={s.muted}>{t("log.times", { n: e.count })} · {t("log.first", { t: longDate(e.first_at, months) })}</Text>
            )}
          </View>
        );
      })}
    </Screen>
  );
}

const s = StyleSheet.create({
  intro: { flexDirection: "row", gap: 12, padding: 14, borderRadius: radius.card, backgroundColor: colors.successSoft, alignItems: "flex-start" },
  introText: { fontSize: 14, lineHeight: 20, color: colors.ink700, ...font.r },
  total: { marginTop: 6, fontSize: 14, color: colors.teal, ...font.b },
  empty: { textAlign: "center", color: colors.inkMuted, ...font.r, marginTop: 20 },
  card: { padding: 14, gap: 10, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  role: { fontSize: 16, color: colors.ink, ...font.b },
  muted: { fontSize: 12, color: colors.inkMuted, ...font.r },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  pillText: { fontSize: 12, ...font.sb },
  bottom: { flexDirection: "row", alignItems: "center", gap: 8 },
  time: { flex: 1, fontSize: 14, color: colors.ink700, ...font.m },
  code: { fontSize: 13, color: colors.ink, ...font.sb },
});
