import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { colors, font } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";
import { STEPS, eventAt, hhmm, reached, type Incident } from "@/lib/incident";

/** Live step list (01 timeline): done = green check, current = red ring, pending = grey ring. */
export default function StepTimeline({ inc }: { inc: Incident }) {
  const { t } = useI18n();
  const cancelled = inc.status === "CANCELLED";
  const doneIdx = STEPS.map((s) => !cancelled ? reached(inc, s.status) : !!eventAt(inc, s.status));
  const current = doneIdx.lastIndexOf(true) + 1;
  return (
    <View testID="step-timeline">
      {STEPS.map((step, i) => {
        const done = doneIdx[i];
        const isCurrent = !cancelled && i === current;
        const at = eventAt(inc, step.status);
        return (
          <View key={step.key} style={s.row} testID={`step-${step.status}`}>
            <View style={s.rail}>
              {done ? <Ionicons name="checkmark-circle" size={24} color={colors.success} />
                : <View style={[s.ring, isCurrent && { borderColor: colors.primary, borderWidth: 3 }]} />}
              {i < STEPS.length - 1 && <View style={[s.bar, done && doneIdx[i + 1] && { backgroundColor: colors.success }]} />}
            </View>
            <Text style={[s.label, done && s.labelDone, isCurrent && { color: colors.primary, ...font.sb }]}>{t(step.key)}</Text>
            {at && <Text style={s.time}>{hhmm(at)}</Text>}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 10, minHeight: 38 },
  rail: { width: 24, alignItems: "center" },
  ring: { width: 20, height: 20, margin: 2, borderRadius: 10, borderWidth: 2, borderColor: "#C9D6E4", backgroundColor: colors.white },
  bar: { width: 2, flex: 1, minHeight: 12, backgroundColor: "#D7E1EC", marginVertical: 1 },
  label: { flex: 1, fontSize: 15, color: colors.inkMuted, ...font.r, paddingTop: 2 },
  labelDone: { color: colors.ink, ...font.m },
  time: { fontSize: 14, color: colors.ink700, ...font.sb, paddingTop: 2, fontVariant: ["tabular-nums"] },
});
