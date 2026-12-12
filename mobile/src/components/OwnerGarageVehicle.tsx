import {WorkshopGlass} from './design-system/WorkshopGlass';
import { View, Image } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Text } from "./MotexaVisual";
import { useMechanicTheme } from "./MechanicUI";
import { ownerFuel, ownerVehicleArt } from "./OwnerVehicleCard";
import { ownerReferencePhotography } from "./OwnerReferencePhotography";
import OwnerMakeBadge from "./OwnerMakeBadge";
import OwnerVehiclePhoto from "./OwnerVehiclePhoto";
import Pressable from "./MotionPressable";
import type { OwnerVehicle } from "./OwnerTypes";

type Props = {
  compact?: boolean;
  vehicle: OwnerVehicle;
  requestCount?: number;
  onSelect?: () => void;
  onDetails: () => void;
  disabled?: boolean;
};

export default function OwnerGarageVehicle({
  vehicle: v,
  compact = true,
  onSelect,
  onDetails,
  disabled,
  requestCount = 0,
}: Props) {
  const m = useMechanicTheme();

  const reference = ownerReferencePhotography(v);
  const art = reference || ownerVehicleArt(v);
  const photo = !!(v.photoUpdatedAt || v.photoDataUri);

  const active = !!v.isActive;
  const fuel = m.t(...(ownerFuel[v.fuel] || ["Vehicle", "مركبة"]));

  const accent = m.dark ? "#D2AB80" : "#92643E";
  const line = m.dark ? "#493B30" : "#DFD0BD";

  return (
    <View
      style={{
        flex: 1,
        borderRadius: 22,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: active ? accent : line,
        opacity: disabled ? 0.65 : 1,
      }}
    >
      <WorkshopGlass radius={22}/>

      <Pressable
        focusVisibleOnly
        accessibilityRole="button"
        accessibilityLabel={m.t("Open vehicle details", "فتح تفاصيل السيارة")}
        onPress={onDetails}
        disabled={disabled}
        style={{
          height: compact ? 138 : 232,
          overflow: "hidden",
          position: "relative",
        }}
      >
        <LinearGradient
          colors={m.dark ? ["#302720", "#181410"] : ["#FCF8F0", "#E4D6C2"]}
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
          }}
        />

        {/* Editorial background typography */}

        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            position: "absolute",
            top: compact ? 53 : 75,
            left: 8,
            right: 8,
            fontSize: compact ? 30 : 58,
            fontWeight: "300",
            letterSpacing: 2,
            textAlign: "center",
            color: m.dark ? "#FFFFFF0C" : "#74513116",
          }}
        >
          {v.make.toUpperCase()}
        </Text>

        {/* Studio floor */}

        <View
          style={{
            position: "absolute",
            bottom: 18,
            left: "15%",
            right: "15%",
            height: 0,
            borderRadius: 100,
            backgroundColor: m.dark ? "#00000025" : "#5B402018",
          }}
        />

        {/* Vehicle photograph */}

        <View
          style={{
            position: "absolute",
            top: 37,
            bottom: 12,
            left: 5,
            right: 5,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {photo ? (
            <OwnerVehiclePhoto
              key={v.id + "-" + v.photoUpdatedAt}
              vehicle={v}
              height={compact ? 108 : 185}
              showroom
            />
          ) : art ? (
            <Image
              source={art.source}
              resizeMode="contain"
              style={{
                width: "100%",
                height: "100%",
              }}
            />
          ) : (
            <OwnerMakeBadge make={v.make} size={compact ? 55 : 78} />
          )}
        </View>

        {/* Brand and status */}

        <View
          style={{
            position: "absolute",
            top: 11,
            left: 11,
            right: 11,
            flexDirection: m.row,
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <OwnerMakeBadge make={v.make} size={30} />

          {active ? (
            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                gap: 5,
                paddingHorizontal: 9,
                paddingVertical: 6,
                borderRadius: 20,
                backgroundColor: "#38291F",
              }}
            >
              <Ionicons name="checkmark-circle" size={12} color="#E6C39A" />
              <Text
                style={{
                  fontSize: 9,
                  color: "#F7E8D6",
                  letterSpacing: m.ar ? 0 : 0.7,
                }}
              >
                {m.t("ACTIVE", "نشطة")}
              </Text>
            </View>
          ) : (
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: m.dark ? "#FFFFFF0D" : "#FFFFFF88",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons
                name={m.ar ? "arrow-back" : "arrow-forward"}
                size={15}
                color={accent}
              />
            </View>
          )}
        </View>
      </Pressable>

      {/* VEHICLE PASSPORT */}

      <View
        style={{
          flex: 1,
          padding: 10,
          gap: 7,
        }}
      >
        <View style={{ gap: 4 }}>
          <Text
            numberOfLines={1}
            style={{
              color: accent,
              fontSize: 9,
              letterSpacing: 1.4,
              textAlign: m.align,
              fontWeight: "500",
            }}
          >
            {v.make.toUpperCase()}
          </Text>

          <Text
            numberOfLines={2}
            style={{
              fontSize: compact ? 21 : 32,
              lineHeight: compact ? 24 : 33,
              fontWeight: "500",
              color: m.ink,
              textAlign: m.align,
              minHeight: compact ? 24 : 33,
            }}
          >
            {v.model}
          </Text>
        </View>

        {/* Structured specifications */}

        <View
          style={{
            flexDirection: m.row,
            borderRadius: 12,
            backgroundColor: m.dark ? "#FFFFFF06" : "#EFE5D780",
            padding: 9,
            gap: 7,
          }}
        >
          <View style={{ flex: 1, gap: 5 }}>
            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                gap: 4,
              }}
            >
              <Ionicons name="calendar-outline" size={12} color={accent} />
              <Text style={{ fontSize: 10, color: m.muted }}>
                {m.t("Year", "السنة")}
              </Text>
            </View>

            <Text
              style={{
                fontSize: 14,
                color: m.ink,
                fontWeight: "600",
                textAlign: m.align,
              }}
            >
              {v.year}
            </Text>
          </View>

          <View
            style={{
              width: 1,
              backgroundColor: line,
            }}
          />

          <View style={{ flex: 1, gap: 5 }}>
            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                gap: 4,
              }}
            >
              <Ionicons name="flash-outline" size={12} color={accent} />
              <Text style={{ fontSize: 10, color: m.muted }}>
                {m.t("Fuel", "الوقود")}
              </Text>
            </View>

            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                fontSize: 14,
                color: m.ink,
                fontWeight: "600",
                textAlign: m.align,
              }}
            >
              {fuel}
            </Text>
          </View>
        </View>

        {/* Service history */}

        <View
          style={{
            flexDirection: m.row,
            alignItems: "center",
            gap: 6,
          }}
        >
          <Ionicons name="document-text-outline" size={14} color={accent} />

          <Text
            style={{
              flex: 1,
              fontSize: 11,
              color: m.muted,
              textAlign: m.align,
            }}
          >
            {m.t("Service requests", "طلبات الخدمة")}
          </Text>

          <Text
            style={{
              fontSize: 13,
              color: m.ink,
              fontWeight: "600",
            }}
          >
            {String(requestCount).padStart(2, "0")}
          </Text>
        </View>

        {/* Primary action */}

        <Pressable
          focusVisibleOnly
          accessibilityRole="button"
          onPress={active || !onSelect ? onDetails : onSelect}
          disabled={disabled}
          style={{
            minHeight: 44,
            borderRadius: 12,
            paddingHorizontal: 9,
            backgroundColor: active
              ? "#38291F"
              : m.dark
                ? "#33271E"
                : "#EEE0CD",
            flexDirection: m.row,
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "600",
              color: active ? "#FFF5E7" : m.ink,
              flexShrink: 1,
              textAlign: "center",
            }}
          >
            {active || !onSelect
              ? m.t("View vehicle", "عرض السيارة")
              : m.t("Select vehicle", "اختيار السيارة")}
          </Text>

          <Ionicons
            name={
              active || !onSelect
                ? m.ar
                  ? "arrow-back"
                  : "arrow-forward"
                : "checkmark-circle-outline"
            }
            size={14}
            color={active ? "#E6C39A" : accent}
          />
        </Pressable>

        {!active && !!onSelect && (
          <Pressable
            accessibilityRole="button"
            onPress={onDetails}
            disabled={disabled}
            style={{
              minHeight: 44,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text
              style={{
                fontSize: 11,
                color: accent,
                textDecorationLine: "underline",
              }}
            >
              {m.t("Vehicle details", "تفاصيل السيارة")}
            </Text>
          </Pressable>
        )}

        {/* Preserve photo attribution */}

        {!photo && art && (
          <Text
            style={{
              fontSize: 9,
              lineHeight: 13,
              color: m.muted,
              textAlign: m.align,
            }}
          >
            {reference
              ? m.t("Reference photo", "صورة مرجعية") + " · " + reference.credit
              : m.t("Studio illustration", "صورة استوديو توضيحية")}
          </Text>
        )}
      </View>
    </View>
  );
}
