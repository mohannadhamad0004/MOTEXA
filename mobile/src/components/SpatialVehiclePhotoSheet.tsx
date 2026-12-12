import { useState } from "react";
import { View, Modal, Image, ScrollView, Pressable } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useMechanicTheme } from "./MechanicUI";
import { Text } from "./MotexaVisual";
import { Button } from "./design-system";
import OwnerMakeBadge from "./OwnerMakeBadge";
import OwnerCarPhotoPicker from "./OwnerCarPhotoPicker";
import { ownerVehicleArt, ownerFuel } from "./OwnerVehicleCard";
import type { OwnerVehicle, OwnerVehicleInput } from "./OwnerTypes";

type Props = {
  vehicle: OwnerVehicle;
  busy: boolean;
  onClose: () => void;
  onSave: (values: OwnerVehicleInput) => Promise<void>;
};

export default function SpatialVehiclePhotoSheet({
  vehicle,
  busy,
  onClose,
  onSave,
}: Props) {
  const m = useMechanicTheme();
  const [base64, setBase64] = useState<string>();
  const [removed, setRemoved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const image = ownerVehicleArt(vehicle)?.source;
  const changed = Boolean(base64 || removed);
  const locked = busy || saving;

  const fuel = m.t(...(ownerFuel[vehicle.fuel] || ["Unspecified", "غير محدد"]));

  async function save(removeNow = false) {
    if ((!changed && !removeNow) || locked) return;

    setSaving(true);
    setError("");

    try {
      await onSave({
        make: vehicle.make,
        model: vehicle.model,
        year: vehicle.year,
        fuel: vehicle.fuel,
        ...(!removeNow && base64 ? { photoBase64: base64 } : { photoRemove: true }),
      });

      onClose();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : m.t("Unable to save your photo.", "تعذر حفظ الصورة."),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!locked) onClose();
      }}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "flex-end",
          alignItems: "center",
          backgroundColor: "#21170F45",
        }}
      >
        <Pressable
          accessibilityLabel={m.t("Close", "إغلاق")}
          disabled={locked}
          onPress={onClose}
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
          }}
        />

        <View
          style={{
            width: "100%",
            maxWidth: 520,
            maxHeight: "85%",
            borderTopLeftRadius: 38,
            borderTopRightRadius: 38,
            overflow: "hidden",
            borderWidth: 1,
            borderColor: m.dark ? "#B8946D55" : "#FFFFFF",
            backgroundColor: m.dark ? "#2C211B" : "#F8F3EB",
          }}
        >
          <LinearGradient
            pointerEvents="none"
            colors={m.dark ? ["#403128", "#251C17"] : ["#FFFDF8", "#EDE2D2"]}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              right: 0,
            }}
          />

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              padding: 22,
              paddingBottom: 30,
              gap: 16,
            }}
          >
            <View
              style={{
                alignSelf: "center",
                width: 36,
                height: 4,
                borderRadius: 3,
                backgroundColor: m.bronze,
                opacity: 0.45,
              }}
            />

            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text
                style={{
                  color: m.bronze,
                  fontSize: 10,
                  letterSpacing: m.ar ? 0 : 2,
                }}
              >
                {m.t("PERSONAL COLLECTION", "معرضك الخاص")}
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={m.t("Close", "إغلاق")}
                disabled={locked}
                onPress={onClose}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: m.dark ? "#FFFFFF12" : "#E9DFD0",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="close" size={22} color={m.ink} />
              </Pressable>
            </View>

            {/* Selected vehicle identity */}

            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                gap: 12,
              }}
            >
              <OwnerMakeBadge make={vehicle.make} size={42} />

              <View style={{ flex: 1, gap: 4 }}>
                <Text
                  style={{
                    color: m.bronze,
                    fontSize: 11,
                    textAlign: m.align,
                  }}
                >
                  {vehicle.make.toUpperCase()}
                </Text>

                <Text
                  style={{
                    fontSize: 27,
                    lineHeight: 32,
                    color: m.ink,
                    fontFamily: m.ar ? undefined : "MotexaCormorant",
                    textAlign: m.align,
                  }}
                >
                  {vehicle.model}
                </Text>

                <Text
                  style={{
                    fontSize: 11,
                    color: m.muted,
                    textAlign: m.align,
                  }}
                >
                  {vehicle.year} · {fuel}
                </Text>
              </View>

              {!!image && (
                <Image
                  source={image}
                  resizeMode="contain"
                  accessibilityLabel={m.t(
                    "Model reference",
                    "صورة مرجعية للطراز",
                  )}
                  style={{
                    width: 115,
                    height: 76,
                  }}
                />
              )}
            </View>

            <View
              style={{
                height: 1,
                backgroundColor: m.border,
              }}
            />

            <Text
              style={{
                fontSize: 33,
                lineHeight: 39,
                color: m.ink,
                fontFamily: m.ar ? undefined : "MotexaCormorant",
                textAlign: m.align,
              }}
            >
              {m.t("Make it yours.", "أضف لمستك الخاصة")}
            </Text>

            <OwnerCarPhotoPicker
              vehicle={vehicle}
              base64={base64}
              removed={removed}
              busy={locked}
              compact
              onChange={(photo, remove) => {
                if (remove) { void save(true); return; } setBase64(photo);
                setRemoved(!!remove);
                setError("");
              }}
            />

            {!!error && (
              <Text
                style={{
                  color: m.dark ? "#FFB9AB" : "#A33D2B",
                  fontSize: 12,
                }}
              >
                {error}
              </Text>
            )}

            <Button
              tone="copper"
              arrow
              disabled={locked || !changed}
              label={
                saving
                  ? m.t("Saving...", "جارٍ الحفظ...")
                  : m.t("Save vehicle photo", "حفظ صورة السيارة")
              }
              onPress={() => void save()}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
