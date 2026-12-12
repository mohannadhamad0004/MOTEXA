import { useState } from "react";
import { View, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { automotiveEditorial as palette } from "./design-system/automotiveEditorial";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { Button, GlassPanel } from "./design-system";
import { Text, useReducedMotion } from "./MotexaVisual";
import { MechanicNote, useMechanicTheme } from "./MechanicUI";
import { OwnerBookingRail } from "./OwnerDesign";
import OwnerCarPhotoPicker from "./OwnerCarPhotoPicker";
import OwnerMakeBadge from "./OwnerMakeBadge";
import OwnerVehiclePhoto from "./OwnerVehiclePhoto";
import { ownerFuel } from "./OwnerVehicleCard";
import Pressable from "./MotionPressable";
import {
  vehicleName,
  type OwnerVehicle,
  type OwnerVehicleInput,
} from "./OwnerTypes";

type Props = {
  vehicle: OwnerVehicle;
  vehicles: OwnerVehicle[];
  busy: boolean;
  onChoose: (vehicle: OwnerVehicle) => void;
  onEditPhoto: () => void;
};

export default function OwnerServiceVehicle({
  vehicle,
  vehicles,
  busy,
  onChoose,
  onEditPhoto,
}: Props) {
  const m = useMechanicTheme();
  const reduced = useReducedMotion();
  const [showAll, setShowAll] = useState(false);
  const hasPhoto = !!(vehicle.photoUpdatedAt || vehicle.photoDataUri);
  const alternatives = vehicles.filter((car) => car.id !== vehicle.id);
  const fuel = (car: OwnerVehicle) =>
    m.t(...(ownerFuel[car.fuel] || ["Unspecified", "غير محدد"]));

  return (
    <View testID="owner-confirm-vehicle" style={{ gap: 14, paddingBottom: 8 }}>
      <OwnerBookingRail step={2} />
      <View style={{ gap: 3 }}>
        <Text
          accessibilityRole="header"
          style={{
            fontSize: 33,
            lineHeight: 39,
            fontFamily: m.ar ? undefined : palette.serif,
            fontWeight: "600",
            color: m.ink,
            textAlign: m.align,
          }}
        >
          {m.t("Confirm your car", "أكّد سيارتك")}
        </Text>
        <Text
          style={{
            fontSize: 13,
            lineHeight: 21,
            color: m.muted,
            textAlign: m.align,
          }}
        >
          {m.t(
            "Choose which saved car this visit is for.",
            "اختَر السيارة المحفوظة اللي بدك تطلب الخدمة إلها.",
          )}
        </Text>
      </View>

      <GlassPanel
        padding={0}
        style={{ gap: 0, borderRadius: 24, borderColor: m.bronze }}
      >
        <LinearGradient
          pointerEvents="none"
          colors={
            m.dark
              ? ["#2C2019", "#513625", "#302019"]
              : [palette.ivory, palette.champagne, palette.ivory]
          }
          locations={[0, 0.65, 1]}
          start={{ x: 0, y: 1 }}
          end={{ x: 1, y: 0 }}
          style={{ position: "absolute", inset: 0 }}
        />
        <View
          pointerEvents="none"
          style={{ position: "absolute", inset: 0, overflow: "hidden" }}
        >
          {[0, 1, 2].map((line) => (
            <View
              key={line}
              style={{
                position: "absolute",
                width: 310,
                height: 1,
                top: 18 + line * 10,
                right: m.ar ? undefined : -76,
                left: m.ar ? -76 : undefined,
                transform: [{ rotate: m.ar ? "36deg" : "-36deg" }],
                backgroundColor: m.dark ? "#F2C49529" : "#7B4B2834",
              }}
            />
          ))}
        </View>
        <View style={{ padding: 16, gap: 12 }}>
          <View
            style={{
              flexDirection: m.row,
              alignItems: "center",
              gap: 5,
              alignSelf: m.ar ? "flex-end" : "flex-start",
              borderRadius: 8,
              backgroundColor: m.dark ? "#38291E" : "#FFF6E6",
              paddingHorizontal: 8,
              paddingVertical: 2,
            }}
          >
            <Ionicons
              aria-hidden
              name="checkmark-circle"
              size={14}
              color={m.bronze}
            />
            <Text
              style={{
                fontSize: 11,
                lineHeight: 19,
                fontWeight: "700",
                color: m.ink,
              }}
            >
              {m.t("Selected for this request", "المختارة للطلب")}
            </Text>
          </View>
          <Animated.View
            key={vehicle.id}
            entering={
              reduced
                ? undefined
                : FadeIn.duration(220).reduceMotion(ReduceMotion.System)
            }
            style={{ flexDirection: m.row, alignItems: "center", gap: 12 }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={{
                  fontSize: 12,
                  lineHeight: 20,
                  fontWeight: "600",
                  color: m.muted,
                  textAlign: m.align,
                }}
              >
                {vehicle.make}
              </Text>
              <Text
                accessibilityRole="header"
                accessibilityLabel={vehicle.make + " " + vehicle.model}
                testID="drive-selected-vehicle"
                style={{
                  fontSize: 26,
                  lineHeight: 32,
                  fontWeight: "700",
                  color: m.ink,
                  textAlign: m.align,
                }}
              >
                {vehicle.model}
              </Text>
            </View>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: m.dark ? "#E2AC774A" : "#85502340",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: m.dark ? "#271B1566" : "#FFF6E475",
              }}
            >
              <OwnerMakeBadge make={vehicle.make} size={38} />
            </View>
          </Animated.View>
          {hasPhoto && (
            <View style={{ borderRadius: 13, overflow: "hidden" }}>
              <OwnerVehiclePhoto
                key={vehicle.id + ":" + vehicle.photoUpdatedAt}
                vehicle={vehicle}
                height={145}
              />
            </View>
          )}
        </View>
        <View
          style={{
            position: "relative",
            backgroundColor: m.dark ? "#211812E8" : "#FFF8EEEB",
          }}
        >
          <View
            style={{
              borderTopWidth: 1,
              borderStyle: "dashed",
              borderColor: m.border,
            }}
          />
          <View
            style={{
              flexDirection: m.row,
              paddingHorizontal: 16,
              paddingVertical: 10,
              gap: 12,
            }}
          >
            {(
              [
                {
                  label: m.t("Model year", "سنة الصنع"),
                  value: String(vehicle.year),
                  icon: "calendar-outline",
                },
                {
                  label: m.t("Fuel", "الوقود"),
                  value: fuel(vehicle),
                  icon: "speedometer-outline",
                },
              ] as const
            ).map((field) => (
              <View
                key={field.label}
                style={{
                  flex: 1,
                  minWidth: 0,
                  flexDirection: m.row,
                  alignItems: "center",
                  gap: 7,
                }}
              >
                <Ionicons
                  aria-hidden
                  name={field.icon}
                  size={17}
                  color={m.bronze}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      fontSize: 10,
                      lineHeight: 16,
                      color: m.muted,
                      textAlign: m.align,
                    }}
                  >
                    {field.label}
                  </Text>
                  <Text
                    style={{
                      fontSize: 13,
                      lineHeight: 19,
                      fontWeight: "700",
                      color: m.ink,
                      textAlign: m.align,
                    }}
                  >
                    {field.value}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
        <Pressable
          focusVisibleOnly
          accessibilityRole="button"
          testID="drive-car-photo"
          disabled={busy}
          accessibilityLabel={m.t("Your car and its photo", "سيارتك وصورتها")}
          onPress={onEditPhoto}
          style={({ pressed }) => ({
            minHeight: 46,
            paddingHorizontal: 15,
            flexDirection: m.row,
            alignItems: "center",
            gap: 8,
            borderTopWidth: 1,
            borderColor: m.border,
            backgroundColor: pressed ? m.soft : "transparent",
          })}
        >
          <Ionicons
            aria-hidden
            name="camera-outline"
            size={17}
            color={m.bronze}
          />
          <Text
            style={{
              flex: 1,
              fontSize: 12,
              lineHeight: 21,
              fontWeight: "600",
              color: m.ink,
              textAlign: m.align,
            }}
          >
            {hasPhoto
              ? m.t("Manage your photo", "إدارة صورتك")
              : m.t("Add your own photo", "إضافة صورتك للسيارة")}
          </Text>
          {!hasPhoto && (
            <Text style={{ fontSize: 11, color: m.muted }}>
              {m.t("Optional", "اختياري")}
            </Text>
          )}
          <Ionicons
            aria-hidden
            name={m.ar ? "chevron-back" : "chevron-forward"}
            size={15}
            color={m.bronze}
          />
        </Pressable>
      </GlassPanel>

      {!!alternatives.length && (
        <View style={{ gap: 8 }}>
          <View
            style={{
              flexDirection: m.row,
              alignItems: "center",
              gap: 8,
              justifyContent: "space-between",
            }}
          >
            <Text
              accessibilityRole="header"
              style={{
                flex: 1,
                fontSize: 15,
                lineHeight: 24,
                fontWeight: "700",
                color: m.ink,
                textAlign: m.align,
              }}
            >
              {m.t("Other saved cars", "سياراتك الثانية")}
            </Text>
            {alternatives.length > 2 && (
              <Pressable
                testID="drive-change-vehicle"
                focusVisibleOnly
                accessibilityRole="button"
                accessibilityState={{ expanded: showAll }}
                onPress={() => setShowAll((value) => !value)}
                disabled={busy}
                style={{
                  minHeight: 44,
                  flexDirection: m.row,
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <Text
                  style={{
                    fontSize: 11,
                    lineHeight: 17,
                    fontWeight: "700",
                    color: m.bronze,
                  }}
                >
                  {showAll
                    ? m.t("Show fewer", "عرض أقل")
                    : m.t("View all", "عرض الكل")}
                </Text>
                <Ionicons
                  aria-hidden
                  name={showAll ? "chevron-up" : "chevron-down"}
                  size={13}
                  color={m.bronze}
                />
              </Pressable>
            )}
          </View>
          <View
            style={{
              flexDirection: m.row,
              flexWrap: "wrap",
              columnGap: 8,
              rowGap: 8,
            }}
          >
            {(showAll ? alternatives : alternatives.slice(0, 2)).map((car) => (
              <Pressable
                key={car.id}
                focusVisibleOnly
                accessibilityRole="button"
                accessibilityLabel={vehicleName(car)}
                disabled={busy}
                onPress={() => onChoose(car)}
                style={({ pressed }) => ({
                  width: "48.5%",
                  flexGrow: 1,
                  maxWidth: "50%",
                  minHeight: 105,
                  padding: 10,
                  gap: 5,
                  overflow: "hidden",
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: m.border,
                  backgroundColor: pressed ? m.soft : m.surface,
                })}
              >
                <LinearGradient
                  pointerEvents="none"
                  colors={
                    m.dark ? ["#35251C", "#241A15"] : ["#FBF3E8", "#F4E2CA"]
                  }
                  style={{ position: "absolute", inset: 0 }}
                />
                <View
                  style={{
                    flexDirection: m.row,
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <OwnerMakeBadge make={car.make} size={31} />
                  <Ionicons
                    aria-hidden
                    name={m.ar ? "arrow-back-outline" : "arrow-forward-outline"}
                    size={15}
                    color={m.bronze}
                  />
                </View>
                <View style={{ gap: 2 }}>
                  <Text
                    style={{
                      fontSize: 12,
                      lineHeight: 17,
                      fontWeight: "700",
                      color: m.ink,
                      textAlign: m.align,
                    }}
                  >
                    {car.make + " " + car.model}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11,
                      lineHeight: 17,
                      color: m.muted,
                      textAlign: m.align,
                    }}
                  >
                    {car.year + " · " + fuel(car)}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

export function OwnerServiceVehicleCTA({
  busy,
  onConfirm,
}: {
  busy: boolean;
  onConfirm: () => void;
}) {
  const m = useMechanicTheme();
  const label = m.t(
    "Confirm car and find mechanics",
    "تأكيد السيارة واختيار ميكانيكي",
  );
  return (
    <Button
      tone="copper"
      arrow
      label={label}
      disabled={busy}
      onPress={onConfirm}
    />
  );
}

export function OwnerServiceVehiclePhoto({
  vehicle,
  busy,
  onSave,
  onBack,
}: {
  vehicle: OwnerVehicle;
  busy: boolean;
  onSave: (values: OwnerVehicleInput) => Promise<void>;
  onBack: () => void;
}) {
  const m = useMechanicTheme();
  const [base64, setBase64] = useState<string>();
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState("");

  const changed = Boolean(base64 || removed);

  async function save() {
    if (busy || !changed) return;

    setError("");

    try {
      await onSave({
        make: vehicle.make,
        model: vehicle.model,
        year: vehicle.year,
        fuel: vehicle.fuel,
        ...(base64 ? { photoBase64: base64 } : { photoRemove: true }),
      });
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : m.t(
              "Could not save the photo. Try again.",
              "تعذّر حفظ الصورة. حاول مجددًا.",
            ),
      );
    }
  }

  return (
    <ScrollView
      testID="owner-service-photo"
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingHorizontal: 24,
        paddingTop: 22,
        paddingBottom: 30,
        gap: 20,
      }}
    >
      {/* Editorial heading */}

      <View style={{ gap: 8 }}>
        <View
          style={{
            flexDirection: m.row,
            alignItems: "center",
            gap: 10,
          }}
        >
          <View
            style={{
              width: 24,
              height: 1,
              backgroundColor: m.bronze,
            }}
          />

          <Text
            style={{
              fontSize: 10,
              letterSpacing: m.ar ? 0 : 1.8,
              fontWeight: "600",
              color: m.bronze,
            }}
          >
            {m.t("YOUR VEHICLE", "سيارتك")}
          </Text>
        </View>

        <Text
          accessibilityRole="header"
          style={{
            fontSize: 39,
            lineHeight: 46,
            fontFamily: m.ar ? undefined : "MotexaCormorant",
            color: m.ink,
            textAlign: m.align,
          }}
        >
          {m.t("Make it yours.", "أضف لمستك الخاصة")}
        </Text>

        <Text
          style={{
            fontSize: 13,
            lineHeight: 21,
            color: m.muted,
            textAlign: m.align,
          }}
        >
          {m.t(
            "Personalize your vehicle with your own photo.",
            "أضف صورة سيارتك الخاصة.",
          )}
        </Text>
      </View>

      {/* Vehicle identity */}

      <View
        style={{
          flexDirection: m.row,
          alignItems: "center",
          gap: 14,
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderColor: m.border,
        }}
      >
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 18,
            backgroundColor: m.dark ? "#352920" : "#EDE4D7",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <OwnerMakeBadge make={vehicle.make} size={36} />
        </View>

        <View style={{ flex: 1, gap: 3 }}>
          <Text
            style={{
              fontSize: 11,
              color: m.muted,
              textAlign: m.align,
            }}
          >
            {vehicle.make}
          </Text>

          <Text
            style={{
              fontSize: 23,
              lineHeight: 29,
              fontWeight: "600",
              color: m.ink,
              textAlign: m.align,
            }}
          >
            {vehicle.model}
          </Text>
        </View>

        <Text
          style={{
            fontSize: 12,
            color: m.bronze,
          }}
        >
          {vehicle.year}
        </Text>
      </View>

      <View style={{ gap: 12 }}><OwnerCarPhotoPicker
          vehicle={vehicle}
          base64={base64}
          removed={removed}
          busy={busy}
          onChange={(photo, remove) => {
            setBase64(photo);
            setRemoved(!!remove);
            setError("");
          }}
        /></View>

      {changed && (
        <View
          style={{
            flexDirection: m.row,
            alignItems: "center",
            gap: 8,
          }}
        >
          <Ionicons
            name="checkmark-circle-outline"
            size={19}
            color={m.bronze}
          />

          <Text
            style={{
              flex: 1,
              fontSize: 12,
              color: m.muted,
              textAlign: m.align,
            }}
          >
            {m.t("Ready to save your changes.", "التغييرات جاهزة للحفظ.")}
          </Text>
        </View>
      )}

      {!!error && <MechanicNote error>{error}</MechanicNote>}

      {/* Actions */}

      <View style={{ gap: 10 }}>
        <Button
          tone="copper"
          arrow
          label={
            busy
              ? m.t("Saving...", "جارٍ الحفظ...")
              : m.t("Save vehicle photo", "حفظ صورة السيارة")
          }
          disabled={busy || !changed}
          onPress={() => void save()}
        />

        <Pressable
          accessibilityRole="button"
          onPress={onBack}
          disabled={busy}
          style={{
            minHeight: 44,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              fontSize: 13,
              fontWeight: "500",
              color: m.muted,
            }}
          >
            {m.t("Back to your vehicle", "العودة إلى سيارتك")}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
