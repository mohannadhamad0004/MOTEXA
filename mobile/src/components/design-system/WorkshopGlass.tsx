import {
  createContext,
  useContext,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";

import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { BlurTargetView, BlurView } from "expo-blur";

import { LinearGradient } from "expo-linear-gradient";

import { useMechanicTheme } from "../MechanicUI";

/* ==================================================
   MOTEXA — SIGNATURE CHAMPAGNE GLASS
   Automotive Spatial Luxury
================================================== */

const BlurContext = createContext<RefObject<View | null> | null>(null);

const android = Platform.OS === "android";

const supportsAndroidBlur = android && Number(Platform.Version) >= 31;

/* ==================================================
   BLUR SCOPE
================================================== */

export function WorkshopBlurScope({ children, disabled = false }: { children: ReactNode; disabled?: boolean }) {
  const target = useRef<View | null>(null);

  return <BlurContext.Provider value={disabled ? null : target}>{children}</BlurContext.Provider>;
}

/* ==================================================
   BLUR TARGET
================================================== */

export function WorkshopBlurTarget({ children }: { children: ReactNode }) {
  const target = useContext(BlurContext);

  if (supportsAndroidBlur && target) {
    return (
      <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
        {children}
      </BlurTargetView>
    );
  }

  return <View style={StyleSheet.absoluteFill}>{children}</View>;
}

/* ==================================================
   GLASS PROPERTIES
================================================== */

type WorkshopGlassProps = {
  radius?: number;

  topOnly?: boolean;

  style?: StyleProp<ViewStyle>;

  smoked?: boolean;
};

/* ==================================================
   SIGNATURE GLASS SURFACE
================================================== */

export function WorkshopGlass({
  radius = 24,

  topOnly = false,

  style,

  smoked = false,
}: WorkshopGlassProps) {
  const { dark } = useMechanicTheme();

  const target = useContext(BlurContext);

  const blur = !android || (supportsAndroidBlur && target != null);

  const darkGlass = dark || smoked;

  /* Glass opacity */

  const overlay = smoked
    ? blur
      ? "rgba(33,24,19,0.52)"
      : "#382A22"
    : darkGlass
      ? blur
        ? "rgba(34,26,21,0.48)"
        : "#30251E"
      : blur
        ? "rgba(250,247,242,0.48)"
        : "#F5EFE6";

  /* Rounded surface geometry */

  const corners = {
    borderRadius: radius,

    borderBottomStartRadius: topOnly ? 0 : radius,

    borderBottomEndRadius: topOnly ? 0 : radius,
  };

  /* Fine optical edge */

  const edge = smoked
    ? "rgba(255,240,220,0.34)"
    : darkGlass
      ? "rgba(232,205,173,0.22)"
      : "rgba(255,255,255,0.80)";

  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,

        style,

        corners,

        {
          overflow: "hidden",
        },
      ]}
    >
      {/* ==========================================
          LAYER 01 — OPTICAL BLUR
      ========================================== */}

      {blur && (
        <BlurView
          intensity={smoked ? 38 : darkGlass ? 58 : 64}
          tint={darkGlass ? "dark" : "light"}
          blurTarget={target ?? undefined}
          blurMethod={
            supportsAndroidBlur ? "dimezisBlurViewSdk31Plus" : undefined
          }
          style={StyleSheet.absoluteFill}
        />
      )}

      {/* ==========================================
          LAYER 02 — CHAMPAGNE TINT
      ========================================== */}

      <View
        style={[
          StyleSheet.absoluteFill,

          {
            backgroundColor: overlay,
          },
        ]}
      />

      {/* ==========================================
          LAYER 03 — GLASS DEPTH
      ========================================== */}

      <LinearGradient
        colors={
          darkGlass
            ? [
                "rgba(220,188,151,0.12)",
                "rgba(255,255,255,0.025)",
                "rgba(16,10,7,0.12)",
              ]
            : [
                "rgba(255,255,255,0.30)",
                "rgba(255,255,255,0.035)",
                "rgba(182,146,105,0.10)",
              ]
        }
        locations={[0, 0.48, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* ==========================================
          LAYER 04 — TOP LIGHT REFLECTION
      ========================================== */}

      <LinearGradient
        colors={
          darkGlass
            ? [
                "rgba(255,244,228,0.22)",
                "rgba(255,244,228,0.06)",
                "rgba(255,244,228,0)",
              ]
            : [
                "rgba(255,255,255,0.76)",
                "rgba(255,255,255,0.22)",
                "rgba(255,255,255,0)",
              ]
        }
        locations={[0, 0.3, 1]}
        style={{
          position: "absolute",

          top: 0,

          start: 0,

          end: 0,

          height: Math.min(30, radius + 8),
        }}
      />

      {/* ==========================================
          LAYER 05 — SUBTLE BOTTOM REFLECTION
      ========================================== */}

      <LinearGradient
        colors={
          darkGlass
            ? ["rgba(195,156,113,0)", "rgba(195,156,113,0.09)"]
            : ["rgba(172,137,98,0)", "rgba(172,137,98,0.10)"]
        }
        style={{
          position: "absolute",

          bottom: 0,

          start: 0,

          end: 0,

          height: 20,
        }}
      />

      {/* ==========================================
          LAYER 06 — PRECISION GLASS EDGE
      ========================================== */}

      <View
        style={[
          StyleSheet.absoluteFill,

          corners,

          {
            borderWidth: 1,

            borderColor: edge,
          },
        ]}
      />

      {/* ==========================================
          LAYER 07 — INNER OPTICAL EDGE
      ========================================== */}

      {radius >= 16 && (
        <View
          style={{
            position: "absolute",

            top: 1,

            start: 1,

            end: 1,

            bottom: 1,

            borderRadius: Math.max(0, radius - 1),

            borderBottomStartRadius: topOnly ? 0 : Math.max(0, radius - 1),

            borderBottomEndRadius: topOnly ? 0 : Math.max(0, radius - 1),

            borderWidth: 0.5,

            borderColor: darkGlass
              ? "rgba(255,255,255,0.045)"
              : "rgba(142,108,75,0.07)",
          }}
        />
      )}
    </View>
  );
}
