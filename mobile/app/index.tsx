import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import Screen from "@/components/Screen";
import { colors, radius, shadow } from "@/constants/theme";
import { loginCitizen } from "@/lib/api";
import { isOnboarded } from "@/lib/session";
import { API_URL, POLL_MS } from "@/lib/config";
import { useI18n } from "@/lib/i18n";

type Conn = "checking" | "connected" | "offline";

/** Start screen: logs in as the demo citizen and shows the API URL + connection badge. */
export default function StartScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const [conn, setConn] = useState<Conn>("checking");
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const connect = useCallback(async () => {
    try {
      const user = await loginCitizen();
      setName(user.full_name);
      setConn("connected");
      setError(null);
    } catch (e) {
      setConn("offline");
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    connect();
  }, [connect, attempt]);

  // Auto-retry while offline.
  useEffect(() => {
    if (conn !== "offline") return;
    const id = setTimeout(() => setAttempt((a) => a + 1), POLL_MS * 2);
    return () => clearTimeout(id);
  }, [conn, attempt]);

  const badge = conn === "connected"
    ? { bg: colors.successSoft, fg: colors.success, label: t("start.connected") }
    : conn === "offline"
      ? { bg: colors.primarySoft, fg: colors.primary, label: t("start.offline") }
      : { bg: colors.warningSoft, fg: colors.warning, label: t("start.checking") };

  return (
    <Screen lang>
      <View style={s.hero}>
        <Image source={require("../assets/logo.png")} style={s.logo} resizeMode="contain" accessibilityLabel="MedRoute" />
        <Text style={s.tagline}>{t("start.title")}</Text>
      </View>

      <View style={s.card}>
        <Text style={s.label}>{t("start.apiUrl")}</Text>
        <Text style={s.url} selectable testID="api-url">{API_URL}</Text>
        <View style={[s.badge, { backgroundColor: badge.bg }]} testID="conn-badge">
          {conn === "checking" ? <ActivityIndicator size="small" color={badge.fg} /> : <View style={[s.dot, { backgroundColor: badge.fg }]} />}
          <Text style={[s.badgeText, { color: badge.fg }]}>{badge.label}</Text>
        </View>
        {name && <Text style={s.muted}>{t("start.loggedInAs", { name })}</Text>}
        {conn === "offline" && (
          <>
            {error && <Text style={s.error}>{error}</Text>}
            <Text style={s.muted}>{t("start.hint")}</Text>
          </>
        )}
      </View>

      {conn === "connected" ? (
        <Pressable style={[s.cta, shadow.cta]} onPress={() => router.replace(isOnboarded() ? "/home" : "/onboarding")} accessibilityRole="button">
          <Text style={s.ctaText}>{t("start.continue")}</Text>
        </Pressable>
      ) : (
        <Pressable style={s.secondary} onPress={() => { setConn("checking"); setAttempt((a) => a + 1); }} accessibilityRole="button">
          <Text style={s.secondaryText}>{t("start.retry")}</Text>
        </Pressable>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  hero: { alignItems: "center", gap: 8, paddingTop: 24 },
  logo: { width: 220, height: 56 },
  tagline: { color: colors.inkMuted, fontSize: 15, textAlign: "center" },
  card: { backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 8, ...shadow.card },
  label: { fontSize: 12, color: colors.inkMuted, fontWeight: "600" },
  url: { fontSize: 16, color: colors.ink, fontWeight: "700" },
  badge: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  dot: { width: 8, height: 8, borderRadius: 4 },
  badgeText: { fontWeight: "700", fontSize: 13 },
  muted: { color: colors.inkMuted, fontSize: 13 },
  error: { color: colors.primary, fontSize: 12 },
  cta: { backgroundColor: colors.primary, borderRadius: radius.btn, paddingVertical: 16, alignItems: "center" },
  ctaText: { color: colors.white, fontWeight: "700", fontSize: 17 },
  secondary: { borderRadius: radius.btn, paddingVertical: 14, alignItems: "center", borderWidth: 1.5, borderColor: colors.primary },
  secondaryText: { color: colors.primary, fontWeight: "700", fontSize: 16 },
});
