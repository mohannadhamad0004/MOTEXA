import { useEffect, useMemo, useState } from "react";
import { Image, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Path, Polyline, Rect } from "react-native-svg";
import { Text, useReducedMotion } from "./MotexaVisual";
import { useMechanicTheme } from "./MechanicUI";
import { OwnerButton } from "./OwnerControls";
import WorkshopDriveOverview from "./WorkshopDriveOverview";
import { DriveReadout } from "./WorkshopDriveReadout";
import SpatialDrive from "./SpatialDrive";
import { mapProvider } from "./map-provider";
import { createWorkshopPreviewRealtime } from "./workshop-realtime";
import { observeTracking } from "./realtime/observeTracking";
import { JourneyState } from "./design-system";
import { WorkshopGlass } from "./design-system/WorkshopGlass";
import type { TrackingEvent } from "./workshop-models";
import { previewWorkshopRoute } from "./data/mock";
import { driveMarker } from "./data/driveMarker";
import sample from "./service-route-nablus.json";
import streets from "./data/workshop-streets-nablus.json";

type Props = {
  initialOpen?: boolean;
  workshopId?: string;
  workshopName?: string;
  developer?: boolean;
  spatial?: boolean;
  context?: string;
  contactName?: string;
  workshopPhoto?: string | null;
};

