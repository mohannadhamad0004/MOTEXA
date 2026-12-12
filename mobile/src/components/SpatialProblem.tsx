import {
  Image,
  ScrollView,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Text } from "./MotexaVisual";
import { useMechanicTheme } from "./MechanicUI";
import Pressable from "./MotionPressable";
import { driveMarker } from "./data/driveMarker";
import { WorkshopGlass } from "./design-system/WorkshopGlass";

const issues = [
  ["pulse-outline", "Strange engine noise", "صوت غريب بالمحرك"],
  ["alert-circle-outline", "Warning light", "لمبة تحذير"],
  ["power-outline", "Won’t start", "السيارة لا تعمل"],
  ["water-outline", "Fluid leak", "تسرّب سائل"],
  ["disc-outline", "Flat tire", "إطار مثقوب"],
  ["ellipsis-horizontal", "Something else", "مشكلة أخرى"],
] as const;
const accent = {
  copper: "#A77B4E",
  amber: "#D6A15F",
  highlight: "#FFE2B4",
  glow: "#D6A15F24",
  fill: "#D6A15F55",
};

function FaultMarker({
  top,
  left,
  width,
  height,
}: {
  top: number;
  left: number;
  width: number;
  height: number;
}) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top,
        left,
        width,
        height,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          position: "absolute",
          top: -5,
          bottom: -5,
          left: -5,
          right: -5,
          borderRadius: 12,
          backgroundColor: accent.glow,
        }}
      />

      <View
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          borderRadius: 8,
          borderWidth: 1.8,
          borderColor: accent.highlight,
          backgroundColor: accent.fill,
          shadowColor: accent.amber,
          shadowOpacity: 0.85,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 0 },
        }}
      />

      <View
        style={{
          width: 13,
          height: 13,
          borderRadius: 7,
          borderWidth: 1,
          borderColor: accent.highlight,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: 5,
            height: 5,
            borderRadius: 3,
            backgroundColor: "#FFF5DE",
          }}
        />
      </View>
    </View>
  );
}

