import { Ionicons } from "@expo/vector-icons";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image, Platform, View, useWindowDimensions } from "react-native";
import {
  BottomSheet,
  Button,
  JourneyState,
  type SheetSnap,
} from "./design-system";
import { MapView } from "./design-system/MapView";
import { workshopGlassInk } from "./design-system/workshop-glass";
import { previewWorkshopRoute, workshopPreviewMap } from "./data/mock";
import { useMechanicTheme } from "./MechanicUI";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import {
  WorkshopBlurScope,
  WorkshopBlurTarget,
  WorkshopGlass,
} from "./design-system/WorkshopGlass";
import { mechanicSpecializations, mechanicApi } from "./mechanic-api";
import { Text, useReducedMotion } from "./MotexaVisual";
import { FilterChips } from "./design-system/WorkshopSheetContent";
import Pressable from "./MotionPressable";
import type { WorkshopProfileRoute } from "./WorkshopProfile";
import type { OwnerMechanic } from "./OwnerTypes";
import {
  getWorkshopDirections,
  workshopPoint,
  type WorkshopRoute,
} from "./workshop-directions";
import { askWorkshopStartingPosition, distance } from "./workshop-location";
import { orderWorkshopsByDistance } from "./workshop-distance";
import type { GeoPoint } from "./workshop-map";
const androidExpoGo = Platform.OS === "android" &&
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

type Filter = "all" | "nearest" | "rating" | "open";

type Props = {
  items: OwnerMechanic[];
  preview: boolean;
  searching: boolean;
  searched: boolean;
  selectedWorkshop?: OwnerMechanic | null;
  resumeWithoutLocationPrompt?: boolean;
  onSelection: (item: OwnerMechanic | undefined) => void;
  onOpen: (item: OwnerMechanic, journey: WorkshopProfileRoute) => void;
  busy: boolean;
  searchError: string;
  onRetry: () => void;
};

const referencePhotos = [
  require("../../assets/images/mechanic-care-workshop-hyundai.jpg"),
  require("../../assets/images/home-service-workshop-wide.jpg"),
  require("../../assets/images/mechanic-workshop-cottonbro.jpg"),
];

