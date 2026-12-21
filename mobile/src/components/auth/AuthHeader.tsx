import { useFonts } from "expo-font";
import { useLanguage } from "../../i18n/LanguageContext";

export { default } from "../BrandHeader";

export function useAuthTitle() {
  const { isArabic } = useLanguage();
  const [ready] = useFonts({
    MotexaAuthScript: require("../../../assets/fonts/GreatVibes-Regular.ttf"),
    MotexaAuthArabic: require("../../../assets/fonts/Tajawal-Medium.ttf"),
  });
  return ready ? (isArabic ? "MotexaAuthArabic" : "MotexaAuthScript") : undefined;
}
