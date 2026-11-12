import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, font, radius } from "@/constants/theme";
import { apiFetch } from "@/lib/api";
import { useI18n, type TKey } from "@/lib/i18n";
import type { Incident } from "@/lib/incident";
import RedButton from "./RedButton";

const REASONS: TKey[] = ["cancel.r1", "cancel.r2", "cancel.r3"];

/** Cancel request (SPEC §4: until ON_SCENE, reason required) → POST /incidents/{id}/cancel. */
export default function CancelSheet({ inc, visible, onClose, onDone }: {
  inc: Incident; visible: boolean; onClose: () => void; onDone: (next: Incident) => void;
}) {
  const { t } = useI18n();
  const [picked, setPicked] = useState<TKey | null>(null);
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reason = (picked ? t(picked) : other).trim();

  const submit = async () => {
    if (reason.length < 2) return setError(t("cancel.required"));
    setBusy(true);
    setError(null);
    try {
      const next = await apiFetch<Incident>(`/incidents/${inc.id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) });
      onDone(next);
      onClose();
    } catch (e) {
      setError(t("cancel.error", { msg: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.sheet} testID="cancel-sheet">
          <View style={s.head}>
            <Text style={s.title}>{t("cancel.title")}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("cancel.keep")}>
              <Ionicons name="close" size={26} color={colors.ink} />
            </Pressable>
          </View>
          <Text style={s.body}>{t("cancel.body")}</Text>
          {REASONS.map((r, i) => {
            const on = picked === r;
            return (
              <Pressable key={r} testID={`cancel-reason-${i}`} onPress={() => { setPicked(r); setOther(""); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={[s.opt, on && s.optOn]}>
                <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={22} color={on ? colors.primary : colors.inkMuted} />
                <Text style={s.optText}>{t(r)}</Text>
              </Pressable>
            );
          })}
          <TextInput value={other} onChangeText={(v) => { setOther(v); setPicked(null); }} placeholder={t("cancel.otherPh")}
            placeholderTextColor={colors.ink400} style={s.input} maxLength={300} testID="cancel-other" />
          {error && <Text style={s.error} testID="cancel-error">{error}</Text>}
          <RedButton label={t("cancel.confirm")} busy={busy} onPress={submit} testID="cancel-confirm" />
          <Pressable onPress={onClose} style={s.keep} accessibilityRole="button">
            <Text style={s.keepText}>{t("cancel.keep")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(11,21,35,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, gap: 10 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 19, color: colors.ink, ...font.b },
  body: { fontSize: 14, lineHeight: 20, color: colors.ink700, ...font.r },
  opt: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 12, borderRadius: radius.panel, borderWidth: 1.5, borderColor: colors.line },
  optOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optText: { flex: 1, fontSize: 15, color: colors.ink, ...font.m },
  input: { height: 50, paddingHorizontal: 12, borderRadius: radius.panel, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, fontSize: 15, ...font.r },
  error: { color: colors.primary, fontSize: 13, ...font.m },
  keep: { height: 46, alignItems: "center", justifyContent: "center" },
  keepText: { fontSize: 16, color: colors.ink700, ...font.sb },
});