export default function WorkshopVisitDirectory({
  items,
  preview,
  searching,
  searched,
  onOpen,
  busy,
  searchError,
  onRetry,
  selectedWorkshop,
  resumeWithoutLocationPrompt = false,
  onSelection,
}: Props) {
  const m = useMechanicTheme();
  const c = workshopGlassInk(m.dark);
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();

  const accent = m.dark ? "#D8B68D" : "#98734F";

  const [origin, setOrigin] = useState<GeoPoint | null>(
    preview ? workshopPreviewMap.origin : null,
  );

  const locating = useRef(false);
  const [location, setLocation] = useState<"idle" | "loading" | "denied">(
    "idle",
  );

  const [locationNotice, setLocationNotice] = useState(
    !preview && !resumeWithoutLocationPrompt && Platform.OS !== "web",
  );

  const [cityPicker, setCityPicker] = useState(false);

  const [cityOrigin, setCityOrigin] = useState<"nablus" | "ramallah" | null>(
    null,
  );

  const [cityBusy, setCityBusy] = useState(false);
  const [cityError, setCityError] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [comparisonIds, setComparisonIds] = useState<string[]>([]);
  const compared = comparisonIds.flatMap(id => items.filter(item => item.userId === id));

  const [selection, setSelection] = useState(selectedWorkshop?.userId || "");

  const [snap, setSnap] = useState<SheetSnap>("peek");

  const [mapSize, setMapSize] = useState<{
    width: number;
    height: number;
  }>();

  const [dockHeight, setDockHeight] = useState(190);
  const [route, setRoute] = useState<{
    id: string;
    origin: GeoPoint;
    value: WorkshopRoute | null;
  }>();

  const height = mapSize?.height || viewport.height;
  const bottom = 8 + insets.bottom;

  const full = Math.max(0, Math.min(height - insets.top - bottom - 112, 458));

  const pins = useMemo(
    () =>
      items.flatMap((item) => {
        const point = workshopPoint(
          item.workshopLatitude,
          item.workshopLongitude,
        );

        return point
          ? [
              {
                id: item.userId,
                point,
                name: item.workshopName || item.user.fullName,
                rating: item.rating,
              },
            ]
          : [];
      }),
    [items],
  );

  const distances = useMemo(() => new Map(origin
    ? pins.map(({id, point}) => [id, distance(origin, point)] as const)
    : []), [origin, pins]);

  const sorted = useMemo(() => {
    const list = items.filter((item) => filter !== "open" || item.openNow === true);
    if (filter === "rating") {
      return list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    }
    if (!origin) return list;
    return orderWorkshopsByDistance(list, distances);
  }, [filter, items, origin, distances]);

  const selected = sorted.find((item) => item.userId === selection) || sorted[0];

  const selectedId = selected?.userId;

  const selectedIndex = selected ? sorted.indexOf(selected) : 0;

  const specialty = mechanicSpecializations.find(([key]) =>
    selected?.specializations.includes(key),
  );

  const availability =
    selected?.openNow == null
      ? null
      : selected.openNow
        ? m.t("Open now", "مفتوح الآن")
        : m.t("Closed now", "مغلق الآن");

  useEffect(() => {
    onSelection(selected);
  }, [selected, onSelection]);

  const destination = pins.find((pin) => pin.id === selectedId)?.point;

  const visiblePins = useMemo(
    () =>
      filter === "open"
        ? pins.filter((pin) => sorted.some((item) => item.userId === pin.id))
        : pins,
    [filter, pins, sorted],
  );

  // Existing real driving route.

  useEffect(() => {
    if (preview || !origin || !destination || !selectedId) {
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(() => controller.abort(), 9000);

    let active = true;

    void getWorkshopDirections(origin, destination, controller.signal)
      .then((value) => {
        if (active) {
          setRoute({
            id: selectedId,
            origin,
            value,
          });
        }
      })
      .catch(() => {
        if (active) {
          setRoute({
            id: selectedId,
            origin,
            value: null,
          });
        }
      })
      .finally(() => clearTimeout(timer));

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [destination, origin, preview, selectedId]);

  const savedTrip =
    preview && selectedId ? previewWorkshopRoute(selectedId) : null;

  const trip = preview
    ? savedTrip
    : route?.id === selectedId && route?.origin === origin
      ? route?.value
      : null;

  const filters = [
    {
      id: "all",
      label: m.t("All Mechanics", "كل الميكانيكيين"),
      enabled: true,
    },
    {
      id: "nearest",
      label: m.t("Nearest to Me", "الأقرب إليّ"),
      enabled: pins.length > 0 && location !== "loading",
    },
    {
      id: "rating",
      label: m.t("Top rated", "الأعلى تقييمًا"),
      enabled: items.some((item) => item.rating != null),
    },
    {
      id: "open",
      label: m.t("Open now", "مفتوح الآن"),
      enabled: items.some((item) => item.openNow != null),
    },
  ] as const;

  const number = new Intl.NumberFormat(m.ar ? "ar" : "en", {
    maximumFractionDigits: 1,
  });

  function impact(style: Haptics.ImpactFeedbackStyle) {
    if (Platform.OS !== "web") {
      void Haptics.impactAsync(style).catch(() => {});
    }
  }

  function choose(id: string) {
    if (id !== selectedId) {
      impact(Haptics.ImpactFeedbackStyle.Light);
    }

    setSelection(id);
    setSnap("peek");
  }

  function switchWorkshop(offset: number) {
    const item = sorted[selectedIndex + offset];

    if (item) {
      choose(item.userId);
    }
  }

  const swipe = Gesture.Pan()
    .activeOffsetX([-15, 15])
    .failOffsetY([-20, 20])
    .runOnJS(true)
    .onEnd((event) => {
      const movement = event.translationX;

      if (Math.abs(movement) > 33 || Math.abs(event.velocityX) > 320) {
        const direction = movement === 0 ? event.velocityX : movement;

        switchWorkshop((direction < 0 ? 1 : -1) * (m.ar ? -1 : 1));
      }
    });

  async function locate() {
    if (locating.current) return;
    locating.current = true;
    setLocation("loading");

    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        askWorkshopStartingPosition(),
        new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(() => reject(new Error("LOCATION_TIMEOUT")), 25_000);
        }),
      ]);
      const point = workshopPoint(result.coords.latitude, result.coords.longitude);
      if (!point) throw new Error("LOCATION_UNAVAILABLE");

      setOrigin(point);
      setCityOrigin(null);
      setLocation("idle");
    } catch {
      setLocation("denied");
      setSnap("half");
    } finally {
      clearTimeout(timeout);
      locating.current = false;
      setLocationNotice(false);
    }
  }


  async function chooseCity(city: "nablus" | "ramallah") {
    setCityBusy(true);
    setCityError(false);

    try {
      const data = await mechanicApi<{
        point: GeoPoint;
      }>("/api/customer/workshop-city?city=" + city);

      setOrigin(data.point);
      setCityOrigin(city);
      setCityPicker(false);
      setLocation("idle");
      setSnap("peek");
    } catch {
      setCityError(true);
    } finally {
      setCityBusy(false);
    }
  }

  function travel(item: OwnerMechanic) {
    const value = preview
      ? previewWorkshopRoute(item.userId)
      : item.userId === selectedId
        ? trip
        : null;

    if (value) {
      return m.t(
        number.format(value.minutes) +
          " min · " +
          number.format(value.meters / 1000) +
          " km",

        number.format(value.minutes) +
          " دقيقة · " +
          number.format(value.meters / 1000) +
          " كم",
      );
    }

    if (
      !preview &&
      item.userId === selectedId &&
      origin &&
      destination &&
      (!route || route.id !== selectedId || route.origin !== origin)
    ) {
      return m.t("Finding route…", "جارٍ حساب المسار…");
    }

    const meters = distances.get(item.userId);
    return meters !== undefined
      ? m.t(number.format(meters / 1000) + " km straight line",
          number.format(meters / 1000) + " كم بخط مستقيم")
      : origin ? m.t("Workshop location unavailable", "موقع الورشة غير متاح")
        : m.t("Set a starting point", "حدّد نقطة الانطلاق");
  }

  function openWorkshop() {
    if (!selected || busy) return;

    impact(Haptics.ImpactFeedbackStyle.Medium);

    onOpen(selected, { origin, trip });
  }

  const directoryMap = !locationNotice && mapSize && (
    <MapView
      fullBleed
      mapSize={mapSize}
      viewportInsets={{
        top: insets.top + 156,
        bottom: Math.min(
          Math.max(0, height - insets.top - 220),
          (snap === "peek"
                  ? dockHeight + 54
                  : full * (snap === "full" ? 1 : 0.72)) + bottom,
        ),
        left: 34,
        right: 34,
      }}
      vehicleMarker={location === "idle" && !!origin && !cityOrigin}
      pins={visiblePins}
      selectedId={selectedId}
      origin={origin}
      route={trip?.route}
      onSelect={choose}
      useBundledStreets={androidExpoGo}
      useLivePreview={preview && !androidExpoGo}
      offlineRoad={preview ? workshopPreviewMap.roads : undefined}
    />
  );

  const content = (
    <View
      testID="workshop-visit-directory"
      style={{ flex: 1, overflow: "hidden", backgroundColor: m.canvas }}
      onLayout={({ nativeEvent: { layout } }) =>
        setMapSize((current) =>
          current?.width === layout.width && current.height === layout.height
            ? current
            : { width: layout.width, height: layout.height },
        )
      }
    >
      {androidExpoGo
        ? <View style={{position:"absolute",top:0,left:0,right:0,bottom:0}}>{directoryMap}</View>
        : <WorkshopBlurTarget>{directoryMap}</WorkshopBlurTarget>}
      {locationNotice ? (
        <View
          style={{
            flex: 1,
            padding: 24,
            paddingTop: insets.top + 104,
            paddingBottom: bottom,
            justifyContent: "center",
            gap: 16,
          }}
        >
          <Ionicons name="locate-outline" size={40} color={accent} />
          <Text
            accessibilityRole="header"
            style={{
              fontSize: 34,
              lineHeight: 39,
              color: c.ink,
              textAlign: m.align,
              fontFamily: m.ar ? undefined : "MotexaCormorant",
            }}
          >
            {m.t("Workshops near you", "الورش القريبة منك")}
          </Text>
          <Text style={{ color: c.muted, textAlign: m.align, lineHeight: 22 }}>
            {m.t(
              "Use your location to estimate the drive to a workshop.",
              "استخدم موقعك لتقدير مدة القيادة إلى الورشة.",
            )}
          </Text>
          <Button
            tone="copper"
            busy={location === "loading"}
            label={m.t("Use my location", "استخدام موقعي")}
            onPress={() => void locate()}
          />
          <Button
            secondary
            disabled={location === "loading"}
            label={m.t("Continue without location", "المتابعة دون الموقع")}
            onPress={() => setLocationNotice(false)}
          />
        </View>
      ) : (
        <>
          <View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              top: insets.top + 100,
              start: 16,
              end: 16,
              zIndex: 2,
            }}
          >
            <FilterChips
              floating
              options={filters}
              showDisabled="nearest"
              value={filter}
              onChange={(value) => {
                setFilter(value);
                setSelection("");
                if (value === "nearest" && !preview && (!origin || cityOrigin)) void locate();
              }}
            />
          </View>

          {snap === "peek" && (
            <View
              testID="workshop-discovery-dock"
              pointerEvents="box-none"
              onLayout={(event) =>
                setDockHeight(event.nativeEvent.layout.height)
              }
              style={{
                position: "absolute",
                start: 12,
                end: 12,
                bottom,
                zIndex: 3,
              }}
            >
              {searching || searchError || !selected ? (
                <View style={{ padding: 16 }}>
                  <WorkshopGlass radius={24} />
                  {searching ? (
                    <JourneyState
                      kind="loading"
                      title={m.t("Finding workshops…", "جارٍ البحث عن ورش…")}
                    />
                  ) : searchError ? (
                    <JourneyState
                      kind="error"
                      title={searchError}
                      action={{
                        label: m.t("Retry", "إعادة المحاولة"),
                        onPress: onRetry,
                      }}
                    />
                  ) : (
                    <JourneyState
                      kind="empty"
                      title={
                        searched && !items.length
                          ? m.t("No workshops available", "لا توجد ورش متاحة")
                          : m.t(
                              "No workshops match this filter",
                              "لا توجد ورش تطابق الفلتر",
                            )
                      }
                    />
                  )}
                </View>
              ) : (
                <>
                  <View pointerEvents="box-none" style={{position:'absolute',start:0,end:0,bottom:'100%',
                    marginBottom:8,zIndex:2,flexDirection:m.row,alignItems:'center',justifyContent:'space-between',gap:6}}>
                    <View style={{flexDirection:m.row,alignItems:'center'}}>
                      <WorkshopGlass radius={22}/>
                      <GlassControl plain icon={m.ar?'chevron-forward':'chevron-back'} ink={c.ink}
                        label={m.t('Previous workshop','الورشة السابقة')} disabled={selectedIndex===0} onPress={()=>switchWorkshop(-1)}/>
                      <Text style={{fontSize:11,color:c.ink,fontVariant:['tabular-nums']}}>
                        {number.format(selectedIndex+1)+' / '+number.format(sorted.length)}
                      </Text>
                      <GlassControl plain icon={m.ar?'chevron-back':'chevron-forward'} ink={c.ink}
                        label={m.t('Next workshop','الورشة التالية')} disabled={selectedIndex===sorted.length-1} onPress={()=>switchWorkshop(1)}/>
                    </View>
                    <View style={{flex:1,minWidth:0,flexDirection:m.row,justifyContent:'flex-end',alignItems:'center',gap:4}}>
                      {(preview||cityOrigin)&&<View style={{flexShrink:1,minWidth:0,paddingHorizontal:7,paddingVertical:5}}>
                        <WorkshopGlass radius={12}/>
                        <Text style={{fontSize:10,lineHeight:13,color:c.ink,textAlign:m.align}}>
                          {preview?m.t('Saved route preview','معاينة مسار محفوظ'):m.t('City centre origin','نقطة انطلاق من وسط المدينة')}
                        </Text>
                      </View>}
                      {!preview&&<GlassControl icon="locate-outline" label={m.t('Use my location','استخدام موقعي')} ink={c.ink}
                        disabled={location==='loading'} onPress={()=>void locate()}/>}
                      <GlassControl icon="layers-outline" label={m.t('Workshop details','تفاصيل الورشة')} ink={c.ink}
                        onPress={()=>setSnap('half')}/>
                    </View>
                  </View>
                  <WorkshopGlass radius={25}/>
                  <GestureDetector gesture={swipe} touchAction="pan-y">
                    <View collapsable={false} testID="workshop-swipe-deck">
                      <Animated.View
                        key={selected.userId}
                        entering={
                          reduced
                            ? undefined
                            : FadeIn.duration(190).reduceMotion(
                                ReduceMotion.System,
                              )
                        }
                        style={{
                          minHeight: 134,
                          flexDirection: m.row,
                          paddingStart: 14,
                          paddingEnd: 10,
                          paddingVertical: 12,
                          gap: 10,
                          alignItems: "stretch",
                        }}
                      >
                        <View style={{ flex: 1, minWidth: 0, gap: 4, justifyContent:"center" }}>
                          <Text
                            testID="workshop-navigation-destination"
                            accessibilityRole="header"
                            numberOfLines={2}
                            style={{
                              fontFamily: m.ar ? undefined : "MotexaCormorant",
                              fontSize: m.ar ? 21 : 30,
                              lineHeight: m.ar ? 31 : 33,
                              fontWeight: m.ar ? "600" : undefined,
                              color: c.ink,
                              textAlign: m.align,
                            }}
                          >
                            {selected.workshopName || selected.user.fullName}
                          </Text>
                          {!!(selected.city || specialty) && (
                            <Text
                              numberOfLines={2}
                              style={{
                                fontSize: 12,
                                lineHeight: 18,
                                color: c.muted,
                                textAlign: m.align,
                              }}
                            >
                              {[
                                selected.city,
                                specialty && m.t(specialty[1], specialty[2]),
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </Text>
                          )}
                          {availability && (
                            <Text
                              numberOfLines={1}
                              style={{
                                fontSize: 11,
                                fontWeight: "600",
                                color: c.muted,
                                textAlign: m.align,
                              }}
                            >
                              {availability}
                            </Text>
                          )}
                          {trip ? (
                            <View style={{flexDirection:m.row,alignItems:'stretch',marginTop:5}}>
                              {[
                                [number.format(trip.minutes),m.t('min','دقيقة'),m.t('Estimated drive','مدة القيادة')],
                                [number.format(trip.meters/1000),m.t('km','كم'),m.t('Route distance','مسافة الطريق')],
                              ].map(([value,unit,label],index)=>(
                                <View key={label} style={{flex:1,minWidth:0,borderStartWidth:index?1:0,
                                  borderColor:m.border,paddingStart:index?8:0,paddingEnd:index?0:5}}>
                                  <Text style={{color:c.ink,fontVariant:['tabular-nums'],fontSize:19,lineHeight:22,fontWeight:'600',textAlign:m.align}}>
                                    {value}<Text style={{fontSize:10,fontWeight:'500',color:c.muted}}>{' '+unit}</Text>
                                  </Text>
                                  <Text style={{color:c.muted,fontSize:10,lineHeight:13,textAlign:m.align}}>{label}</Text>
                                </View>
                              ))}
                            </View>
                          ) : (
                            <Text style={{color:c.ink,fontSize:12,lineHeight:17,textAlign:m.align}}>
                              {travel(selected)}
                            </Text>
                          )}
                          {!!trip && distances.has(selected.userId) && <Text style={{color:c.muted,fontSize:12,lineHeight:17,textAlign:m.align}}>
                            {number.format(distances.get(selected.userId)! / 1000) + " " + m.t("km straight line", "كم بخط مستقيم")}
                          </Text>}
                          <View style={{ marginTop: 6 }}>
                            <Button
                              testID="workshop-book-action"
                              compact
                              tone="copper"
                              arrow
                              busy={busy}
                              label={m.t("View workshop", "عرض الورشة")}
                              onPress={openWorkshop}
                            />
                          </View>
                        </View>
                        <View
                          style={{
                            width: "40%",
                            minHeight: 110,
                            overflow: "hidden",
                            borderTopStartRadius: 9,
                            borderTopEndRadius: 24,
                            borderBottomStartRadius: 9,
                            borderBottomEndRadius: 14,
                            backgroundColor: m.soft,
                          }}
                        >
                          <WorkshopThumbnail
                            photo={selected.workshopPhoto}
                            sampleIndex={preview ? items.indexOf(selected) : 0}
                          />
                          {selected.rating != null && (
                            <View
                              style={{
                                position: "absolute",
                                top: 7,
                                end: 7,
                                paddingHorizontal: 7,
                                paddingVertical: 4,
                              }}
                            >
                              <WorkshopGlass radius={12} smoked />
                              <Text
                                style={{
                                  fontSize: 11,
                                  color: "#FFF5EB",
                                  fontWeight: "600",
                                }}
                              >
                                {"★ " + number.format(selected.rating)}
                              </Text>
                            </View>
                          )}
                        </View>
                      </Animated.View>
                    </View>
                  </GestureDetector>
                </>
              )}
            </View>
          )}

          {snap !== "peek" && full > 0 && (
            <View
              pointerEvents="box-none"
              style={{
                position: "absolute",
                start: 8,
                end: 8,
                bottom,
                height: full,
                zIndex: 3,
              }}
            >
              <BottomSheet
                snap={snap}
                onSnap={setSnap}
                heights={[full * 0.36, full * 0.72, full]}
                handleLabel={m.t(
                  "Adjust workshop details",
                  "تغيير حجم تفاصيل الورشة",
                )}
              >
                <BottomSheetScrollView
                  contentContainerStyle={{
                    paddingHorizontal: 20,
                    paddingBottom: 20,
                    gap: 12,
                  }}
                >
                  <View
                    style={{
                      flexDirection: m.row,
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text
                      accessibilityRole="header"
                      style={{ fontSize: 22, color: c.ink }}
                    >
                      {m.t("Workshop details", "تفاصيل الورشة")}
                    </Text>
                    <GlassControl
                      plain
                      icon="close"
                      ink={c.ink}
                      label={m.t("Close details", "إغلاق التفاصيل")}
                      onPress={() => setSnap("peek")}
                    />
                  </View>
                  {!!selected?.workshopAddress && (
                    <DetailRow
                      icon="location-outline"
                      label={selected.workshopAddress}
                      ink={c.ink}
                      accent={accent}
                    />
                  )}
                  {!!selected?.workshopHours && (
                    <DetailRow
                      icon="time-outline"
                      label={selected.workshopHours}
                      ink={c.ink}
                      accent={accent}
                    />
                  )}
                  {!!selected?.specializations.length && (
                    <DetailRow
                      icon="construct-outline"
                      ink={c.ink}
                      accent={accent}
                      label={selected.specializations
                        .flatMap((key) => {
                          const spec = mechanicSpecializations.find(
                            (row) => row[0] === key,
                          );
                          return spec ? [m.t(spec[1], spec[2])] : [];
                        })
                        .join(" · ")}
                    />
                  )}
                  {selected && (
                    <Button
                      compact
                      tone="copper"
                      busy={busy}
                      label={m.t("View workshop", "عرض الورشة")}
                      onPress={openWorkshop}
                    />
                  )}
                  {selected && items.length > 1 && (
                    <Button secondary compact
                      disabled={compared.length === 2 && !compared.some(item => item.userId === selected.userId)}
                      label={compared.some(item => item.userId === selected.userId)
                        ? m.t("Remove from comparison", "أزل من المقارنة")
                        : m.t("Add to comparison", "أضف إلى المقارنة")}
                      onPress={() => setComparisonIds(current => current.includes(selected.userId)
                        ? current.filter(id => id !== selected.userId)
                        : [...current.filter(id => items.some(item => item.userId === id)), selected.userId].slice(0, 2))}
                    />
                  )}
                  {!!compared.length && (
                    <View testID="workshop-comparison" style={{gap:8}}>
                      <Text accessibilityRole="header" style={{color:c.ink,textAlign:m.align,fontSize:m.ar?18:25,
                        fontFamily:m.ar?undefined:'MotexaCormorant'}}>
                        {m.t("Compare workshops", "قارن الورش")}
                      </Text>
                      {compared.length === 1 && <Text style={{color:c.muted,textAlign:m.align}}>
                        {m.t("Choose another workshop on the map to compare.", "اختر ورشة أخرى على الخريطة للمقارنة.")}
                      </Text>}
                      <View style={{flexDirection:m.row,flexWrap:'wrap',gap:8}}>
                        {compared.map(item => <View key={item.userId} style={{flexGrow:1,flexBasis:145,minWidth:0,padding:12,gap:7}}>
                          <WorkshopGlass radius={18}/>
                          <Text style={{color:c.ink,textAlign:m.align,fontWeight:'700'}}>{item.workshopName || item.user.fullName}</Text>
                          <Text style={{color:c.muted,textAlign:m.align}}>
                            {item.rating==null?m.t("No reviews yet","لا توجد تقييمات بعد"):
                              '★ '+number.format(item.rating)+' / 5 · '+number.format(item.ratingCount??0)}
                          </Text>
                          <Text style={{color:c.muted,textAlign:m.align}}>{travel(item)}</Text>
                          {!!item.specializations.length && <Text style={{color:c.muted,textAlign:m.align}}>
                            {item.specializations.flatMap(key => {
                              const spec = mechanicSpecializations.find(row => row[0] === key);
                              return spec ? [m.t(spec[1], spec[2])] : [];
                            }).join(" · ")}
                          </Text>}
                          <Button secondary compact label={m.t("Remove","أزل")}
                            onPress={() => setComparisonIds(current => current.filter(id => id !== item.userId))}/>
                        </View>)}
                      </View>
                    </View>
                  )}
                  {location === "denied" && (
                    <JourneyState
                      kind="error"
                      title={m.t("Location is unavailable", "الموقع غير متاح")}
                      detail={m.t(
                        "Choose a city centre or continue by workshop address.",
                        "اختر وسط المدينة أو تابع حسب عنوان الورشة.",
                      )}
                    />
                  )}
                  {!preview && (
                    <>
                      <Button
                        secondary
                        compact
                        busy={location === "loading"}
                        label={m.t("Use my location", "استخدام موقعي")}
                        onPress={() => void locate()}
                      />
                      <Button
                        secondary
                        compact
                        disabled={cityBusy}
                        label={m.t(
                          "Start from a city centre",
                          "الانطلاق من وسط المدينة",
                        )}
                        onPress={() => setCityPicker((value) => !value)}
                      />
                      {cityPicker && (
                        <View style={{ flexDirection: m.row, gap: 8 }}>
                          {(["nablus", "ramallah"] as const).map((city) => (
                            <View key={city} style={{ flex: 1 }}>
                              <Button
                                secondary
                                compact
                                disabled={cityBusy}
                                label={
                                  city === "nablus"
                                    ? m.t("Nablus", "نابلس")
                                    : m.t("Ramallah", "رام الله")
                                }
                                onPress={() => void chooseCity(city)}
                              />
                            </View>
                          ))}
                        </View>
                      )}
                      {cityError && (
                        <JourneyState
                          kind="error"
                          title={m.t(
                            "City search unavailable",
                            "تعذّر تحديد وسط المدينة",
                          )}
                        />
                      )}
                    </>
                  )}
                </BottomSheetScrollView>
              </BottomSheet>
            </View>
          )}
        </>
      )}
    </View>
  );
  return androidExpoGo ? <WorkshopBlurScope disabled>{content}</WorkshopBlurScope> : content;
}

function GlassControl({
  icon,
  label,
  ink,
  onPress,
  disabled = false,
  plain = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  ink: string;
  onPress: () => void;
  disabled?: boolean;
  plain?: boolean;
}) {
  return (
    <Pressable
      focusVisibleOnly
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: "center",
        alignItems: "center",
        opacity: disabled ? 0.35 : 1,
      }}
    >
      {!plain && <WorkshopGlass radius={22} />}

      <Ionicons name={icon} size={21} color={ink} />
    </Pressable>
  );
}

