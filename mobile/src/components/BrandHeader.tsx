import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useLanguage } from "../i18n/LanguageContext";
import { useAppearance } from "./Appearance";
import BrandWordmark from "./BrandWordmark";
import { Text } from "./MotexaVisual";

type Props = {
  inset?: number;
  light?: boolean;
  caption?: string;
  onBack?: () => void;
  backDisabled?: boolean;
  backLabel?: string;
};

export default function BrandHeader({ inset = 12, light, caption, onBack, backDisabled, backLabel }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const { dark, setMode } = useAppearance();
  const { isArabic, toggleLanguage } = useLanguage();
  const color = light || dark ? "#FFF5EA" : "#664226";
  const control = [styles.control, { borderColor: light || dark ? "#9B785266" : "#DCC5A6" }];
  const direction = isArabic ? "row-reverse" : "row";
  return (
    <View style={[styles.header, { paddingHorizontal: inset, flexDirection: direction, flexWrap: "wrap" }]}>
      <View
        style={{
          flexGrow: 1,
          flexShrink: 1,
          minWidth: Math.min(132 * fontScale, width - 28),
          alignItems: isArabic ? "flex-end" : "stretch",
        }}
      >
        <BrandWordmark light={light} size={width < 360 ? 20 : 22} />
        {caption ? <Text style={{ fontSize: 10, lineHeight: 14, color }}>{caption}</Text> : null}
      </View>
      <View style={{ flexDirection: direction, gap: 4 }}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backLabel ?? (isArabic ? "رجوع" : "Back")}
            onPress={onBack}
            disabled={backDisabled}
            style={control}
          >
            <Ionicons name={isArabic ? "arrow-forward" : "arrow-back"} size={20} color={color} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isArabic ? "Switch to English" : "التبديل إلى العربية"}
          onPress={toggleLanguage}
          style={control}
        >
          <Text style={{ fontSize: 11, color }}>{isArabic ? "EN" : "عربي"}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isArabic
              ? dark
                ? "تفعيل المظهر الفاتح"
                : "تفعيل المظهر الليلي"
              : dark
                ? "Use light appearance"
                : "Use dark appearance"
          }
          onPress={() => setMode(dark ? "light" : "dark")}
          style={control}
        >
          <Ionicons name={dark ? "sunny-outline" : "moon-outline"} size={18} color={color} />
        </Pressable>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  header: {
    width: "100%",

    paddingBottom: 4,
    minHeight: 68,
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  control: {
    width: 44,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
