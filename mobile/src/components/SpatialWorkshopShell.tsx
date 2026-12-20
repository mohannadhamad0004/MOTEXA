import type { ReactNode } from "react";
import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import BrandHeader from "./BrandHeader";
import { Text, TypefaceProvider } from "./MotexaVisual";
import { useFonts } from "expo-font";
import { useMechanicTheme } from "./MechanicUI";
import {
  WorkshopBlurScope,
  WorkshopGlass,
} from "./design-system/WorkshopGlass";

type Props = {
  children: ReactNode;
  onBack: () => void;
  label: string;
  footer?: ReactNode;
  onLogoLongPress?: () => void;
  overlay?: boolean;
  contained?: boolean;
  maxContentWidth?: number;
  hideHeader?: boolean;
};

export function SpatialWorkshopShell({
  children,
  onBack,
  label,
  footer,
  onLogoLongPress,
  overlay = false,
  contained = false,
  maxContentWidth = 520,
  hideHeader = false,
}: Props) {
  const m = useMechanicTheme();
  const insets = useSafeAreaInsets();

  const [fonts] = useFonts({
    MotexaCormorant: require("../../assets/fonts/CormorantGaramond-Editorial.ttf"),
    MotexaJost: require("../../assets/fonts/Jost-Regular.ttf"),
    MotexaJostMedium: require("../../assets/fonts/Jost-Medium.ttf"),
    MotexaJostBold: require("../../assets/fonts/Jost-Semibold.ttf"),
  });

  const ink = m.dark ? "#FAF7F2" : "#38271F";
  const header = !hideHeader && (
    <View
      testID="owner-journey-header"
      pointerEvents="box-none"
      style={
        contained
          ? { marginTop: insets.top + 8, marginHorizontal: 8, flexShrink: 0 }
          : {
              position: "absolute",
              top: insets.top + 8,
              start: 8,
              end: 8,
              zIndex: 7,
              borderRadius: 24,
            }
      }
    >
      <BrandHeader onBack={onBack} onLogoLongPress={onLogoLongPress} />
    </View>
  );

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: m.dark ? "#171310" : "#E8E4DE",
      }}
    >
      <GestureHandlerRootView
        style={{
          flex: 1,
          width: "100%",
          maxWidth: maxContentWidth,
          alignSelf: "center",
          backgroundColor: m.dark ? "#211A16" : "#F5F2ED",
          overflow: "hidden",
        }}
      >
        <WorkshopBlurScope>
          <TypefaceProvider
            value={
              fonts
                ? {
                    regular: "MotexaJost",
                    medium: "MotexaJostMedium",
                    bold: "MotexaJostBold",
                    arabic: "MotexaArabic",
                    arabicMedium: "MotexaArabicMedium",
                    arabicBold: "MotexaArabicBold",
                  }
                : null
            }
          >
            <LinearGradient
              pointerEvents="none"
              colors={
                m.dark
                  ? ["#211A16", "#292019", "#1D1713"]
                  : ["#FAF7F2", "#F5F2ED", "#EDE5DA"]
              }
              locations={[0, 0.48, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                start: 0,
                end: 0,
              }}
            />

            {contained ? (
              <>
                {header}
                <View style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
                  {children}
                </View>
              </>
            ) : (
              children
            )}

            {!contained && (
              <LinearGradient
                pointerEvents="none"
                colors={
                  m.dark
                    ? ["#211A16", "#211A16F7", "#211A1600"]
                    : ["#FAF7F2", "#FAF7F2F7", "#FAF7F200"]
                }
                locations={[0, 0.7, 1]}
                style={{
                  position: "absolute",
                  top: 0,
                  start: 0,
                  end: 0,
                  height: insets.top + 96,
                  zIndex: 5,
                }}
              />
            )}

            {!contained && header}

            {!!label && (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  top: insets.top + 78,
                  start: 19,
                  end: 19,
                  zIndex: 6,
                  alignItems: m.ar ? "flex-end" : "flex-start",
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    lineHeight: 14,
                    color: ink,
                    fontWeight: "600",
                    letterSpacing: m.ar ? 0 : 0.55,
                  }}
                >
                  {label}
                </Text>
              </View>
            )}

            {!!footer && (
              <View
                pointerEvents="box-none"
                style={
                  contained
                    ? {
                        marginHorizontal: 12,
                        marginTop: 4,
                        marginBottom: insets.bottom + 8,
                        padding: 5,
                        flexShrink: 0,
                        borderRadius: 24,
                      }
                    : {
                        position: "absolute",
                        start: 16,
                        end: 16,
                        bottom: insets.bottom + 8,
                        zIndex: 7,
                        padding: 5,
                        borderRadius: 28,
                        shadowColor: "#211A16",
                        shadowOffset: {
                          width: 0,
                          height: 8,
                        },
                        shadowOpacity: m.dark ? 0.28 : 0.14,
                        shadowRadius: 20,
                      }
                }
              >
                <WorkshopGlass radius={28} />
                {footer}
              </View>
            )}
          </TypefaceProvider>
        </WorkshopBlurScope>
      </GestureHandlerRootView>
    </View>
  );
}
