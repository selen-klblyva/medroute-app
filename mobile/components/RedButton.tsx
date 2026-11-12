import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { colors, font, radius, shadow } from "@/constants/theme";

/** Primary CTA: DESIGN_SYSTEM `red-btn` vertical gradient + `shadow-red-btn`. */
export default function RedButton({
  label, onPress, disabled, busy, left, right, style, height = 54, testID,
}: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean;
  left?: React.ReactNode; right?: React.ReactNode; style?: StyleProp<ViewStyle>; height?: number; testID?: string;
}) {
  return (
    <View style={[s.outer, shadow.cta, { height }, (disabled || busy) && { opacity: 0.55 }, style]}>
      <Pressable
        testID={testID}
        onPress={onPress}
        disabled={disabled || busy}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [s.inner, pressed && { opacity: 0.9 }]}
      >
        <Svg style={StyleSheet.absoluteFill} viewBox="0 0 10 10" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="redBtn" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.redTop} />
              <Stop offset="0.5" stopColor={colors.redMid} />
              <Stop offset="1" stopColor={colors.redBottom} />
            </LinearGradient>
          </Defs>
          <Rect width="10" height="10" fill="url(#redBtn)" />
        </Svg>
        {left}
        {busy ? <ActivityIndicator color={colors.white} /> : <Text style={[s.text, !!(left || right) && s.textFlex]}>{label}</Text>}
        {right}
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  outer: { borderRadius: radius.btn, backgroundColor: colors.redMid },
  inner: { flex: 1, borderRadius: radius.btn, overflow: "hidden", flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 18, gap: 14 },
  text: { color: colors.white, fontSize: 18, ...font.sb, textAlign: "center" },
  textFlex: { flex: 1, textAlign: "left" },
});
