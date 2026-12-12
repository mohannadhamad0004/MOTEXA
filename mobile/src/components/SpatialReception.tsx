import { useEffect, useState } from "react";
import { ActivityIndicator, Image, ScrollView, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Text, useReducedMotion } from "./MotexaVisual";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { MotexaJourneyLine } from "./design-system/MotexaJourneyLine";
import { useMechanicTheme } from "./MechanicUI";
import { automotiveEditorial as palette } from "./design-system/automotiveEditorial";
import type { OwnerRequest } from "./OwnerTypes";
import { MapView } from "./design-system/MapView";
import { distance } from "./workshop-distance";
import {
  previewWorkshopRoute,
  previewWorkshops,
  workshopPreviewMap,
} from "./data/mock";
import { mechanicApi } from "./mechanic-api";
import { driveMarker } from "./data/driveMarker";
import type { GeoPoint } from "./workshop-map";
import { workshopPoint } from "./workshop-directions";
import { WorkshopGlass } from "./design-system/WorkshopGlass";

type IconName = keyof typeof Ionicons.glyphMap;

type Props = {
  request: OwnerRequest;
  preview?: boolean;
};

type Destination = {
  requestId: string;
  point: GeoPoint;
  name?: string;
  address?: string;
};

export default function SpatialReception({ request, preview = false }: Props) {
  const m = useMechanicTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const compact = width < 380;
  const [mapWidth, setMapWidth] = useState(0);
  const mapHeight = 256;

  const [destination, setDestination] = useState<Destination>();

  const [destinationError, setDestinationError] = useState<string | null>(null);

  const status = request.status;

  const accepted = status === "ACCEPTED";
  const pending = status === "NEW";
  const declined = status === "DECLINED";
  const cancelled = status === "CANCELLED";
  const completed = status === "COMPLETED";
  const inProgress = status === "IN_PROGRESS";

  const seeded = preview
    ? previewWorkshops(m.ar).find((item) => item.userId === request.mechanicId)
    : undefined;

  const seededPoint = workshopPoint(
    seeded?.workshopLatitude,
    seeded?.workshopLongitude,
  );

  const storedTrip =
    preview && request.mechanicId
      ? previewWorkshopRoute(request.mechanicId)
      : null;

  const located =
    destination?.requestId === request.id ? destination : undefined;

  const point = preview ? seededPoint : located?.point;

  const title =
    seeded?.workshopName || located?.name || request.mechanic.fullName;

  const address = seeded?.workshopAddress || located?.address;

  const accent = m.dark ? "#D8B68D" : "#98734F";

  const surface = m.dark ? "#2D241E" : "#FBF8F3";

  const hairline = m.dark ? "#D4B18B30" : "#98734F25";

  const statusColor =
    accepted || completed
      ? m.dark
        ? "#B4C7A4"
        : "#55704D"
      : declined || cancelled
        ? m.dark
          ? "#D9A08A"
          : "#A15F48"
        : accent;

  const statusIcon: IconName =
    accepted || completed
      ? "checkmark-circle-outline"
      : declined || cancelled
        ? "close-circle-outline"
        : inProgress
          ? "construct-outline"
          : "time-outline";

  const statusLabel = accepted
    ? m.t("Accepted", "تم القبول")
    : pending
      ? m.t("Awaiting a reply", "بانتظار الرد")
      : declined
        ? m.t("Workshop declined", "اعتذرت الورشة")
        : cancelled
          ? m.t("Cancelled", "تم الإلغاء")
          : completed
            ? m.t("Completed", "اكتمل الطلب")
            : inProgress
              ? m.t("In progress", "قيد التنفيذ")
              : m.t("Request update", "تحديث الطلب");

  const reference = "MX / " + request.id.slice(-6).toUpperCase();

  const number = new Intl.NumberFormat(m.ar ? "ar" : "en", {
    maximumFractionDigits: 1,
  });

  useEffect(() => {
    if (preview || status !== "ACCEPTED") return;

    let active = true;

    void mechanicApi<{
      destination:
        | (GeoPoint & {
            name?: string;
            address?: string;
          })
        | null;
    }>("/api/workshop/requests/" + encodeURIComponent(request.id))
      .then((data) => {
        if (!active) return;

        const validPoint = workshopPoint(
          data.destination?.latitude,
          data.destination?.longitude,
        );

        if (validPoint && data.destination) {
          setDestination({
            requestId: request.id,
            point: validPoint,
            name: data.destination.name,
            address: data.destination.address,
          });

          setDestinationError(null);
        } else {
          setDestinationError(request.id);
        }
      })
      .catch(() => {
        if (active) {
          setDestinationError(request.id);
        }
      });

    return () => {
      active = false;
    };
  }, [preview, request.id, status]);

  return (
    <ScrollView
      testID="owner-request-reception"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingLeft: 18 + insets.left,
        paddingRight: 18 + insets.right,
        paddingTop: 12,
        paddingBottom: 18,
        gap: compact ? 16 : 18,
      }}
    >
      {/* 01 — JOURNEY STATUS */}

      <View
        style={{
          flexDirection: m.row,
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <View
          style={{
            flexDirection: m.row,
            alignItems: "center",
            gap: 8,
            flexShrink: 1,
            minWidth: 0,
            paddingVertical: 9,
            paddingHorizontal: 12,
            borderRadius: 22,
          }}
        >
          <WorkshopGlass radius={22} />

          <Ionicons name={statusIcon} size={19} color={statusColor} accessible={false} />

          <Text
            accessibilityLiveRegion="polite"
            style={{
              fontSize: 12,
              lineHeight: 18,
              fontWeight: "600",
              color: statusColor,
              flexShrink: 1,
              textAlign: m.align,
            }}
          >
            {statusLabel}
          </Text>
        </View>

        <Text
          style={{
            fontSize: 10,
            color: m.muted,
            letterSpacing: 0.7,
            fontVariant: ["tabular-nums"],
          }}
        >
          {reference}
        </Text>
      </View>

      {/* 02 — EDITORIAL RECEPTION */}

      <Animated.View
        key={request.status}
        entering={
          reduced
            ? undefined
            : FadeInDown.duration(350).reduceMotion(ReduceMotion.System)
        }
        style={{ gap: 10 }}
      >
        <View
          style={{
            flexDirection: m.row,
            alignItems: "center",
            gap: 9,
          }}
        >
          <View
            style={{
              width: 25,
              height: 1,
              backgroundColor: accent,
            }}
          />

          <Text
            style={{
              color: accent,
              fontSize: 10,
              letterSpacing: m.ar ? 0 : 2,
            }}
          >
            {accepted
              ? m.t("YOUR NEXT DESTINATION", "وجهتك التالية")
              : pending
                ? m.t("MOTEXA CONCIERGE", "خدمة موتيكسا")
                : m.t("JOURNEY UPDATE", "تحديث الرحلة")}
          </Text>
        </View>

        <Text
          accessibilityRole="header"
          style={{
            fontSize: m.ar ? (compact ? 32 : 36) : (compact ? 40 : 47),
            lineHeight: m.ar ? (compact ? 43 : 46) : (compact ? 44 : 50),
            fontFamily: m.ar ? undefined : "MotexaCormorant",
            letterSpacing: m.ar ? 0 : -1.4,
            color: m.ink,
            textAlign: m.align,
          }}
        >
          {accepted
            ? m.t("The workshop accepted your request", "قبلت الورشة طلبك")
            : pending
              ? m.t("Request sent", "تم إرسال الطلب")
              : statusLabel}
        </Text>

        <Text
          style={{
            fontSize: 13,
            lineHeight: 23,
            color: m.muted,
            textAlign: m.align,
          }}
        >
          {accepted
            ? m.t(
                "Open the route when you’re ready to leave.",
                "افتح المسار عندما تكون جاهزًا للانطلاق.",
              )
            : pending
              ? m.t(
                  "Your request has been sent. The workshop will review your details before confirming the visit.",
                  "تم إرسال طلبك. ستراجع الورشة التفاصيل قبل تأكيد الزيارة.",
                )
              : request.decisionNote ||
                m.t(
                  "See your requests for details.",
                  "راجع طلباتك للاطلاع على التفاصيل.",
                )}
        </Text>
      </Animated.View>

      {/* 03 — PENDING REQUEST EXPERIENCE */}

      {pending && (
        <View style={{ gap: 0 }}>
          <View
            style={{
              height: 278,
              borderRadius: 34,
              overflow: "hidden",
              backgroundColor: palette.espresso,
            }}
          >
            <LinearGradient
              colors={["#211A16", "#3C2D24", "#806348"]}
              locations={[0, 0.57, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                right: 0,
              }}
            />

            {/* Spatial architectural rings */}

            {[230, 180, 130].map((size) => (
              <View
                key={size}
                pointerEvents="none"
                style={{
                  position: "absolute",
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  borderWidth: 1,
                  borderColor: "#E5C8A526",
                  top: 100 - size / 2,
                  left: "50%",
                  marginLeft: -size / 2,
                }}
              />
            ))}

            {/* Decorative road */}

            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                width: 86,
                left: "50%",
                marginLeft: -43,
                backgroundColor: "#211A1630",
                borderLeftWidth: 1,
                borderRightWidth: 1,
                borderColor: "#E5C8A522",
                transform: [{ rotate: "28deg" }],
              }}
            >
              <View
                style={{
                  alignSelf: "center",
                  flex: 1,
                  borderLeftWidth: 1,
                  borderStyle: "dashed",
                  borderColor: "#E5C8A550",
                }}
              />
            </View>

            {/* Waiting label */}

            <View
              style={{
                position: "absolute",
                top: 18,
                start: 17,
                paddingHorizontal: 12,
                paddingVertical: 9,
                flexDirection: m.row,
                alignItems: "center",
                gap: 7,
              }}
            >
              <WorkshopGlass smoked radius={19} />

              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: palette.champagne,
                }}
              />

              <Text
                style={{
                  fontSize: 10,
                  color: palette.ivory,
                }}
              >
                {m.t("Request under review", "الطلب قيد المراجعة")}
              </Text>
            </View>

            {/* Automotive centerpiece */}

            <Animated.View
              entering={
                reduced
                  ? undefined
                  : FadeInDown.duration(500).reduceMotion(ReduceMotion.System)
              }
              style={{
                position: "absolute",
                top: 45,
                left: "50%",
                marginLeft: -62,
                width: 124,
                height: 156,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <View
                style={{
                  position: "absolute",
                  width: 83,
                  height: 139,
                  borderRadius: 40,
                  backgroundColor: "#17110D55",
                  transform: [{ rotate: "28deg" }],
                }}
              />

              <Image
                accessible={false}
                source={{ uri: driveMarker }}
                resizeMode="contain"
                style={{
                  width: 69,
                  height: 142,
                  transform: [{ rotate: "28deg" }],
                }}
              />
            </Animated.View>

            <LinearGradient
              pointerEvents="none"
              colors={["#211A1600", "#211A16E8"]}
              style={{
                position: "absolute",
                bottom: 0,
                left: 0,
                right: 0,
                height: 115,
              }}
            />

            <View
              style={{
                position: "absolute",
                bottom: 38,
                start: 20,
                end: 20,
                gap: 5,
              }}
            >
              <Text
                style={{
                  color: palette.champagne,
                  fontSize: 9,
                  letterSpacing: m.ar ? 0 : 2,
                  textAlign: m.align,
                }}
              >
                {m.t("YOUR DESTINATION", "وجهتك")}
              </Text>

              <Text
                numberOfLines={2}
                style={{
                  color: palette.ivory,
                  fontSize: m.ar ? 25 : 32,
                  lineHeight: m.ar ? 32 : 35,
                  fontFamily: m.ar ? undefined : "MotexaCormorant",
                  textAlign: m.align,
                }}
              >
                {title}
              </Text>
            </View>
          </View>

          {/* Floating reception status */}

          <View
            style={{
              marginTop: -23,
              marginHorizontal: 13,
              padding: 15,
              borderRadius: 25,
              zIndex: 2,
            }}
          >
            <WorkshopGlass radius={25} />

            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                gap: 12,
              }}
            >
              <View
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 23,
                  backgroundColor: m.dark ? "#D8B68D20" : "#E9DCCB",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="hourglass-outline" size={22} color={accent} />
              </View>

              <View
                style={{
                  flex: 1,
                  minWidth: 0,
                  gap: 5,
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: "600",
                    color: m.ink,
                    textAlign: m.align,
                  }}
                >
                  {m.t("Awaiting confirmation", "بانتظار تأكيد الورشة")}
                </Text>

                <Text
                  style={{
                    fontSize: 11,
                    lineHeight: 18,
                    color: m.muted,
                    textAlign: m.align,
                  }}
                >
                  {m.t(
                    "Driving directions unlock after acceptance.",
                    "تظهر اتجاهات القيادة بعد قبول الطلب.",
                  )}
                </Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* 04 — ACCEPTED WORKSHOP MAP */}

      {accepted && point && (
        <View testID="accepted-workshop-preview">
          <View
            onLayout={({ nativeEvent }) => setMapWidth(nativeEvent.layout.width)}
            style={{
              height: mapHeight,
              borderRadius: 32,
              overflow: "hidden",
              backgroundColor: surface,
            }}
          >
            {mapWidth > 0 ? (
              <MapView
                fullBleed
                mapSize={{ width: mapWidth, height: mapHeight }}
                viewportInsets={{ top: 36, bottom: 24, left: 20, right: 20 }}
                pins={[{ id: request.mechanicId || request.id, point, name: title }]}
                selectedId={request.mechanicId || request.id}
                origin={preview ? workshopPreviewMap.origin : null}
                route={storedTrip?.route}
                offlineRoad={preview ? workshopPreviewMap.roads : undefined}
                useBundledStreets={preview || distance(workshopPreviewMap.origin, point) < 10_000}
                onSelect={() => {}}
              />
            ) : null}

            {/* Floating map label */}

            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: 12,
                start: 12,
                paddingHorizontal: 12,
                paddingVertical: 9,
                flexDirection: m.row,
                alignItems: "center",
                gap: 7,
              }}
            >
              <WorkshopGlass radius={19} />

              <Ionicons name="navigate-outline" size={15} color={accent} />

              <Text
                style={{
                  fontSize: 10,
                  fontWeight: "600",
                  color: m.ink,
                }}
              >
                {preview
                  ? m.t("Route preview", "معاينة المسار")
                  : m.t("Workshop location", "موقع الورشة")}
              </Text>
            </View>
          </View>

          {/* Sculpted destination sheet */}

          <View
            style={{
              marginTop: -8,
              marginHorizontal: 12,
              padding: 17,
              borderRadius: 27,
              zIndex: 2,
              gap: 15,
              shadowColor: "#211A16",
              shadowOpacity: 0.12,
              shadowRadius: 20,
              shadowOffset: {
                width: 0,
                height: 8,
              },
            }}
          >
            <WorkshopGlass radius={27} />

            <View
              style={{
                alignSelf: "center",
                width: 30,
                height: 3,
                borderRadius: 2,
                backgroundColor: hairline,
              }}
            />

            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                gap: 12,
              }}
            >
              <View
                style={{
                  width: 49,
                  height: 49,
                  borderRadius: 25,
                  backgroundColor: m.dark ? "#D8B68D20" : "#E9DCCB",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="location-outline" size={25} color={accent} />
              </View>

              <View
                style={{
                  flex: 1,
                  minWidth: 0,
                  gap: 5,
                }}
              >
                <Text
                  style={{
                    fontSize: 9,
                    letterSpacing: m.ar ? 0 : 1.6,
                    color: accent,
                    textAlign: m.align,
                  }}
                >
                  {m.t("YOUR DESTINATION", "وجهتك")}
                </Text>

                <Text
                  style={{
                    fontSize: 18,
                    lineHeight: 23,
                    fontWeight: "600",
                    color: m.ink,
                    textAlign: m.align,
                  }}
                >
                  {title}
                </Text>

                {!!address && (
                  <Text
                    style={{
                      fontSize: 11,
                      lineHeight: 17,
                      color: m.muted,
                      textAlign: m.align,
                    }}
                  >
                    {address}
                  </Text>
                )}
              </View>

              <Ionicons name="checkmark-circle" size={23} color={statusColor} />
            </View>

            {!!storedTrip && (
              <View
                style={{
                  borderTopWidth: 1,
                  borderColor: hairline,
                  paddingTop: 15,
                  gap: 10,
                }}
              >
                <View
                  style={{
                    flexDirection: m.row,
                    alignItems: "center",
                  }}
                >
                  <ReceptionMetric
                    icon="time-outline"
                    value={number.format(storedTrip.minutes)}
                    unit={m.t("min", "دقيقة")}
                    label={m.t("Estimated drive", "مدة القيادة")}
                    accent={accent}
                  />

                  <View
                    style={{
                      width: 1,
                      height: 49,
                      backgroundColor: hairline,
                    }}
                  />

                  <ReceptionMetric
                    icon="navigate-outline"
                    value={number.format(storedTrip.meters / 1000)}
                    unit={m.t("km", "كم")}
                    label={m.t("Route distance", "مسافة الطريق")}
                    accent={accent}
                  />
                </View>

                <Text
                  style={{
                    fontSize: 10,
                    color: m.muted,
                    textAlign: "center",
                  }}
                >
                  {m.t("Saved route preview", "معاينة المسار المحفوظ")}
                </Text>
              </View>
            )}
          </View>
        </View>
      )}

      {/* ACCEPTED — LOCATION NOT AVAILABLE */}

      {accepted && !point && (
        <View
          style={{
            borderRadius: 26,
            padding: 18,
            gap: 12,
            backgroundColor: surface,
          }}
        >
          <View
            style={{
              flexDirection: m.row,
              alignItems: "center",
              gap: 12,
            }}
          >
            <Ionicons name="location-outline" size={28} color={accent} />

            <View
              style={{
                flex: 1,
                gap: 5,
              }}
            >
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "600",
                  color: m.ink,
                  textAlign: m.align,
                }}
              >
                {title}
              </Text>

              {!preview && destinationError !== request.id && <ActivityIndicator color={accent} />}
              <Text
                accessibilityLiveRegion="polite"
                style={{
                  fontSize: 13,
                  lineHeight: 21,
                  color: m.muted,
                  textAlign: m.align,
                }}
              >
                {preview || destinationError === request.id
                  ? m.t(
                      "Workshop coordinates are currently unavailable.",
                      "إحداثيات الورشة غير متاحة حاليًا.",
                    )
                  : m.t(
                      "Retrieving the workshop location…",
                      "جارٍ جلب موقع الورشة…",
                    )}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* 05 — JOURNEY PROGRESS */}

      {(pending || accepted) && (
        <View
          style={{
            gap: 16,
            paddingVertical: 5,
          }}
        >
          <ReceptionHeading
            eyebrow={m.t("YOUR JOURNEY", "رحلتك")}
            title={m.t("Request progress", "مراحل الطلب")}
            accent={accent}
          />

          <View
            style={{
              paddingVertical: 10,
              borderBottomWidth: 1,
              borderColor: m.border,
            }}
          >
            <MotexaJourneyLine
              stage={accepted ? 2 : 1}
              labels={[
                m.t("Discovery", "اختيار الورشة"),
                m.t("Request", "إرسال الطلب"),
                m.t("Accepted", "تم القبول"),
                m.t("On the road", "في الطريق"),
                m.t("Arrived", "تم الوصول"),
              ]}
            />
          </View>
        </View>
      )}

      {/* 06 — REQUEST DETAILS */}

      <View style={{ gap: 16 }}>
        <ReceptionHeading
          eyebrow={m.t("YOUR VISIT BRIEF", "ملخّص زيارتك")}
          title={m.t("Journey details.", "تفاصيل الرحلة.")}
          accent={accent}
        />

        <View
          style={{
            borderRadius: 27,
            paddingHorizontal: 16,
            paddingVertical: 5,
          }}
        >
          <WorkshopGlass radius={27} />

          <View
            style={{
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderColor: hairline,
            }}
          >
            <ReceptionRow
              icon="pulse-outline"
              label={m.t("Reported issue", "المشكلة المبلّغ عنها")}
              value={request.title}
              accent={accent}
            />
          </View>

          <View
            style={{
              paddingVertical: 14,
            }}
          >
            <ReceptionRow
              icon="car-sport-outline"
              label={m.t("Your vehicle", "سيارتك")}
              value={request.vehicle}
              accent={accent}
            />
          </View>

          {!pending && !(accepted && point) && (
            <View
              style={{
                paddingVertical: 14,
                borderTopWidth: 1,
                borderColor: hairline,
              }}
            >
              <ReceptionRow
                icon="storefront-outline"
                label={m.t("Workshop", "الورشة")}
                value={title}
                accent={accent}
              />
            </View>
          )}

          <View
            style={{
              paddingVertical: 14,
              borderTopWidth: 1,
              borderColor: hairline,
            }}
          >
            <ReceptionRow
              icon="document-text-outline"
              label={m.t("Request reference", "الرقم المرجعي للطلب")}
              value={reference}
              accent={accent}
            />
          </View>
        </View>
      </View>

    </ScrollView>
  );
}

