import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { colors, font } from "@/constants/theme";
import { useI18n } from "@/lib/i18n";

/** Bottom tabs (02): Əsas · Müraciətlər · Profil — active red-500, inactive text-500. */
export default function TabsLayout() {
  const { t } = useI18n();
  const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color }: { color: string | import("react-native").ColorValue | null }) => <Ionicons name={name} size={27} color={color as string} />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.ink700,
        tabBarLabelStyle: { fontSize: 13, ...font.m },
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.divider, height: 66, paddingTop: 6 },
        sceneStyle: { backgroundColor: colors.page },
      }}
    >
      <Tabs.Screen name="home" options={{ title: t("tabs.home"), tabBarIcon: icon("home"), tabBarButtonTestID: "tab-home" }} />
      <Tabs.Screen name="history" options={{ title: t("tabs.history"), tabBarIcon: icon("document-text-outline"), tabBarButtonTestID: "tab-history" }} />
      <Tabs.Screen name="profile" options={{ title: t("tabs.profile"), tabBarIcon: icon("person"), tabBarButtonTestID: "tab-profile" }} />
    </Tabs>
  );
}
