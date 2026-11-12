import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, G, LinearGradient, Line, Path, Rect, Stop } from "react-native-svg";
import { colors, font, radius, shadow } from "@/constants/theme";

/**
 * Schematic map (SPEC R7, Deviation D12): no tiles, no external map dependency.
 * The route polyline from the API is placed by a similarity transform so it runs from
 * the lower left (origin) to the upper right (destination), like the 02 mockup.
 * The ambulance sits at `fraction` of the path (time along the precomputed polyline).
 */
const VW = 358, VH = 300;
const A = { x: 38, y: 262 }; // route origin
const B = { x: 268, y: 104 }; // destination

type Pt = { x: number; y: number };

function buildPath(points: [number, number][] | undefined): Pt[] | null {
  if (!points || points.length < 2) return null;
  const pl = points.map(([lat, lng]) => ({ x: lng * Math.cos((lat * Math.PI) / 180), y: -lat }));
  const z0 = pl[0], z1 = pl[pl.length - 1];
  const dx = z1.x - z0.x, dy = z1.y - z0.y;
  const d2 = dx * dx + dy * dy;
  if (d2 < 1e-12) return null;
  // complex ratio (B - A) / (z1 - z0)
  const bx = B.x - A.x, by = B.y - A.y;
  const rx = (bx * dx + by * dy) / d2, ry = (by * dx - bx * dy) / d2;
  const mapped = pl.map((p) => {
    const px = p.x - z0.x, py = p.y - z0.y;
    return { x: A.x + px * rx - py * ry, y: A.y + px * ry + py * rx };
  });
  // resample by arc length, then add a gentle street-like wiggle (zero at both ends)
  const seg: number[] = [0];
  for (let i = 1; i < mapped.length; i++) seg.push(seg[i - 1] + Math.hypot(mapped[i].x - mapped[i - 1].x, mapped[i].y - mapped[i - 1].y));
  const total = seg[seg.length - 1] || 1;
  const N = 80, out: Pt[] = [];
  const nx = -(B.y - A.y) / Math.hypot(bx, by), ny = (B.x - A.x) / Math.hypot(bx, by);
  for (let k = 0; k <= N; k++) {
    const u = k / N, target = u * total;
    let i = 1;
    while (i < seg.length - 1 && seg[i] < target) i++;
    const t = (target - seg[i - 1]) / ((seg[i] - seg[i - 1]) || 1);
    const p = { x: mapped[i - 1].x + (mapped[i].x - mapped[i - 1].x) * t, y: mapped[i - 1].y + (mapped[i].y - mapped[i - 1].y) * t };
    const w = 15 * Math.sin(2 * Math.PI * 2 * u) * Math.sin(Math.PI * u);
    out.push({ x: p.x + nx * w, y: p.y + ny * w });
  }
  return out;
}

const at = (path: Pt[], f: number): Pt => {
  const x = Math.max(0, Math.min(1, f)) * (path.length - 1);
  const i = Math.floor(x), t = x - i, a = path[i], b = path[Math.min(i + 1, path.length - 1)];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
};

