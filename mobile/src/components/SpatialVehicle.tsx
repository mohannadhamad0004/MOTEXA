import { useRef, useState } from "react";
import {
  ScrollView,
  Image,
  View,
  StyleSheet,
  type ImageSourcePropType,
} from "react-native";

import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { Text, useReducedMotion } from "./MotexaVisual";
import { useMechanicTheme } from "./MechanicUI";
import { WorkshopGlass } from "./design-system/WorkshopGlass";
import { automotiveEditorial as palette } from "./design-system/automotiveEditorial";
import { ownerFuel, ownerVehicleArt } from "./OwnerVehicleCard";
import OwnerVehiclePhoto from "./OwnerVehiclePhoto";
import Pressable from "./MotionPressable";

import type { OwnerVehicle } from "./OwnerTypes";

export const modelImages: Record<string, ImageSourcePropType> = {
  "audi rs7 sportback": require("../../assets/images/owner-audi-photo-cutout-v11.png"),
  "land rover range rover sport": require("../../assets/images/owner-range-photo-cutout-v11.png"),
  "range rover sport": require("../../assets/images/owner-range-photo-cutout-v11.png"),
};

type Props = {
  vehicle: OwnerVehicle;
  vehicles: OwnerVehicle[];
  busy: boolean;
  onChoose: (value: OwnerVehicle) => void;
  onEditPhoto: () => void;
};

export function getModelImage(vehicle: OwnerVehicle) {
  return (
    modelImages[`${vehicle.make} ${vehicle.model}`.trim().toLowerCase()] ||
    modelImages[vehicle.model.trim().toLowerCase()] || ownerVehicleArt(vehicle)?.source
  );
}

