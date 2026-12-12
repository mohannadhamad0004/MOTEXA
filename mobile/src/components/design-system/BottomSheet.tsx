import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";

import { Platform, View } from "react-native";

import GorhomSheet, {
  type BottomSheetBackgroundProps,
} from "@gorhom/bottom-sheet";

import { ReduceMotion } from "react-native-reanimated";

import { useMechanicTheme } from "../MechanicUI";

import { useReducedMotion } from "../MotexaVisual";

import Pressable from "../MotionPressable";

import { WorkshopGlass } from "./WorkshopGlass";

import { workshopGlassInk } from "./workshop-glass";

/* ==================================================
   MOTEXA — FLOATING NAVIGATION DOCK
================================================== */

export type SheetSnap = "peek" | "half" | "full";

const order: SheetSnap[] = ["peek", "half", "full"];

const SHEET_RADIUS = 36;

/* ==================================================
   CHAMPAGNE GLASS BACKGROUND
================================================== */

function Background({ style }: BottomSheetBackgroundProps) {
  const { dark } = useMechanicTheme();

  return (
    <View
      pointerEvents="none"
      style={[
        style,

        {
          borderTopLeftRadius: SHEET_RADIUS,

          borderTopRightRadius: SHEET_RADIUS,

          backgroundColor: dark
            ? "rgba(35,26,20,0.18)"
            : "rgba(250,246,239,0.18)",

          shadowColor: "#211A16",

          shadowOffset: {
            width: 0,
            height: -10,
          },

          shadowOpacity: dark ? 0.28 : 0.16,

          shadowRadius: 24,

          elevation: Platform.OS === "android" ? 12 : 0,
        },
      ]}
    >
      <WorkshopGlass radius={SHEET_RADIUS} topOnly />

      {/* Precision top reflection */}

      <View
        style={{
          position: "absolute",

          top: 0,

          start: 34,

          end: 34,

          height: 1,

          backgroundColor: dark
            ? "rgba(255,235,209,0.24)"
            : "rgba(255,255,255,0.92)",
        }}
      />
    </View>
  );
}

/* ==================================================
   BOTTOM SHEET PROPERTIES
================================================== */

type BottomSheetProps = {
  snap: SheetSnap;

  onSnap: (v: SheetSnap) => void;

  children: ReactNode;

  heights: [number, number, number];

  handleLabel?: string;
};

/* ==================================================
   SPATIAL BOTTOM SHEET
================================================== */

export function BottomSheet({
  snap,

  onSnap,

  children,

  heights,

  handleLabel,
}: BottomSheetProps) {
  const m = useMechanicTheme();

  const reduced = useReducedMotion();

  const ref = useRef<GorhomSheet>(null);

  const [peek, half, full] = heights;

  const targets = useMemo(
    () => [peek, half, full],

    [peek, half, full],
  );

  const index = order.indexOf(snap);

  const glassInk = workshopGlassInk(m.dark);

  /* Synchronize controlled sheet state */

  useEffect(() => {
    ref.current?.snapToIndex(index);
  }, [index]);

  /* ==================================================
     SCULPTED INTERACTIVE HANDLE
  ================================================== */

  const Handle = useCallback(() => {
    const expanded = snap !== "peek";

    const label =
      handleLabel ||
      (snap === "peek"
        ? m.t("Expand details", "توسيع التفاصيل")
        : snap === "half"
          ? m.t("Show all details", "عرض كامل التفاصيل")
          : m.t("Collapse details", "طي التفاصيل"));

    return (
      <Pressable
        accessibilityRole="button"
        focusVisibleOnly
        accessibilityLabel={label}
        accessibilityState={{
          expanded,
        }}
        onPress={() => {
          const nextIndex = (index + 1) % order.length;

          ref.current?.snapToIndex(nextIndex);
        }}
        style={{
          height: 30,

          alignItems: "center",

          justifyContent: "flex-start",

          paddingTop: 10,
        }}
      >
        {/* Floating metallic handle */}

        <View
          aria-hidden
          style={{
            width: 54,

            height: 5,

            borderRadius: 3,

            backgroundColor: m.dark ? "#C8A985" : "#A68B70",

            opacity: expanded ? 0.72 : 0.52,

            shadowColor: "#FFFFFF",

            shadowOffset: {
              width: 0,
              height: 1,
            },

            shadowOpacity: m.dark ? 0.08 : 0.65,

            shadowRadius: 1,
          }}
        />

        {/* Fine inner highlight */}

        <View
          aria-hidden
          style={{
            position: "absolute",

            top: 10,

            width: 40,

            height: 1,

            borderRadius: 1,

            backgroundColor: m.dark ? "#EAD4B8" : "#FFF8ED",

            opacity: 0.45,
          }}
        />
      </Pressable>
    );
  }, [handleLabel, index, m, snap]);

  /* ==================================================
     NATIVE GESTURE SHEET
  ================================================== */

  return (
    <GorhomSheet
      ref={ref}
      index={index}
      snapPoints={targets}
      enableDynamicSizing={false}
      animateOnMount={false}
      enablePanDownToClose={false}
      overrideReduceMotion={reduced ? ReduceMotion.Always : ReduceMotion.System}
      onChange={(next) => {
        if (order[next] && next !== index) {
          onSnap(order[next]);
        }
      }}
      backgroundComponent={Background}
      handleComponent={Handle}
    >
      {/* Preserve existing automated test marker */}

      <View
        testID={"workshop-sheet-" + snap}
        pointerEvents="none"
        style={{
          position: "absolute",

          top: 0,

          bottom: 0,

          start: 0,

          end: 0,

          borderColor: glassInk.ink,
        }}
      />

      {children}
    </GorhomSheet>
  );
}