function routeGeometry(workshopId?: string) {
  const saved = workshopId ? previewWorkshopRoute(workshopId) : null;

  const route =
    saved?.route || sample.coordinates.map(([lon, lat]) => [lat, lon]);

  const last = route.length - 1;

  const bounds = route.reduce(
    (b, [lat, lon]) => ({
      south: Math.min(b.south, lat),
      north: Math.max(b.north, lat),
      west: Math.min(b.west, lon),
      east: Math.max(b.east, lon),
    }),
    {
      south: Infinity,
      north: -Infinity,
      west: Infinity,
      east: -Infinity,
    },
  );

  const units = Math.min(
    272 / Math.max(0.000001, bounds.east - bounds.west),
    176 / Math.max(0.000001, bounds.north - bounds.south),
  );

  const project = (lat: number, lon: number) => [
    160 + (lon - (bounds.east + bounds.west) / 2) * units,
    112 - (lat - (bounds.north + bounds.south) / 2) * units,
  ];

  const points = route.map(([lat, lon]) => project(lat, lon));

  const streetPath = (ways: number[][][]) =>
    ways
      .map((way) =>
        way
          .map(([lon, lat], i) => {
            const [x, y] = project(lat, lon);

            return (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
          })
          .join(" "),
      )
      .join(" ");

  const streetLines = streetPath(streets.local);
  const mainRoads = streetPath(streets.major);

  const fullTrace = points.map(([x, y]) => x + "," + y).join(" ");

  const destination = {
    latitude: route[last][0],
    longitude: route[last][1],
  };

  const service = createWorkshopPreviewRealtime(
    route.map(([latitude, longitude]) => ({
      latitude,
      longitude,
    })),
    saved?.minutes || 12,
  );

  const initial: TrackingEvent = {
    stage: "accepted",
    position: {
      latitude: route[0][0],
      longitude: route[0][1],
    },
    heading: 0,
    metersRemaining: 0,
    secondsRemaining: 0,
    segment: 0,
    timestamp: 0,
  };

  return {
    route,
    points,
    last,
    streetLines,
    mainRoads,
    fullTrace,
    destination,
    service,
    initial,
    project,
  };
}

const WorkshopMap = mapProvider.Map;

/* Reset playback when the selected workshop changes */

export default function WorkshopJourneyPreview(props: Props) {
  return (
    <WorkshopPreviewContent key={props.workshopId || "default"} {...props} />
  );
}

function WorkshopPreviewContent({
  initialOpen = false,
  workshopId,
  workshopName,
  developer = false,
  spatial = false,
  context,
  contactName,
  workshopPhoto,
}: Props) {
  const m = useMechanicTheme();
  const reduced = useReducedMotion();

  const geometry = useMemo(() => routeGeometry(workshopId), [workshopId]);

  const {
    route,
    points,
    last,
    streetLines,
    mainRoads,
    fullTrace,
    destination,
    service,
    initial,
    project,
  } = geometry;

  const [open, setOpen] = useState(initialOpen);
  const [playing, setPlaying] = useState(false);

  const [event, setEvent] = useState(() => service.getSnapshot() || initial);

  const [connection, setConnection] = useState(() =>
    service.getConnectionStatus(),
  );

  const [serviceStage, setServiceStage] = useState(2);
  const [showMap, setShowMap] = useState(true);
  const [mapReady, setMapReady] = useState(false);

  const visible = spatial || open;

  const { height } = useWindowDimensions();

  const mapHeight = Math.min(410, Math.max(270, height * 0.44));

  useEffect(() => {
    if (!visible || !showMap || mapReady) return;

    const timeout = setTimeout(() => setShowMap(false), 12000);

    return () => clearTimeout(timeout);
  }, [visible, showMap, mapReady]);

  useEffect(() => {
    if (!visible) return;

    const unsubscribe = observeTracking(service, {
      position: (next) => {
        setEvent(next);

        if (next.stage === "arrived") {
          setPlaying(false);
        }
      },
      connection: setConnection,
    });

    return () => {
      unsubscribe();
      service.pause();
    };
  }, [visible, service]);

  useEffect(() => {
    if (visible && playing) {
      service.start();
    } else {
      service.pause();
    }

    return () => service.pause();
  }, [visible, playing, service]);

  const arrived = event.stage === "arrived";
  const moving = event.stage === "on-the-way";

  const steps = [
    m.t("Accepted", "تم القبول"),
    m.t("On the road", "في الطريق"),
    m.t("Arrived", "تم الوصول"),
    m.t("In progress", "قيد العمل"),
    m.t("Done", "اكتمل"),
  ];

  const stage = arrived ? serviceStage : moving ? 1 : 0;

  const [x, y] = project(event.position.latitude, event.position.longitude);

  const trail = [
    ...route.slice(0, event.segment + 1),
    [event.position.latitude, event.position.longitude],
  ];

  const meters = new Intl.NumberFormat(m.ar ? "ar" : "en", {
    maximumFractionDigits: 1,
  }).format(event.metersRemaining / 1000);

  const minutes = Math.ceil(event.secondsRemaining / 60);

  const name = workshopName || m.t("Workshop in Nablus", "ورشة في نابلس");

  const playbackLabel = arrived
    ? m.t("Restart journey", "إعادة بدء الرحلة")
    : playing
      ? m.t("Pause journey", "إيقاف الرحلة مؤقتًا")
      : moving
        ? m.t("Resume journey", "متابعة الرحلة")
        : m.t("Start GPS", "تشغيل GPS");

  const togglePlayback = () => {
    if (arrived) {
      service.reset();

      setEvent(service.getSnapshot() || initial);

      setServiceStage(2);
      setPlaying(true);
    } else {
      setPlaying((value) => !value);
    }
  };

  const retryMap = () => {
    setMapReady(false);
    setShowMap(true);
  };

  const connectionLabel =
    connection === "gps-lost"
      ? m.t("Simulated GPS signal loss", "محاكاة فقدان إشارة الموقع")
      : connection === "offline"
        ? m.t("Preview connection interrupted", "انقطع اتصال المعاينة")
        : m.t("Reconnecting to the preview…", "جارٍ استعادة اتصال المعاينة…");

  const developerControls =
    developer && service.trigger ? (
      <View testID="tracking-dev-controls" style={{ gap: 8 }}>
        <Text
          style={{
            fontSize: 12,
            color: m.muted,
            textAlign: m.align,
          }}
        >
          {m.t("Preview developer controls", "أدوات اختبار المعاينة")}
        </Text>

        <OwnerButton
          secondary
          label={m.t("Simulate GPS loss", "محاكاة فقدان الموقع")}
          onPress={() => service.trigger?.("gps-lost")}
        />

        <OwnerButton
          secondary
          label={m.t("Simulate offline", "محاكاة انقطاع الاتصال")}
          onPress={() => service.trigger?.("offline")}
        />

        <OwnerButton
          secondary
          label={m.t("Simulate arrival", "محاكاة الوصول")}
          onPress={() => service.trigger?.("arrived")}
        />

        <OwnerButton
          secondary
          label={m.t("Restore connection", "استعادة الاتصال")}
          onPress={() => service.trigger?.("reconnect")}
        />
      </View>
    ) : null;

  const serviceAction =
    !arrived && service.trigger ? (
      <OwnerButton
        secondary
        label={m.t("Confirm arrival", "تأكيد الوصول")}
        onPress={() => service.trigger?.("arrived")}
      />
    ) : arrived && serviceStage < 4 ? (
      <OwnerButton
        secondary
        label={
          serviceStage === 2
            ? m.t("Preview inspection", "معاينة بدء الفحص")
            : m.t("Preview completion", "معاينة اكتمال الإصلاح")
        }
        onPress={() => setServiceStage((value) => value + 1)}
      />
    ) : null;

  /* FULL-SCREEN SPATIAL PREVIEW */

  if (spatial) {
    return (
      <View testID="workshop-drive-preview" style={{ flex: 1 }}>
        <SpatialDrive
          preview
          name={name}
          context={context}
          contactName={contactName}
          workshopPhoto={workshopPhoto}
          minutes={minutes}
          kilometers={meters}
          stage={stage}
          steps={steps}
          map={(size, command, covered) =>
            showMap ? (
              <WorkshopMap
                title={m.t("Map to the workshop", "خريطة الطريق إلى الورشة")}
                drive={{
                  language: m.ar ? "ar" : "en",
                  light: !m.dark,
                  reduced,
                  command,
                  covered,
                }}
                height={size}
                destination={destination}
                position={event.position}
                heading={event.heading}
                animatePosition={!reduced}
                route={route}
                trail={trail}
                onReady={() => setMapReady(true)}
                onError={() => setShowMap(false)}
              />
            ) : (
              <RecordedRouteMap
                height={size}
                covered={covered}
                points={points}
                last={last}
                x={x}
                y={y}
                event={event}
                moving={moving}
                arrived={arrived}
                streetLines={streetLines}
                mainRoads={mainRoads}
                fullTrace={fullTrace}
              />
            )
          }
          action={
            <OwnerButton
              tone="copper"
              arrow
              label={playbackLabel}
              onPress={togglePlayback}
            />
          }
          alert={
            connection !== "connected" || !showMap ? (
              <View
                style={{
                  padding: 12,
                  borderRadius: 18,
                  gap: 8,
                }}
              >
                <WorkshopGlass radius={18} />

                <Text
                  style={{
                    fontSize: 12,
                    lineHeight: 18,
                    color: m.ink,
                    textAlign: m.align,
                  }}
                >
                  {connection !== "connected"
                    ? connectionLabel
                    : m.t(
                        "Saved street trace · Offline preview",
                        "مسار شوارع محفوظ · معاينة دون اتصال",
                      )}
                </Text>

                {!showMap && (
                  <OwnerButton
                    secondary
                    compact
                    label={m.t("Reload street map", "إعادة تحميل الخريطة")}
                    onPress={retryMap}
                  />
                )}
              </View>
            ) : undefined
          }
          details={
            <View style={{ gap: 12 }}>
              <View
                style={{
                  padding: 14,
                  borderRadius: 20,
                  backgroundColor: m.soft,
                  gap: 5,
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: "700",
                    color: m.ink,
                    textAlign: m.align,
                  }}
                >
                  {m.t("Recorded journey", "رحلة محفوظة")}
                </Text>

                <Text
                  style={{
                    fontSize: 12,
                    lineHeight: 21,
                    color: m.muted,
                    textAlign: m.align,
                  }}
                >
                  {m.t(
                    "This demonstration uses a saved route. Your real location is not accessed or shared.",
                    "هذا العرض يستخدم مسارًا محفوظًا، ولا يصل إلى موقعك الحقيقي أو يشاركه.",
                  )}
                </Text>
              </View>

              <OwnerButton
                secondary
                label={
                  showMap
                    ? m.t("Show saved route trace", "عرض المسار المحفوظ")
                    : m.t("Show street map", "عرض خريطة الشوارع")
                }
                onPress={() => {
                  setMapReady(false);
                  setShowMap((value) => !value);
                }}
              />

              {serviceAction}
              {developerControls}
            </View>
          }
        />
      </View>
    );
  }

  /* ORIGINAL EMBEDDED PREVIEW */

  return (
    <View
      testID="workshop-drive-preview"
      style={{
        gap: 12,
        paddingTop: 6,
      }}
    >
      {!initialOpen && (
        <OwnerButton
          secondary
          label={
            open
              ? m.t("Hide workshop journey", "إخفاء رحلة الورشة")
              : m.t("Route to workshop", "الطريق إلى الورشة")
          }
          onPress={() => {
            setPlaying(false);
            setOpen((value) => !value);
          }}
        />
      )}

      {open && (
        <>
          {connection !== "connected" && (
            <JourneyState
              kind="error"
              title={connectionLabel}
              action={
                connection === "offline" && service.trigger
                  ? {
                      label: m.t("Reconnect", "إعادة الاتصال"),
                      onPress: () => service.trigger?.("reconnect"),
                    }
                  : undefined
              }
            />
          )}

          <WorkshopDriveOverview
            preview
            name={name}
            stage={stage}
            steps={steps}
            readout={
              <DriveReadout
                minutes={minutes}
                kilometers={meters}
                arrived={arrived}
              />
            }
          >
            {showMap ? (
              <WorkshopMap
                title={m.t("Map to the workshop", "خريطة الطريق إلى الورشة")}
                drive={{
                  language: m.ar ? "ar" : "en",
                  light: !m.dark,
                  reduced,
                }}
                height={mapHeight}
                destination={destination}
                position={event.position}
                heading={event.heading}
                animatePosition={!reduced}
                route={route}
                trail={trail}
                onReady={() => setMapReady(true)}
                onError={() => setShowMap(false)}
              />
            ) : (
              <RecordedRouteMap
                height={mapHeight}
                covered={0}
                points={points}
                last={last}
                x={x}
                y={y}
                event={event}
                moving={moving}
                arrived={arrived}
                streetLines={streetLines}
                mainRoads={mainRoads}
                fullTrace={fullTrace}
              />
            )}
          </WorkshopDriveOverview>

          <Text
            style={{
              fontSize: 13,
              lineHeight: 22,
              color: m.muted,
              textAlign: m.align,
            }}
          >
            {m.t(
              "This preview plays a saved route without accessing your location.",
              "المعاينة تعرض مسارًا محفوظًا دون الوصول إلى موقعك.",
            )}
          </Text>

          <OwnerButton label={playbackLabel} onPress={togglePlayback} />

          {serviceAction}
          {developerControls}

          <OwnerButton
            secondary
            label={
              showMap
                ? m.t("Show route trace", "عرض أثر الطريق")
                : m.t("Show street map", "عرض خريطة الشوارع")
            }
            onPress={() => {
              setMapReady(false);
              setShowMap((value) => !value);
            }}
          />
        </>
      )}
    </View>
  );
}

/* OFFLINE AUTOMOTIVE ROUTE MAP */

function RecordedRouteMap({
  height,
  covered,
  points,
  last,
  x,
  y,
  event,
  moving,
  arrived,
  streetLines,
  mainRoads,
  fullTrace,
}: {
  height: number;
  covered: number;
  points: number[][];
  last: number;
  x: number;
  y: number;
  event: TrackingEvent;
  moving: boolean;
  arrived: boolean;
  streetLines: string;
  mainRoads: string;
  fullTrace: string;
}) {
  const m = useMechanicTheme();

  const [width, setWidth] = useState(0);

  const background = m.dark ? "#292622" : "#E8E7DE";

  const localRoad = m.dark ? "#51483F" : "#F8F6EF";

  const majorRoad = m.dark ? "#756451" : "#FFFFFF";

  const routeColor = m.dark ? "#B99570" : "#9B7958";

  const traveledColor = m.dark ? "#E9CBA4" : "#62452F";

  const availableHeight = Math.max(0, height - covered);

  const topPadding = covered > 0 ? Math.min(190, availableHeight * 0.4) : 0;

  const drawingHeight = Math.max(0, availableHeight - topPadding);

  const scale = Math.min(width / 320, drawingHeight / 224);

  const offsetX = (width - 320 * scale) / 2;

  const offsetY = topPadding + (drawingHeight - 224 * scale) / 2;

  const carX = offsetX + x * scale;
  const carY = offsetY + y * scale;

  return (
    <View
      testID="workshop-recorded-trace"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{
        height,
        backgroundColor: background,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          position: "absolute",
          top: topPadding,
          left: 0,
          right: 0,
          height: drawingHeight,
        }}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 320 224"
          preserveAspectRatio="xMidYMid meet"
        >
          <Rect width="320" height="224" fill={background} />

          {/* Local streets */}

          <Path
            d={streetLines}
            fill="none"
            stroke={localRoad}
            strokeWidth={2.1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Main road outlines */}

          <Path
            d={mainRoads}
            fill="none"
            stroke={m.dark ? "#211A16" : "#D6D0C3"}
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <Path
            d={mainRoads}
            fill="none"
            stroke={majorRoad}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Planned route casing */}

          <Polyline
            points={fullTrace}
            fill="none"
            stroke={m.dark ? "#211A16" : "#FFFFFF"}
            strokeWidth={9}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Champagne route */}

          <Polyline
            points={fullTrace}
            fill="none"
            stroke={routeColor}
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Recorded travel progress */}

          {(moving || arrived) && (
            <Polyline
              points={[...points.slice(0, event.segment + 1), [x, y]]
                .map(([px, py]) => px + "," + py)
                .join(" ")}
              fill="none"
              stroke={traveledColor}
              strokeWidth={5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Workshop destination */}

          <Circle
            cx={points[last][0]}
            cy={points[last][1]}
            r={13}
            fill={routeColor}
            fillOpacity={0.18}
          />

          <Circle
            cx={points[last][0]}
            cy={points[last][1]}
            r={9}
            fill="#FAF7F2"
            stroke={routeColor}
            strokeWidth={1.5}
          />

          <Path
            d="M -5 0 L 0 -5 L 5 0 M -4 -1 V 5 H 4 V -1 M -1 5 V 1 H 1 V 5"
            transform={
              "translate(" + points[last][0] + " " + points[last][1] + ")"
            }
            fill="none"
            stroke="#806044"
            strokeWidth={1.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>

      {/* Real automotive asset */}

      {scale > 0 && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: carX - 23,
            top: carY - 35,
            width: 46,
            height: 70,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              position: "absolute",
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: "#B9957033",
            }}
          />

          <Image
            accessible={false}
            source={{ uri: driveMarker }}
            resizeMode="contain"
            style={{
              width: 30,
              height: 58,
              transform: [
                {
                  rotate: event.heading + "deg",
                },
              ],
            }}
          />
        </View>
      )}

      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          bottom: covered + 8,
          start: 12,
          end: 12,
          flexDirection: m.row,
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View
          style={{
            paddingHorizontal: 9,
            paddingVertical: 6,
            borderRadius: 12,
          }}
        >
          <WorkshopGlass radius={12} />

          <Text
            style={{
              fontSize: 9,
              color: m.ink,
            }}
          >
            {m.t("Saved route preview", "معاينة مسار محفوظ")}
          </Text>
        </View>

        <Text
          style={{
            fontSize: 9,
            color: m.dark ? "#D8C3AB" : "#62594E",
          }}
        >
          © OpenStreetMap
        </Text>
      </View>
    </View>
  );
}