function DetailRow({
  icon,
  label,
  ink,
  accent,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  ink: string;
  accent: string;
}) {
  const m = useMechanicTheme();

  return (
    <View
      style={{
        flexDirection: m.row,
        alignItems: "center",
        gap: 10,
      }}
    >
      <Ionicons name={icon} size={18} color={accent} />

      <Text
        style={{
          flex: 1,
          fontSize: 13,
          lineHeight: 20,
          color: ink,
          textAlign: m.align,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function WorkshopThumbnail({
  photo,
  sampleIndex,
}: {
  photo?: string | null;
  sampleIndex: number;
}) {
  const m = useMechanicTheme();
  const [loaded, setLoaded] = useState(false);

  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        overflow: "hidden",
        backgroundColor: m.soft,
      }}
    >
      <Image
        source={
          referencePhotos[Math.max(0, sampleIndex) % referencePhotos.length]
        }
        resizeMode="cover"
        accessible={!loaded}
        accessibilityLabel={m.t(
          "Illustrative workshop photo",
          "صورة توضيحية لورشة",
        )}
        style={{
          position: "absolute",
          width: "100%",
          height: "100%",
        }}
      />

      {!!photo && (
        <Image
          source={{ uri: photo }}
          resizeMode="cover"
          accessible={loaded}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(false)}
          accessibilityLabel={m.t("Workshop photo", "صورة الورشة")}
          style={{
            position: "absolute",
            width: "100%",
            height: "100%",
            opacity: loaded ? 1 : 0,
          }}
        />
      )}

      {!loaded && (
        <View
          style={{
            position: "absolute",
            bottom: 5,
            end: 7,
            paddingHorizontal: 6,
            paddingVertical: 3,
            backgroundColor: "#211A1690",
            borderRadius: 7,
          }}
        >
          <Text
            style={{
              fontSize: 8,
              color: "#FFFFFF",
            }}
          >
            {m.t("Illustrative photo", "صورة توضيحية")}
          </Text>
        </View>
      )}
    </View>
  );
}