/* EDITORIAL SECTION HEADING */

function ReceptionHeading({
  eyebrow,
  title,
  accent,
}: {
  eyebrow: string;
  title: string;
  accent: string;
}) {
  const m = useMechanicTheme();

  return (
    <View style={{ gap: 7 }}>
      <View
        style={{
          flexDirection: m.row,
          alignItems: "center",
          gap: 8,
        }}
      >
        <View
          style={{
            width: 22,
            height: 1,
            backgroundColor: accent,
          }}
        />

        <Text
          style={{
            fontSize: 10,
            letterSpacing: m.ar ? 0 : 1.8,
            color: accent,
          }}
        >
          {eyebrow}
        </Text>
      </View>

      <Text
        accessibilityRole="header"
        style={{
          fontSize: m.ar ? 26 : 33,
          lineHeight: m.ar ? 35 : 39,
          color: m.ink,
          fontFamily: m.ar ? undefined : "MotexaCormorant",
          textAlign: m.align,
        }}
      >
        {title}
      </Text>
    </View>
  );
}

/* JOURNEY METRIC */

function ReceptionMetric({
  icon,
  value,
  unit,
  label,
  accent,
}: {
  icon: IconName;
  value: string;
  unit: string;
  label: string;
  accent: string;
}) {
  const m = useMechanicTheme();

  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
      }}
    >
      <Ionicons name={icon} size={18} color={accent} />

      <View
        style={{
          flexDirection: m.row,
          alignItems: "baseline",
          gap: 4,
        }}
      >
        <Text
          style={{
            fontSize: 33,
            lineHeight: 38,
            fontFamily: m.ar ? undefined : "MotexaCormorant",
            fontVariant: ["tabular-nums"],
            color: m.ink,
          }}
        >
          {value}
        </Text>

        <Text
          style={{
            fontSize: 11,
            color: m.muted,
          }}
        >
          {unit}
        </Text>
      </View>

      <Text
        style={{
          fontSize: 10,
          color: m.muted,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </View>
  );
}

/* REQUEST INFORMATION ROW */

function ReceptionRow({
  icon,
  label,
  value,
  accent,
}: {
  icon: IconName;
  label: string;
  value: string;
  accent: string;
}) {
  const m = useMechanicTheme();

  return (
    <View
      style={{
        flexDirection: m.row,
        alignItems: "center",
        gap: 12,
      }}
    >
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: 21,
          backgroundColor: m.dark ? "#D8B68D20" : "#E9DCCB",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name={icon} size={19} color={accent} />
      </View>

      <View
        style={{
          flex: 1,
          minWidth: 0,
          gap: 5,
        }}
      >
        <Text
          style={{
            fontSize: 11,
            color: m.muted,
            textAlign: m.align,
          }}
        >
          {label}
        </Text>

        <Text
          style={{
            fontSize: 14,
            lineHeight: 22,
            fontWeight: "500",
            color: m.ink,
            textAlign: m.align,
          }}
        >
          {value}
        </Text>
      </View>
    </View>
  );
}