export default function SpatialProblem({
  value,
  onSelect,
  notes,
  onNotes,
}: {
  value: string;
  onSelect: (value: string) => void;
  notes: string;
  onNotes: (value: string) => void;
}) {
  const m = useMechanicTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const compact = width < 380;
  const scale = compact ? 1.08 : 1.3;
  const selected = issues.findIndex(
    ([, en, ar]) => value === en || value === ar,
  );

  const zones = [
    m.t("Engine area", "منطقة المحرك"),
    m.t("Dashboard", "لوحة العدادات"),
    m.t("Front of vehicle", "مقدمة السيارة"),
    m.t("Possible fluid leak", "تسرّب سائل محتمل"),
    m.t("Wheels", "العجلات"),
    m.t("General inspection", "فحص عام"),
  ];

  const group = (start: number, end: number) => (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        gap: 12,
      }}
    >
      {issues.slice(start, end).map(([icon, en, ar]) => {
        const label = m.t(en, ar);
        const active = value === en || value === ar;

        return (
          <Pressable
            key={en}
            focusVisibleOnly
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={label}
            onPress={() => onSelect(label)}
            style={{
              minHeight: compact ? 70 : 79,
              paddingHorizontal: 5,
              paddingVertical: 10,
              gap: 8,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 18,
              borderWidth: active ? 1 : 0,
              borderColor: active ? accent.copper : "transparent",
            }}
          >
            {active && <WorkshopGlass radius={18} />}

            {active && (
              <>
                <View
                  style={{
                    position: "absolute",
                    top: 9,
                    end: 9,
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: accent.amber,
                  }}
                />

                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    top: "50%",
                    ...(start === 0 ? { end: -8 } : { start: -8 }),
                    width: 8,
                    height: 1.5,
                    backgroundColor: accent.copper,
                  }}
                />
              </>
            )}

            <Ionicons
              aria-hidden
              name={icon}
              size={active ? 25 : 22}
              color={active ? m.bronze : m.muted}
            />

            <Text
              style={{
                fontSize: compact ? 10 : 11,
                lineHeight: 16,
                color: m.ink,
                textAlign: "center",
                fontWeight: active ? "700" : "500",
              }}
            >
              {label}
            </Text>

            <View
              style={{
                width: active ? 24 : 16,
                height: active ? 2 : 1,
                borderRadius: 2,
                backgroundColor: active ? accent.copper : m.border,
              }}
            />
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <ScrollView
      testID="owner-problem-screen"
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingHorizontal: compact ? 16 : 24,
        paddingTop: insets.top + 100,
        paddingBottom: insets.bottom + 100,
      }}
    >
      {/* Editorial heading */}

      <View
        style={{
          flexDirection: m.row,
          alignItems: "center",
          gap: 10,
          marginBottom: 10,
        }}
      >
        <View
          style={{
            width: 23,
            height: 1,
            backgroundColor: accent.copper,
          }}
        />

        <Text
          style={{
            color: m.bronze,
            fontSize: 10,
            fontWeight: "600",
            letterSpacing: m.ar ? 0 : 1.8,
          }}
        >
          {m.t("VEHICLE CONDITION", "حالة المركبة")}
        </Text>
      </View>

      <Text
        accessibilityRole="header"
        style={{
          fontSize: compact ? 31 : 35,
          lineHeight: 43,
          color: m.ink,
          fontFamily: m.ar ? undefined : "MotexaCormorant",
          textAlign: m.align,
        }}
      >
        {m.t("What did you notice?", "شو لاحظت بسيارتك؟")}
      </Text>

      <Text
        style={{
          fontSize: 13,
          lineHeight: 21,
          color: m.muted,
          textAlign: m.align,
          marginTop: 6,
        }}
      >
        {m.t(
          "Select a symptom to highlight the related area.",
          "اختر المشكلة لإظهار المنطقة المرتبطة بها.",
        )}
      </Text>

      {/* Interactive vehicle */}

      <View
        accessibilityRole="radiogroup"
        style={{
          flexDirection: m.row,
          alignItems: "center",
          gap: 5,
          marginTop: 22,
        }}
      >
        {group(0, 3)}

        <View
          pointerEvents="none"
          style={{
            width: 104 * scale,
            height: 232 * scale,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* Soft vehicle background */}

          <View
            style={{
              position: "absolute",
              width: 100 * scale,
              height: 208 * scale,
              borderRadius: 60,
              borderWidth: 1,
              borderColor: m.border,
              backgroundColor: m.dark ? "#302820" : "#E9E0D340",
            }}
          />

          <View
            style={{
              position: "absolute",
              width: 88 * scale,
              height: 196 * scale,
              borderRadius: 55,
              borderWidth: 1,
              borderColor: m.border,
              opacity: 0.35,
            }}
          />

          <View
            style={{
              position: "absolute",
              top: 16 * scale,
              bottom: 16 * scale,
              width: 1,
              backgroundColor: m.border,
            }}
          />

          {/* Original vehicle image */}

          <Image
            accessible={false}
            source={{ uri: driveMarker }}
            resizeMode="contain"
            style={{
              width: 80 * scale,
              height: 192 * scale,
            }}
          />

          {/* Engine and front area */}

          {(selected === 0 || selected === 2) && (
            <FaultMarker
              top={35 * scale}
              left={25 * scale}
              width={54 * scale}
              height={28 * scale}
            />
          )}

          {/* Dashboard */}

          {selected === 1 && (
            <FaultMarker
              top={76 * scale}
              left={25 * scale}
              width={54 * scale}
              height={28 * scale}
            />
          )}

          {/* Possible fluid leak */}

          {selected === 3 && (
            <View
              style={{
                position: "absolute",
                top: 22 * scale,
                bottom: 22 * scale,
                left: 10 * scale,
                right: 10 * scale,
                borderRadius: 48,
                borderWidth: 1.5,
                borderStyle: "dashed",
                borderColor: accent.amber,
                backgroundColor: accent.glow,
              }}
            />
          )}

          {/* Wheels */}

          {selected === 4 &&
            [49, 155].flatMap((top) =>
              [16, 71].map((left) => (
                <FaultMarker
                  key={`${top}-${left}`}
                  top={top * scale}
                  left={left * scale}
                  width={17 * scale}
                  height={25 * scale}
                />
              )),
            )}

          {/* General inspection */}

          {selected === 5 && (
            <View
              style={{
                position: "absolute",
                top: 22 * scale,
                bottom: 22 * scale,
                left: 10 * scale,
                right: 10 * scale,
                borderRadius: 48,
                borderWidth: 1.5,
                borderStyle: "dashed",
                borderColor: accent.amber,
                backgroundColor: accent.glow,
              }}
            />
          )}
        </View>

        {group(3, 6)}
      </View>

      {/* Selected condition */}

      <View
        style={{
          alignSelf: "center",
          minHeight: 42,
          paddingHorizontal: 17,
          justifyContent: "center",
          marginTop: 8,
        }}
      >
        <WorkshopGlass radius={22} />

        <View
          style={{
            flexDirection: m.row,
            alignItems: "center",
            gap: 8,
          }}
        >
          <Ionicons
            name={selected >= 0 ? "checkmark-circle-outline" : "scan-outline"}
            size={17}
            color={m.bronze}
          />

          <Text
            accessibilityLiveRegion="polite"
            style={{
              color: m.ink,
              fontSize: 12,
              fontWeight: "600",
            }}
          >
            {selected >= 0
              ? zones[selected]
              : m.t("Select a symptom", "اختر ما لاحظته")}
          </Text>
        </View>
      </View>

      {selected >= 0 && (
        <Text
          style={{
            fontSize: 10,
            lineHeight: 16,
            color: m.muted,
            textAlign: "center",
            marginTop: 9,
          }}
        >
          {m.t(
            "Illustrative area, not a confirmed diagnosis.",
            "منطقة توضيحية وليست تشخيصًا مؤكدًا.",
          )}
        </Text>
      )}

      {/* Notes */}

      <View
        style={{
          marginTop: 20,
          padding: 14,
          gap: 10,
          borderRadius: 22,
          borderWidth: 1,
          borderColor: m.border,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
          }}
        >
          <WorkshopGlass radius={22} />
        </View>
        <View
          style={{
            flexDirection: m.row,
            alignItems: "center",
            gap: 9,
          }}
        >
          <Ionicons name="create-outline" size={19} color={m.bronze} />

          <Text
            style={{
              flex: 1,
              color: m.ink,
              fontSize: 13,
              fontWeight: "600",
              textAlign: m.align,
            }}
          >
            {m.t("Additional notes", "ملاحظات إضافية")}
          </Text>

          <Text
            style={{
              fontSize: 10,
              color: m.muted,
            }}
          >
            {m.t("Optional", "اختياري")}
          </Text>
        </View>

        <View
          style={{
            height: 1,
            backgroundColor: m.border,
          }}
        />

        <TextInput
          accessibilityLabel={m.t("Add a note", "أضف ملاحظة")}
          value={notes}
          onChangeText={onNotes}
          multiline
          maxLength={2000}
          placeholder={m.t(
            "When did you first notice it?",
            "متى لاحظت المشكلة لأول مرة؟",
          )}
          placeholderTextColor={m.muted}
          style={{
            minHeight: 44,
            fontSize: 14,
            lineHeight: 22,
            color: m.dark ? "#FAF7F2" : "#38271F",
            textAlign: m.align,
            textAlignVertical: "top",
            paddingVertical: 4,
            backgroundColor: "transparent",
            position: "relative",
            zIndex: 10,
            opacity: 1,
          }}
        />

        <Text
          style={{
            fontSize: 10,
            color: m.muted,
            textAlign: m.ar ? "left" : "right",
          }}
        >
          {notes.length} / 2000
        </Text>
      </View>
    </ScrollView>
  );
}