export default function SpatialVehicle({
  vehicle,
  vehicles,
  busy,
  onChoose,
  onEditPhoto,
}: Props) {
  const m = useMechanicTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();

  const [width, setWidth] = useState(0);
  const [photoCar, setPhotoCar] = useState("");

  const list = useRef<ScrollView>(null);

  const index = Math.max(
    0,
    vehicles.findIndex((car) => car.id === vehicle.id),
  );

  const total = vehicles.length;
  const orderedVehicles = m.ar ? [...vehicles].reverse() : vehicles;

  const userPhoto = Boolean(vehicle.photoUpdatedAt || vehicle.photoDataUri);
  const referenceImage = getModelImage(vehicle);
  const viewingPersonal = userPhoto && (photoCar !== vehicle.id || !referenceImage);

  const ink = m.dark ? palette.ivory : "#282019";
  const bronze = m.dark ? "#D9B78D" : "#96704E";

  const carHeight = width ? Math.min(360, Math.max(220, width * 0.82)) : 280;

  const offset = (i: number) => width * (m.ar ? total - 1 - i : i);

  const formatNumber = (n: number) => String(n).padStart(2, "0");

  function choose(i: number) {
    const next = vehicles[i];

    if (!next || busy) return;

    onChoose(next);

    list.current?.scrollTo({
      x: offset(i),
      animated: !reduced,
    });
  }

  function selectFromScroll(x: number) {
    if (!width || busy) return;

    const i = Math.round(x / width);
    const next = orderedVehicles[i];

    if (next && next.id !== vehicle.id) {
      onChoose(next);
    }
  }

  return (
    <View
      testID="owner-confirm-vehicle"
      style={[
        styles.root,
        {
          paddingTop: insets.top + 98,
          paddingBottom: insets.bottom + 82,
          backgroundColor: m.dark ? "#211A16" : "#F6F1E9",
        },
      ]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={
          m.dark
            ? ["#211A16", "#352A23", "#211A16"]
            : ["#F9F6F0", "#EDE3D5", "#F8F4ED"]
        }
        locations={[0, 0.58, 1]}
        style={StyleSheet.absoluteFill}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          flexGrow: 1,
          paddingBottom: 16,
        }}
      >
        {/* 01 — Private garage editorial heading */}

        <View style={styles.heading}>
          <View
            style={{
              flexDirection: m.row,
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                gap: 8,
              }}
            >
              <View
                style={{
                  width: 24,
                  height: 1,
                  backgroundColor: bronze,
                }}
              />

              <Text
                style={{
                  color: bronze,
                  fontSize: 10,
                  letterSpacing: m.ar ? 0 : 2.4,
                }}
              >
                {m.t("PRIVATE GARAGE", "مرآبك الخاص")}
              </Text>
            </View>

            <Text
              style={{
                color: bronze,
                fontSize: 12,
                fontVariant: ["tabular-nums"],
              }}
            >
              {formatNumber(index + 1)}
              {" / "}
              {formatNumber(total)}
            </Text>
          </View>

          <Text
            accessibilityRole="header"
            style={{
              fontSize: 13,
              lineHeight: 21,
              color: m.muted,
              textAlign: m.align,
              marginTop: 13,
            }}
          >
            {m.t("Choose the car for this visit", "اختر السيارة لهذه الزيارة")}
          </Text>

          <Text
            style={{
              color: bronze,
              fontSize: 13,
              fontWeight: "600",
              letterSpacing: m.ar ? 0 : 2,
              textAlign: m.align,
              marginTop: 10,
            }}
          >
            {vehicle.make.toUpperCase()}
          </Text>

          <Text
            testID="drive-selected-vehicle"
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={{
              color: ink,
              fontSize: 49,
              lineHeight: 52,
              letterSpacing: m.ar ? 0 : -1.8,
              fontFamily: m.ar ? undefined : "MotexaCormorant",
              textAlign: m.align,
            }}
          >
            {vehicle.model}
          </Text>
        </View>

        {/* 02 — Cinematic automotive showroom */}

        <View
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={[
            styles.showroom,
            {
              height: carHeight + 72,
              backgroundColor: m.dark ? "#35271F" : "#D8C9B7",
            },
          ]}
        >
          <LinearGradient
            pointerEvents="none"
            colors={
              m.dark
                ? ["#201813", "#6A5140", "#2A2019"]
                : ["#D9CDBE", "#F7F1E7", "#BBA58D"]
            }
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />

          {/* Large architectural lighting panel */}

          <View
            pointerEvents="none"
            style={[
              styles.lightPanel,
              {
                backgroundColor: m.dark ? "#D3AF8520" : "#FFFDF580",
                borderColor: m.dark ? "#C8A77B35" : "#FFFFFF90",
              },
            ]}
          />

          {/* Studio floor */}

          <LinearGradient
            pointerEvents="none"
            colors={
              m.dark ? ["#211A1600", "#211A16A0"] : ["#D5C4B000", "#A8917555"]
            }
            style={styles.floor}
          />

          <View
            pointerEvents="none"
            style={[
              styles.horizon,
              {
                backgroundColor: m.dark ? "#D2B48B35" : "#FFFDF080",
              },
            ]}
          />

          {/* Oversized editorial model typography */}

          <View pointerEvents="none" style={styles.backgroundWord}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                fontSize: 100,
                lineHeight: 115,
                fontFamily: "MotexaCormorant",
                color: m.dark ? "#FFFFFF12" : "#FFFFFF85",
                textAlign: "center",
              }}
            >
              {vehicle.make.toUpperCase()}
            </Text>
          </View>

          {/* Model view indicator */}

          <View
            style={{
              position: "absolute",
              top: 18,
              start: 18,
              zIndex: 2,
              flexDirection: m.row,
              alignItems: "center",
              gap: 6,
            }}
          >
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: bronze,
              }}
            />

            <Text
              style={{
                color: ink,
                fontSize: 9,
                letterSpacing: m.ar ? 0 : 1.7,
              }}
            >
              {viewingPersonal
                ? m.t("YOUR PHOTO", "صورتك")
                : referenceImage ? m.t("MODEL REFERENCE", "صورة مرجعية للطراز") : m.t("NO PHOTO", "الصورة غير متاحة")}
            </Text>
          </View>

          {/* Real vehicle image carousel */}

          {!!width && (
            <ScrollView
              ref={list}
              horizontal
              pagingEnabled
              scrollEnabled={!busy}
              showsHorizontalScrollIndicator={false}
              contentOffset={{
                x: offset(index),
                y: 0,
              }}
              onContentSizeChange={() =>
                list.current?.scrollTo({
                  x: offset(index),
                  animated: false,
                })
              }
              onMomentumScrollEnd={(event) =>
                selectFromScroll(event.nativeEvent.contentOffset.x)
              }
              onScrollEndDrag={(event) =>
                selectFromScroll(event.nativeEvent.contentOffset.x)
              }
              style={{
                position: "absolute",
                top: 36,
                left: 0,
                right: 0,
                height: carHeight,
                direction: "ltr",
              }}
            >
              {orderedVehicles.map((item) => {
                const image = getModelImage(item);

                const personalPhoto = Boolean(
                  item.photoUpdatedAt || item.photoDataUri,
                );

                const showPersonal =
                  personalPhoto && (photoCar !== item.id || !image);

                return (
                  <View
                    key={item.id}
                    style={{
                      width,
                      height: carHeight,
                      justifyContent: "center",
                      alignItems: "center",
                    }}
                  >
                    {showPersonal ? (
                      <View
                        style={{
                          width: "94%",
                          borderRadius: 22,
                          overflow: "hidden",
                        }}
                      >
                        <OwnerVehiclePhoto
                          vehicle={item}
                          height={carHeight} showroom
                        />
                      </View>
                    ) : image ? (
                      <>
                        {/* Soft vehicle contact shadow */}

                        <View
                          pointerEvents="none"
                          style={{
                            position: "absolute",
                            width: "64%",
                            height: 12,
                            bottom: carHeight * 0.2,
                            borderRadius: 100,
                            backgroundColor: m.dark ? "#100C0980" : "#39291B35",
                          }}
                        />

                        <Image
                          source={image}
                          resizeMode="contain"
                          accessible
                          accessibilityLabel={item.make + " " + item.model}
                          style={{
                            width: "94%",
                            height: carHeight,
                          }}
                        />
                      </>
                    ) : (
                      <View
                        style={{
                          alignItems: "center",
                          gap: 12,
                        }}
                      >
                        <Ionicons
                          name="car-sport-outline"
                          size={88}
                          color={bronze}
                        />

                        <Text
                          style={{
                            fontSize: 12,
                            color: ink,
                          }}
                        >
                          {m.t("Add your vehicle photo", "أضف صورة سيارتك")}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}

          {/* 03 — Floating champagne glass toolbar */}

          <View pointerEvents="box-none" style={styles.toolbar}>
            <WorkshopGlass radius={28} />

            <CarouselButton
              icon="camera-outline"
              label={m.t("Manage car photo", "إدارة صورة السيارة")}
              ink={ink}
              onPress={onEditPhoto}
              disabled={busy}
            />

            {userPhoto && (
              <CarouselButton
                icon={
                  photoCar !== vehicle.id
                    ? "car-sport-outline"
                    : "image-outline"
                }
                label={
                  photoCar !== vehicle.id
                    ? m.t("Show model view", "عرض الطراز")
                    : m.t("Show my photo", "عرض صورتي")
                }
                ink={ink}
                onPress={() =>
                  setPhotoCar(photoCar === vehicle.id ? "" : vehicle.id)
                }
                disabled={busy}
              />
            )}

            <View
              style={{
                height: 1,
                marginHorizontal: 9,
                backgroundColor: m.border,
              }}
            />

            <CarouselButton
              icon={m.ar ? "chevron-forward" : "chevron-back"}
              label={m.t("Previous car", "السيارة السابقة")}
              ink={ink}
              onPress={() => choose(index - 1)}
              disabled={index === 0 || busy}
            />

            <CarouselButton
              icon={m.ar ? "chevron-back" : "chevron-forward"}
              label={m.t("Next car", "السيارة التالية")}
              ink={ink}
              onPress={() => choose(index + 1)}
              disabled={index >= total - 1 || busy}
            />
          </View>

          {/* Carousel progress */}

          <View
            style={{
              position: "absolute",
              bottom: 33,
              start: 20,
              flexDirection: m.row,
              alignItems: "center",
              gap: 5,
            }}
          >
            {vehicles.map((item, i) => (
              <Pressable
                key={item.id}
                focusVisibleOnly
                accessibilityRole="button"
                accessibilityLabel={item.make + " " + item.model}
                accessibilityState={{
                  selected: i === index,
                }}
                disabled={busy}
                onPress={() => choose(i)}
                style={{
                  minWidth: 26,
                  minHeight: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <View
                  style={{
                    width: i === index ? 25 : 6,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: i === index ? palette.copper : "#947C6260",
                  }}
                />
              </Pressable>
            ))}
          </View>
        </View>

        {/* 04 — Floating vehicle specification console */}

        <View
          style={[
            styles.specification,
            {
              borderColor: m.dark ? "#C6A17B40" : "#FFFFFF90",
            },
          ]}
        >
          <WorkshopGlass radius={28} />

          <View
            style={{
              flexDirection: m.row,
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 17,
            }}
          >
            <Text
              style={{
                fontSize: 10,
                color: bronze,
                letterSpacing: m.ar ? 0 : 1.8,
              }}
            >
              {m.t("VEHICLE SPECIFICATION", "مواصفات السيارة")}
            </Text>

            <Ionicons
              name="checkmark-circle-outline"
              size={20}
              color={bronze}
            />
          </View>

          <View style={{ flexDirection: m.row }}>
            <SpecItem
              icon="calendar-outline"
              label={m.t("Model year", "سنة الصنع")}
              value={String(vehicle.year)}
              ink={ink}
              muted={m.muted}
              accent={bronze}
            />

            <View
              style={{
                width: 1,
                backgroundColor: m.border,
                marginVertical: 4,
              }}
            />

            <SpecItem
              icon="speedometer-outline"
              label={m.t("Fuel type", "نوع الوقود")}
              value={m.t(
                ...(ownerFuel[vehicle.fuel] || ["Unspecified", "غير محدد"]),
              )}
              ink={ink}
              muted={m.muted}
              accent={bronze}
            />
          </View>
        </View>

        {/* 05 — Selected vehicle confirmation */}

        <View
          style={{
            marginHorizontal: 25,
            marginTop: 21,
            flexDirection: m.row,
            alignItems: "center",
            gap: 12,
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: m.dark ? "#C6A17B20" : "#E7D9C7",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons
              name="shield-checkmark-outline"
              size={20}
              color={bronze}
            />
          </View>

          <View style={{ flex: 1, gap: 4 }}>
            <Text
              style={{
                color: ink,
                fontSize: 14,
                fontWeight: "600",
                textAlign: m.align,
              }}
            >
              {m.t("Your selected vehicle", "سيارتك المختارة")}
            </Text>

            <Text
              style={{
                color: m.muted,
                fontSize: 11,
                lineHeight: 17,
                textAlign: m.align,
              }}
            >
              {m.t(
                "Vehicle details will be shared with your workshop request.",
                "سيتم إرفاق تفاصيل السيارة بطلب الورشة.",
              )}
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function SpecItem({
  icon,
  label,
  value,
  ink,
  muted,
  accent,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  ink: string;
  muted: string;
  accent: string;
}) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 8,
      }}
    >
      <Ionicons name={icon} size={21} color={accent} />

      <Text
        style={{
          fontSize: 11,
          color: muted,
        }}
      >
        {label}
      </Text>

      <Text
        numberOfLines={2}
        style={{
          fontSize: 19,
          lineHeight: 24,
          color: ink,
          fontWeight: "600",
          textAlign: "center",
        }}
      >
        {value}
      </Text>
    </View>
  );
}

function CarouselButton({
  icon,
  label,
  ink,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  ink: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      focusVisibleOnly
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={{
        height: 44,
        width: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.3 : 1,
      }}
    >
      <Ionicons name={icon} size={21} color={ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },

  heading: {
    paddingHorizontal: 25,
    paddingBottom: 19,
    gap: 3,
  },

  showroom: {
    marginHorizontal: 12,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    borderBottomLeftRadius: 65,
    borderBottomRightRadius: 34,
    overflow: "hidden",
    position: "relative",
  },

  lightPanel: {
    position: "absolute",
    top: "7%",
    left: "13%",
    right: "13%",
    height: "65%",
    borderTopLeftRadius: 150,
    borderTopRightRadius: 150,
    borderWidth: 1,
  },

  floor: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "35%",
  },

  horizon: {
    position: "absolute",
    top: "66%",
    left: 0,
    right: 0,
    height: 1,
  },

  backgroundWord: {
    position: "absolute",
    top: 28,
    left: 12,
    right: 12,
  },

  toolbar: {
    position: "absolute",
    bottom: 40,
    end: 10,
    borderRadius: 28,
    padding: 4,
    gap: 2,
    zIndex: 5,
  },

  specification: {
    marginHorizontal: 25,
    marginTop: -22,
    borderRadius: 28,
    padding: 20,
    borderWidth: 1,
    zIndex: 6,
    shadowColor: "#392719",
    shadowOpacity: 0.09,
    shadowRadius: 18,
    shadowOffset: {
      width: 0,
      height: 8,
    },
  },
});