export default function SchematicMap({ points, fraction, destination, label, showAmbulance }: {
  points?: [number, number][]; fraction: number; destination: "patient" | "hospital"; label: string; showAmbulance: boolean;
}) {
  const [w, setW] = useState(0);
  const path = useMemo(() => buildPath(points), [points]);
  const k = w / VW;
  const amb = path ? at(path, fraction) : B;
  const d = path ? "M" + path.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" L") : "";

  return (
    <View style={[s.card, { height: w ? VH * k : undefined, aspectRatio: w ? undefined : VW / VH }]} onLayout={(e) => setW(e.nativeEvent.layout.width)} testID="schematic-map">
      <Svg width="100%" height="100%" viewBox={`0 0 ${VW} ${VH}`}>
        <Defs>
          <LinearGradient id="route" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.routeTeal} />
            <Stop offset="1" stopColor={colors.tealRoute} />
          </LinearGradient>
        </Defs>
        <Rect width={VW} height={VH} fill="#ECEFF1" />
        <G transform={`rotate(-24 ${VW / 2} ${VH / 2})`}>
          {/* parks / blocks */}
          <Rect x="-10" y="20" width="70" height="44" rx="4" fill="#DDEDD9" />
          <Rect x="150" y="150" width="58" height="40" rx="4" fill="#DDEDD9" />
          <Rect x="96" y="-30" width="40" height="46" rx="4" fill="#E3F0DF" />
          <Rect x="230" y="40" width="52" height="34" rx="4" fill="#F6E7DC" />
          {/* minor streets */}
          {Array.from({ length: 26 }, (_, i) => <Line key={`v${i}`} x1={-120 + i * 24} y1={-120} x2={-120 + i * 24} y2={VH + 120} stroke="#FAFBFC" strokeWidth={2} />)}
          {Array.from({ length: 22 }, (_, i) => <Line key={`h${i}`} x1={-120} y1={-120 + i * 26} x2={VW + 120} y2={-120 + i * 26} stroke="#FAFBFC" strokeWidth={2} />)}
          {/* main streets */}
          {[-48, 48, 144, 240, 336].map((x) => <Line key={`V${x}`} x1={x} y1={-120} x2={x} y2={VH + 120} stroke="#FFFFFF" strokeWidth={6} />)}
          {[-16, 88, 192, 296].map((y) => <Line key={`H${y}`} x1={-120} y1={y} x2={VW + 120} y2={y} stroke="#FFFFFF" strokeWidth={6} />)}
        </G>
        {/* Caspian shore */}
        <Path d={`M246 ${VH} C 288 262, 318 226, ${VW} 178 L ${VW} ${VH} Z`} fill="#FFFFFF" />
        <Path d={`M260 ${VH} C 300 266, 326 236, ${VW} 194 L ${VW} ${VH} Z`} fill="#A8D8F3" />

        {path && (
          <>
            <Path d={d} stroke="#FFFFFF" strokeWidth={11} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <Path d={d} stroke="url(#route)" strokeWidth={7} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            {/* origin */}
            <Circle cx={A.x} cy={A.y} r={15} fill="#2F6FE4" opacity={0.18} />
            <Circle cx={A.x} cy={A.y} r={8} fill="#2F6FE4" stroke="#FFFFFF" strokeWidth={3} />
          </>
        )}
        {/* destination dot + pin */}
        <Circle cx={B.x} cy={B.y} r={12} fill="#2F6FE4" opacity={0.18} />
        <Circle cx={B.x} cy={B.y} r={5.5} fill="#2F6FE4" stroke="#FFFFFF" strokeWidth={2} />
        <Circle cx={B.x - 34} cy={B.y - 4} r={20} fill="#F7C9B8" opacity={0.45} />
        <G transform={`translate(${B.x - 34} ${B.y - 46})`}>
          <Path d="M0 0 C -11 0 -18 8 -18 18 C -18 30 0 42 0 42 C 0 42 18 30 18 18 C 18 8 11 0 0 0 Z" fill={colors.primary} />
          {destination === "patient"
            ? <Path d="M-2.5 9 h5 v6.5 h6.5 v5 h-6.5 v6.5 h-5 v-6.5 h-6.5 v-5 h6.5 z" fill="#FFFFFF" />
            : <Path d="M-7 10 h14 v16 h-14 z M-1.6 13 v3.4 h-3.4 v3.2 h3.4 v3.4 h3.2 v-3.4 h3.4 v-3.2 h-3.4 v-3.4 z" fill="#FFFFFF" fillRule="evenodd" />}
        </G>
      </Svg>

      {w > 0 && (
        <>
          <View style={[s.bubble, shadow.card, { right: 8 * k, top: 24 * k }]} testID="map-label">
            <Text style={s.bubbleText}>{label}</Text>
          </View>
          {showAmbulance && (
            <View style={[s.amb, { left: amb.x * k - 32, top: amb.y * k - 26 }]} testID="map-ambulance">
              <View style={s.ambHalo} />
              <View style={[s.ambBox, shadow.card]}>
                <MaterialCommunityIcons name="ambulance" size={30} color={colors.primary} />
              </View>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { width: "100%", borderRadius: radius.card, overflow: "hidden", backgroundColor: "#ECEFF1" },
  bubble: { position: "absolute", backgroundColor: colors.white, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  bubbleText: { fontSize: 13, lineHeight: 17, color: colors.ink, ...font.sb },
  amb: { position: "absolute", width: 64, height: 52, alignItems: "center", justifyContent: "center" },
  ambHalo: { position: "absolute", width: 66, height: 66, borderRadius: 33, backgroundColor: "rgba(47,111,228,0.20)" },
  ambBox: { width: 54, height: 38, borderRadius: 11, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
});
