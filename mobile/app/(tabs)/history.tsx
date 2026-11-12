import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Screen from "@/components/Screen";
import { PROBLEMS } from "@/constants/canonical";
import { colors, font, radius, shadow } from "@/constants/theme";
import { useI18n, type TKey } from "@/lib/i18n";
import { longDate, type Incident } from "@/lib/incident";
import { usePolling } from "@/lib/usePolling";

type Filter = "all" | "done" | "cancelled";
const DONE = ["ARRIVED", "HANDED_OVER", "CLOSED"];
const kind = (st: string) => (st === "CANCELLED" ? "cancelled" : DONE.includes(st) ? "done" : "active");

/** "Müraciətlər tarixçəsi" (02 screen 6). */
export default function History() {
  const { t } = useI18n();
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const { data, offline, retry } = usePolling<Incident[]>("/citizens/me/history", 5000);
  const months = t("months").split(",");
  const rows = (data ?? []).filter((i) => filter === "all" || kind(i.status) === filter);
  const symptomLabel = (sym: string) => {
    const p = PROBLEMS.find((x) => x.symptom === sym);
    return p ? t(p.label as TKey) : sym.charAt(0).toUpperCase() + sym.slice(1);
  };

  return (
    <Screen tabs title={t("hist.header")} onBack={() => router.navigate("/home")} offline={offline} onRetry={retry}>
      <View style={s.tabs}>
        {(["all", "done", "cancelled"] as Filter[]).map((f) => {
          const on = filter === f;
          return (
            <Pressable key={f} onPress={() => setFilter(f)} style={[s.tab, on && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: on }} testID={`filter-${f}`}>
              <Text style={[s.tabText, on && { color: colors.white }]}>{t(f === "all" ? "hist.all" : f === "done" ? "hist.done" : "hist.cancelled")}</Text>
            </Pressable>
          );
        })}
      </View>

      {data && !rows.length && <Text style={s.empty}>{t("hist.empty")}</Text>}
      {rows.map((inc) => {
        const k = kind(inc.status);
        const pill = k === "done" ? { bg: colors.greenPillBg, fg: colors.greenPillFg, key: "pill.done" }
          : k === "cancelled" ? { bg: colors.redTint200, fg: colors.redOnTint, key: "pill.cancelled" }
          : { bg: colors.infoSoft, fg: colors.info, key: "pill.active" };
        return (
          <Pressable key={inc.id} testID={`history-${inc.code}`} style={[s.card, shadow.card]}
            onPress={() => router.push(k === "active"
              ? { pathname: "/request/[id]", params: { id: String(inc.id) } }
              : { pathname: "/history/[id]", params: { id: String(inc.id) } })}>
            <View style={s.top}>
              <View style={s.ambIcon}><MaterialCommunityIcons name="ambulance" size={26} color={colors.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.code}>{inc.code}</Text>
                <Text style={s.date}>{longDate(inc.created_at, months, " • ")}</Text>
              </View>
              <View style={[s.pill, { backgroundColor: pill.bg }]}><Text style={[s.pillText, { color: pill.fg }]}>{t(pill.key as TKey)}</Text></View>
            </View>
            <View style={s.bottom}>
              <MaterialCommunityIcons name="heart-pulse" size={24} color={colors.success} style={{ width: 44, textAlign: "center" }} />
              <Text style={s.sym} numberOfLines={1}>{inc.symptoms.slice(0, 2).map(symptomLabel).join(", ")}</Text>
              <Ionicons name="chevron-forward" size={20} color={colors.ink} />
            </View>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 8, marginBottom: 6 },
  tab: { flexGrow: 1, paddingHorizontal: 12, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  tabOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: 13, color: colors.ink, ...font.sb },
  empty: { textAlign: "center", color: colors.inkMuted, ...font.r, marginTop: 20 },
  card: { padding: 14, gap: 10, borderRadius: radius.card, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  ambIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  code: { fontSize: 16, color: colors.ink, ...font.b },
  date: { fontSize: 13, color: colors.ink700, ...font.r, marginTop: 2 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, alignSelf: "flex-start" },
  pillText: { fontSize: 12, ...font.sb },
  bottom: { flexDirection: "row", alignItems: "center", gap: 12 },
  sym: { flex: 1, fontSize: 15, color: colors.ink, ...font.m },
});
