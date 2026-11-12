import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { call103 } from "@/components/Footer";
import SchematicMap from "@/components/SchematicMap";
import Screen from "@/components/Screen";
import { colors, font, radius, shadow } from "@/constants/theme";
import { useI18n, type TKey } from "@/lib/i18n";
import { dec, type Incident } from "@/lib/incident";
import { usePolling } from "@/lib/usePolling";

const BUCKET: Record<string, string> = {
  CREATED: "CREATED", DISPATCHED: "EN_ROUTE", EN_ROUTE: "EN_ROUTE",
  ON_SCENE: "ON_SCENE", HOSPITAL_PROPOSED: "ON_SCENE", HOSPITAL_CONFIRMED: "ON_SCENE",
  TRANSPORTING: "TRANSPORTING", ARRIVED: "ARRIVED", HANDED_OVER: "ARRIVED", CLOSED: "ARRIVED", CANCELLED: "CANCELLED",
};

/** "Canlı izləmə" (02 screen 4): SVG schematic map, ETA, distance, ambulance code, "103 ilə əlaqə". */
export default function LiveTracking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const router = useRouter();
  const { data: inc, offline, retry } = usePolling<Incident>(id ? `/incidents/${id}?profile=false` : null);

  // Smooth motion between polls: extrapolate from the server's progress (no clock-skew issues).
  const polledAt = useRef(Date.now());
  const [now, setNow] = useState(Date.now());
  useEffect(() => { polledAt.current = Date.now(); }, [inc]);
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(h);
  }, []);

  const bucket = inc ? BUCKET[inc.status] ?? "CREATED" : "CREATED";
  const route = inc?.ambulance?.route;
  const pos = inc?.ambulance?.position;
  const moving = !!route && !!pos && (pos.phase === "to_scene" || pos.phase === "to_hospital") && (bucket === "EN_ROUTE" || bucket === "TRANSPORTING");
  const fraction = moving ? Math.min(1, pos!.progress + (now - polledAt.current) / Math.max(1, route!.eta_min * 60000)) : 1;
  const etaMin = moving ? Math.max(0, route!.eta_min * (1 - fraction)) : null;
  const km = moving ? Math.ceil(route!.distance_km * (1 - fraction) * 10) / 10 : null; // round up: never under-promise
  const toHospital = bucket === "TRANSPORTING" || bucket === "ARRIVED";
  const green = bucket !== "CREATED" && bucket !== "CANCELLED";

  return (
    <Screen title={t("track.header")} offline={offline} onRetry={retry}>
      <View style={[s.status, !green && { backgroundColor: bucket === "CANCELLED" ? colors.redTint100 : colors.infoSoft }]} testID="track-status">
        <MaterialCommunityIcons name="ambulance" size={44} color={green ? colors.success : bucket === "CANCELLED" ? colors.primary : colors.info} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.statusTitle}>{t(`track.${bucket}` as TKey)}</Text>
          <Text style={s.statusBody}>{t(`track.${bucket}.body` as TKey)}</Text>
        </View>
      </View>

      <SchematicMap
        points={moving ? route!.points : undefined}
        fraction={fraction}
        destination={toHospital ? "hospital" : "patient"}
        label={toHospital ? inc?.hospital?.name.split(" ").slice(0, 2).join("\n") ?? t("track.hospital") : t("track.you")}
        showAmbulance={!!inc?.ambulance && bucket !== "CANCELLED"}
      />

      <View style={[s.eta, shadow.card]}>
        <Ionicons name="time-outline" size={28} color={colors.teal} />
        <Text style={s.etaLabel}>{t("track.eta")}</Text>
        <Text style={s.etaValue} testID="track-eta">{etaMin === null ? (bucket === "CREATED" ? "—" : t("unit.min", { n: 0 })) : t("unit.min", { n: Math.ceil(etaMin) })}</Text>
      </View>
      {moving && route!.jam && (
        <View style={s.jam} testID="track-jam">
          <Ionicons name="warning-outline" size={18} color={colors.warning} />
          <Text style={s.jamText}>{t("track.jam")}</Text>
        </View>
      )}

      <View style={s.stats}>
        <View style={s.stat}>
          <MaterialCommunityIcons name="map-marker-path" size={26} color={colors.teal} />
          <View>
            <Text style={s.statLabel}>{t("track.distance")}</Text>
            <Text style={s.statValue} testID="track-distance">{km === null ? "—" : t("unit.km", { n: dec(km) })}</Text>
          </View>
        </View>
        <View style={s.statSep} />
        <View style={s.stat}>
          <MaterialCommunityIcons name="ambulance" size={28} color={colors.ink700} />
          <View>
            <Text style={s.statLabel}>{t("track.ambulance")}</Text>
            <Text style={s.statValue} testID="track-ambulance">{inc?.ambulance?.code ?? "—"}</Text>
          </View>
        </View>
      </View>

      <Pressable onPress={call103} style={({ pressed }) => [s.contact, pressed && { backgroundColor: colors.successSoft }]} accessibilityRole="button" testID="contact-103">
        <Ionicons name="call" size={22} color={colors.teal} />
        <Text style={s.contactText}>{t("contact103")}</Text>
      </Pressable>

      {inc && bucket !== "CREATED" && bucket !== "CANCELLED" && (
        <Pressable style={s.link} onPress={() => router.push({ pathname: "/request/[id]/hospital", params: { id: String(inc.id) } })} accessibilityRole="button" testID="go-hospital">
          <MaterialCommunityIcons name="hospital-building" size={22} color={colors.teal} />
          <Text style={s.linkText}>{t("nav.hospital")}</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.ink} />
        </Pressable>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  status: { flexDirection: "row", alignItems: "center", gap: 16, padding: 16, borderRadius: radius.card, backgroundColor: colors.successSoft },
  statusTitle: { fontSize: 17, color: colors.ink, ...font.b },
  statusBody: { fontSize: 14, lineHeight: 19, color: colors.ink700, ...font.r },
  eta: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, height: 62, borderRadius: radius.panel, backgroundColor: colors.white },
  etaLabel: { flex: 1, fontSize: 15, color: colors.ink, ...font.m },
  etaValue: { fontSize: 30, color: colors.teal, ...font.b, fontVariant: ["tabular-nums"] },
  jam: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.chip, backgroundColor: colors.warningSoft, borderWidth: 1, borderColor: "#EBCF8F" },
  jamText: { flex: 1, fontSize: 13, color: colors.warning, ...font.m },
  stats: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  stat: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12 },
  statSep: { width: 1, height: 40, backgroundColor: colors.line },
  statLabel: { fontSize: 13, color: colors.ink700, ...font.r },
  statValue: { fontSize: 18, color: colors.ink, ...font.b },
  contact: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, height: 56, borderRadius: radius.btn, borderWidth: 1.5, borderColor: colors.teal, backgroundColor: "#F5FCF9" },
  contactText: { fontSize: 17, color: colors.ink, ...font.sb },
  link: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 16, borderRadius: radius.panel, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  linkText: { flex: 1, fontSize: 16, color: colors.ink, ...font.sb },
});
