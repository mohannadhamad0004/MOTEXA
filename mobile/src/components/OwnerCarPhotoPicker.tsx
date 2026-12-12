import { useState } from "react";
import { ActivityIndicator, Image, View, Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { Text } from "./MotexaVisual";
import { useMechanicTheme, MechanicNote } from "./MechanicUI";
import { OwnerButton } from "./OwnerControls";
import Pressable from "./MotionPressable";
import { WorkshopGlass } from "./design-system/WorkshopGlass";
import OwnerVehiclePhoto from "./OwnerVehiclePhoto";
import type { OwnerVehicle } from "./OwnerTypes";
export default function OwnerCarPhotoPicker({
  vehicle,
  base64,
  removed,
  busy,
  onChange,
  purpose = "vehicle",
  inline = false,
  compact = false,
}: {
  compact?: boolean;
  inline?: boolean;
  purpose?: "vehicle" | "issue";
  vehicle?: OwnerVehicle;
  base64?: string;
  removed: boolean;
  busy: boolean;
  onChange: (photo?: string, remove?: boolean) => void;
}) {
  const m = useMechanicTheme(),
    [error, setError] = useState(""),
    [picking, setPicking] = useState(false);
  async function pick() {
    if (busy || picking) return;
    setError("");
    setPicking(true);
    try {
      if (Platform.OS !== "web") {
        const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          setError(
            m.t(
              "Allow access to photos in device settings, then retry.",
              "اسمح بالوصول للصور من إعدادات الجهاز ثم حاول مجددًا.",
            ),
          );
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        base64: true,
        quality: 0.85,
        allowsEditing: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (
        !asset?.base64 ||
        (asset.fileSize || 0) > 4 * 1024 * 1024 ||
        asset.base64.length > 5592408 ||
        asset.width < 128 ||
        asset.height < 128
      ) {
        setError(
          m.t(
            "Choose a clear JPG, PNG or WebP photo up to 4 MB, at least 128 × 128.",
            "اختَر صورة JPG أو PNG أو WebP واضحة حتى 4 ميغابايت، وبأبعاد 128 × 128 على الأقل.",
          ),
        );
        return;
      }
      onChange(asset.base64, false);
    } catch {
      setError(
        m.t(
          "Could not open the photo picker. Try again.",
          "تعذر فتح اختيار الصور. حاول مجددًا.",
        ),
      );
    } finally {
      setPicking(false);
    }
  }
  const hasPhoto =
    !!base64 ||
    !!((vehicle?.photoUpdatedAt || vehicle?.photoDataUri) && !removed);

  if (purpose === "vehicle" && vehicle) {
    return (
      <View style={{ gap: 16 }}>
        {/* Personal photography studio */}

        {(!compact || hasPhoto) && (
          <View
            style={{
              height: 225,
              borderRadius: 26,
              overflow: "hidden",
              backgroundColor: m.dark ? "#342820" : "#E9DFD0",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: 18,
                width: "78%",
                height: "100%",
                borderTopLeftRadius: 150,
                borderTopRightRadius: 150,
                backgroundColor: m.dark ? "#FFFFFF08" : "#FFFFFF55",
              }}
            />

            {base64 ? (
              <Image
                source={{
                  uri: "data:image/jpeg;base64," + base64,
                }}
                resizeMode="contain"
                style={{
                  width: "100%",
                  height: "100%",
                }}
              />
            ) : (vehicle.photoUpdatedAt || vehicle.photoDataUri) && !removed ? (
              <View style={{ width: "100%" }}>
                <OwnerVehiclePhoto vehicle={vehicle} height={225} />
              </View>
            ) : (
              <View
                style={{
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <Ionicons name="camera-outline" size={48} color={m.bronze} />

                <Text
                  style={{
                    fontSize: 25,
                    fontFamily: m.ar ? undefined : "MotexaCormorant",
                    color: m.ink,
                  }}
                >
                  {m.t("Your personal collection", "معرضك الخاص")}
                </Text>

                <Text
                  style={{
                    fontSize: 11,
                    color: m.muted,
                  }}
                >
                  JPG · PNG · WebP
                </Text>
              </View>
            )}

            <View
              style={{
                position: "absolute",
                top: 14,
                start: 16,
                flexDirection: m.row,
                alignItems: "center",
                gap: 6,
              }}
            >
              <View
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: m.bronze,
                }}
              />

              <Text
                style={{
                  fontSize: 9,
                  letterSpacing: m.ar ? 0 : 1.5,
                  color: m.ink,
                }}
              >
                {hasPhoto
                  ? m.t("YOUR PHOTO", "صورتك")
                  : m.t("PHOTO STUDIO", "استوديو الصور")}
              </Text>
            </View>
          </View>
        )}

        {/* Premium upload action */}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={m.t(
            "Choose vehicle photo",
            "اختيار صورة السيارة",
          )}
          disabled={busy || picking}
          onPress={() => void pick()}
          style={{
            minHeight: 78,
            paddingHorizontal: 17,
            paddingVertical: 14,
            borderRadius: 22,
            backgroundColor: "#A47750",
            flexDirection: m.row,
            alignItems: "center",
            gap: 14,
            opacity: busy || picking ? 0.6 : 1,
          }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 15,
              backgroundColor: "#FFFFFF12",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {picking ? (
              <ActivityIndicator color="#DDB88C" />
            ) : (
              <Ionicons name="images-outline" size={23} color="#DDB88C" />
            )}
          </View>

          <View style={{ flex: 1, gap: 5 }}>
            <Text
              style={{
                color: "#FFF5EB",
                fontSize: 15,
                fontWeight: "600",
                textAlign: m.align,
              }}
            >
              {hasPhoto
                ? m.t("Replace your photo", "استبدال صورتك")
                : m.t("Add your own photo", "أضف صورتك الخاصة")}
            </Text>

            <Text
              style={{
                color: "#D8B68D",
                fontSize: 11,
                textAlign: m.align,
              }}
            >
              {m.t(
                "From your gallery · Up to 4 MB",
                "من معرض الصور · حتى 4 ميغابايت",
              )}
            </Text>
          </View>

          <Ionicons
            name={m.ar ? "arrow-back" : "arrow-forward"}
            size={19}
            color="#DDB88C"
          />
        </Pressable>

        {hasPhoto && (
          <Pressable
            accessibilityRole="button"
            disabled={busy || picking}
            onPress={() => onChange(undefined, true)}
            style={{
              minHeight: 44,
              flexDirection: m.row,
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <Ionicons name="trash-outline" size={17} color={m.muted} />

            <Text style={{ color: m.muted, fontSize: 12 }}>
              {m.t("Remove photo", "إزالة الصورة")}
            </Text>
          </Pressable>
        )}

        <View
          style={{
            flexDirection: m.row,
            justifyContent: "center",
            alignItems: "center",
            gap: 7,
          }}
        >
          <Ionicons name="lock-closed-outline" size={13} color={m.bronze} />

          <Text
            style={{
              fontSize: 11,
              color: m.muted,
            }}
          >
            {m.t("Private to your account", "خاصة بحسابك")}
          </Text>
        </View>

        {!!error && <MechanicNote error>{error}</MechanicNote>}
      </View>
    );
  }

  if (inline && purpose === "issue") {
    const cameraLabel = base64
      ? m.t("Replace issue photo", "استبدال صورة المشكلة")
      : m.t("Attach an issue photo", "إرفاق صورة للمشكلة");
    const disabled = busy || picking;
    return (
      <View style={{ gap: 5 }}>
        <View style={{ flexDirection: m.row, alignItems: "center", gap: 6 }}>
          {!!base64 && (
            <Image
              source={{ uri: "data:image/jpeg;base64," + base64 }}
              resizeMode="cover"
              accessibilityLabel={m.t(
                "Attached issue photo preview",
                "معاينة صورة المشكلة المرفقة",
              )}
              style={{
                width: 46,
                height: 42,
                borderRadius: 8,
                backgroundColor: m.canvas,
              }}
            />
          )}
          <Pressable
            focusVisibleOnly
            accessibilityRole="button"
            accessibilityLabel={cameraLabel}
            accessibilityState={{ disabled, busy: picking }}
            disabled={disabled}
            onPress={() => void pick()}
            style={{
              minHeight: 44,
              minWidth: 44,
              flexDirection: m.row,
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              paddingHorizontal: 9,
            }}
          >
            <WorkshopGlass radius={16} />
            {picking ? (
              <ActivityIndicator color={m.ink} size="small" />
            ) : (
              <Ionicons
                aria-hidden
                name="camera-outline"
                size={19}
                color={m.ink}
              />
            )}
            {!base64 && (
              <Text style={{ fontSize: 11, lineHeight: 15, color: m.ink }}>
                {m.t("Attach photo", "إرفاق صورة")}
              </Text>
            )}
          </Pressable>
          {!!base64 && (
            <Pressable
              focusVisibleOnly
              accessibilityRole="button"
              accessibilityLabel={m.t(
                "Remove issue photo",
                "إزالة صورة المشكلة",
              )}
              disabled={disabled}
              onPress={() => onChange(undefined, true)}
              style={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="close-outline" size={19} color={m.muted} />
            </Pressable>
          )}
        </View>
        {!!error && <MechanicNote error>{error}</MechanicNote>}
      </View>
    );
  }
  return (
    <View style={{ gap: 12, paddingTop: 8 }}>
      <View style={{ flexDirection: m.row, alignItems: "center", gap: 8 }}>
        <Ionicons name="camera-outline" size={21} color={m.bronze} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text
            style={{
              fontSize: 15,
              lineHeight: 25,
              fontWeight: "600",
              color: m.ink,
              textAlign: m.align,
            }}
          >
            {purpose === "issue"
              ? m.t("Photo of the issue", "صورة المشكلة")
              : m.t("A photo of your own car", "صورة سيارتك الحقيقية")}
          </Text>
          <Text
            style={{
              fontSize: 12,
              lineHeight: 22,
              color: m.muted,
              textAlign: m.align,
            }}
          >
            {purpose === "issue"
              ? m.t(
                  "Show the mechanic what you noticed.",
                  "ورّجي الميكانيكي شو لاحظتي.",
                )
              : m.t(
                  "Your photo takes priority over studio illustrations.",
                  "صورتك هي التي تظهر بدل صور الاستوديو.",
                )}
          </Text>
        </View>
      </View>
      {base64 ? (
        <Image
          accessibilityLabel={m.t(
            "Selected car photo preview",
            "معاينة صورة السيارة المختارة",
          )}
          source={{ uri: "data:image/jpeg;base64," + base64 }}
          resizeMode="contain"
          style={{
            width: "100%",
            height: 180,
            borderRadius: 20,
            backgroundColor: m.canvas,
          }}
        />
      ) : vehicle?.photoUpdatedAt && !removed ? (
        <View style={{ borderRadius: 20, overflow: "hidden" }}>
          <OwnerVehiclePhoto vehicle={vehicle} height={180} />
        </View>
      ) : (
        <View
          style={{
            height: 90,
            borderRadius: 20,
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: m.border,
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            backgroundColor: m.canvas,
          }}
        >
          <Ionicons name="images-outline" size={27} color={m.bronze} />
          <Text style={{ fontSize: 11, color: m.muted }}>
            {m.t(
              "JPG · PNG · WebP / up to 4 MB",
              "JPG · PNG · WebP / حتى 4 ميغابايت",
            )}
          </Text>
        </View>
      )}
      <OwnerButton
        secondary
        label={m.t(
          hasPhoto ? "Replace car photo" : "Upload car photo",
          hasPhoto ? "استبدال صورة السيارة" : "رفع صورة السيارة",
        )}
        busy={picking}
        disabled={busy}
        onPress={() => void pick()}
      />
      {hasPhoto && (
        <OwnerButton
          secondary
          label={m.t("Remove car photo", "إزالة صورة السيارة")}
          disabled={busy || picking}
          onPress={() => onChange(undefined, true)}
        />
      )}
      <Text
        style={{
          fontSize: 11,
          lineHeight: 21,
          color: m.muted,
          textAlign: m.align,
        }}
      >
        {purpose === "issue"
          ? m.t(
              "Only you and the chosen mechanic can open the attached photo.",
              "الصورة المرفقة متاحة إلك وللميكانيكي المختار.",
            )
          : m.t(
              "Choose your own vehicle photo. Saved privately to your account.",
              "اختر صورة لسيارتك. تُحفظ بشكل خاص ضمن حسابك.",
            )}
      </Text>
      {!!error && <MechanicNote error>{error}</MechanicNote>}
    </View>
  );
}
