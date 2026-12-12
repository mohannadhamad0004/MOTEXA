import { useState, type ReactNode } from "react";
import { Image, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { Ionicons } from "@expo/vector-icons";

import { BottomSheet, type SheetSnap } from "./design-system/BottomSheet";

import { MotexaJourneyLine } from "./design-system/MotexaJourneyLine";

import {
  WorkshopBlurTarget,
  WorkshopGlass,
} from "./design-system/WorkshopGlass";

import { automotiveEditorial as palette } from "./design-system/automotiveEditorial";

import { Text } from "./MotexaVisual";
import Pressable from "./MotionPressable";
import { useMechanicTheme } from "./MechanicUI";
import type { DriveMapCommand } from "./workshop-map";

type IconName = keyof typeof Ionicons.glyphMap;

type Props = {
  name: string;
  address?: string | null;
  contactName?: string;
  context?: string;
  preview?: boolean;
  workshopPhoto?: string | null;
  minutes?: number;
  kilometers?: string;
  steps: string[];
  stage: number;

  map: (
    height: number,
    command: DriveMapCommand | undefined,
    covered: number,
  ) => ReactNode;

  action?: ReactNode;
  details?: ReactNode;
  alert?: ReactNode;
  onDirections?: () => void;
  onContact?: () => void;
};

export default function SpatialDrive({
  name,
  address,
  contactName,
  context,
  preview,
  minutes,
  kilometers,
  steps,
  stage,
  map,
  action,
  details,
  alert,
  onDirections,
  onContact,
  workshopPhoto,
}: Props) {
  const m = useMechanicTheme();
  const insets = useSafeAreaInsets();
  const viewport = useWindowDimensions();

  const [height, setHeight] = useState(0);
  const [snap, setSnap] = useState<SheetSnap>("peek");

  const [command, setCommand] = useState<DriveMapCommand>();

  const [contentHeight, setContentHeight] = useState(0);

  const [loadedPhoto, setLoadedPhoto] = useState<string | null>(null);

  const arrived = stage === 2;
  const navigating = stage < 2;

  const photoVisible = !!workshopPhoto && loadedPhoto === workshopPhoto;

  const ink = m.dark ? palette.ivory : palette.espresso;

  const accent = m.dark ? "#D8B68D" : "#98734F";

  const surface = m.dark ? "#2D241E" : "#FBF8F3";

  const hairline = m.dark ? "#D8B68D30" : "#98734F25";

  const h = height || viewport.height;
  const bottom = insets.bottom + 8;

  const full = Math.max(0, h - insets.top - bottom - 105);

  const peek = Math.max(0,Math.min(full-2,32+(contentHeight||164)));

  const half = Math.max(0,Math.min(full-1,Math.max(peek+110,full*.60)));

  const covered = snap === "peek" ? peek : snap === "half" ? half : full;

  const send = (action: DriveMapCommand["action"]) =>
    setCommand((prev) => ({
      id: (prev?.id || 0) + 1,
      action,
    }));

  const time = new Intl.NumberFormat(m.ar ? "ar" : "en").format(minutes ?? 0);

  const control = (
    icon: IconName,
    label: string,
    onPress: () => void,
    glass = true,
  ) => (
    <Pressable
      focusVisibleOnly
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: 46,
        height: 46,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {glass && <WorkshopGlass radius={23} />}

      <Ionicons name={icon} size={21} color={ink} />
    </Pressable>
  );

  return (
    <View
      testID="spatial-gps-screen"
      style={{
        flex: 1,
        backgroundColor: surface,
      }}
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      {/* 01 — EDGE-TO-EDGE MAP */}

      <WorkshopBlurTarget>
        {height > 0 && map(h, command, covered + bottom + 12)}
      </WorkshopBlurTarget>

      {/* TOP MAP GRADIENT */}

      <LinearGradient
        pointerEvents="none"
        colors={
          m.dark ? ["#211A16B0", "#211A1600"] : ["#FAF7F2D0", "#FAF7F200"]
        }
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: insets.top + 140,
        }}
      />

      <View pointerEvents="box-none" style={{position:"absolute",top:insets.top+88,start:16,end:16,zIndex:2,alignItems:m.ar?"flex-end":"flex-start"}}>
        <View style={{paddingHorizontal:12,paddingVertical:8,flexDirection:m.row,alignItems:"center",gap:7}}>
          <WorkshopGlass radius={17}/>
          <Ionicons aria-hidden name={arrived?"flag-outline":"navigate-outline"} size={15} color={accent}/>
          <Text style={{fontSize:11,fontWeight:"600",color:ink}}>
            {preview?m.t("Saved route preview","معاينة مسار محفوظ"):
              arrived?m.t("Destination reached","تم الوصول إلى الوجهة"):m.t("Workshop navigation","الملاحة إلى الورشة")}
          </Text>
        </View>
      </View>

      {snap==="peek"&&h-(insets.top+145)-(peek+bottom)>56&&(
        <View style={{position:"absolute",end:16,bottom:peek+bottom+10,zIndex:2,flexDirection:m.row,alignItems:"center"}}>
          <WorkshopGlass radius={24}/>
          {control("locate-outline",m.t("Center map","توسيط الخريطة"),()=>send("recenter"),false)}
          {control("map-outline",m.t("Fit the route","إظهار المسار كاملاً"),()=>send("fit"),false)}
          <View aria-hidden style={{width:1,height:19,backgroundColor:hairline}}/>
          {control("remove",m.t("Zoom out","تصغير الخريطة"),()=>send("zoom-out"),false)}
          {control("add",m.t("Zoom in","تكبير الخريطة"),()=>send("zoom-in"),false)}
        </View>
      )}

      {/* 04 — ORIGINAL NAVIGATION ALERTS */}

      {!!alert && (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            top: insets.top + 132,
            start: 16,
            end: 16,
            zIndex: 3,
          }}
        >
          {alert}
        </View>
      )}

      {/* 05 — SPATIAL NAVIGATION SHEET */}

      {full>3 && (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            start: 8,
            end: 8,
            bottom,
            height: full,
            zIndex: 4,
          }}
        >
          <BottomSheet
            snap={snap}
            onSnap={setSnap}
            heights={[peek, half, full]}
            handleLabel={m.t("Expand trip details", "توسيع تفاصيل الرحلة")}
          >
            <BottomSheetScrollView showsVerticalScrollIndicator={false}>
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingBottom: 12,
                  gap: 9,
                }}
                onLayout={(event) =>
                  setContentHeight(event.nativeEvent.layout.height)
                }
              >
                {/* 06 — ARRIVAL EXPERIENCE */}

                {arrived && (
                  <View
                    style={{
                      height: Math.min(164,Math.max(116,h*.22)),
                      borderRadius: 27,
                      overflow: "hidden",
                      backgroundColor: palette.espresso,
                    }}
                  >
                    <Image
                      accessible={!photoVisible}
                      accessibilityLabel={m.t(
                        "Illustrative workshop photo",
                        "صورة توضيحية لورشة",
                      )}
                      source={require("../../assets/images/mechanic-care-workshop-hyundai.jpg")}
                      resizeMode="cover"
                      style={{
                        position: "absolute",
                        width: "100%",
                        height: "100%",
                      }}
                    />

                    {!!workshopPhoto && (
                      <Image
                        key={workshopPhoto}
                        source={{
                          uri: workshopPhoto,
                        }}
                        accessibilityLabel={name}
                        resizeMode="cover"
                        onLoad={() => setLoadedPhoto(workshopPhoto)}
                        onError={() => setLoadedPhoto(null)}
                        style={{
                          position: "absolute",
                          width: "100%",
                          height: "100%",
                          opacity: photoVisible ? 1 : 0,
                        }}
                      />
                    )}

                    <LinearGradient
                      pointerEvents="none"
                      colors={["#211A1610", "#211A1600", "#211A16ED"]}
                      locations={[0, 0.35, 1]}
                      style={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        left: 0,
                        right: 0,
                      }}
                    />

                    {/* Arrival confirmation */}

                    <View
                      style={{
                        position: "absolute",
                        top: 13,
                        start: 13,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        flexDirection: m.row,
                        alignItems: "center",
                        gap: 7,
                      }}
                    >
                      <WorkshopGlass smoked radius={20} />

                      <Ionicons
                        name="checkmark-circle-outline"
                        size={18}
                        color={palette.champagne}
                      />

                      <Text
                        style={{
                          fontSize: 11,
                          color: palette.ivory,
                          fontWeight: "600",
                        }}
                      >
                        {preview
                          ? m.t("Arrival preview", "معاينة الوصول")
                          : m.t("Destination reached", "تم الوصول")}
                      </Text>
                    </View>

                    <View
                      style={{
                        position: "absolute",
                        bottom: 17,
                        start: 17,
                        end: 17,
                        gap: 5,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 9,
                          color: palette.champagne,
                          letterSpacing: m.ar ? 0 : 1.8,
                          textAlign: m.align,
                        }}
                      >
                        {m.t("YOUR DESTINATION", "وجهتك")}
                      </Text>

                      <Text
                        testID="workshop-drive-readout"
                        style={{
                          fontSize: m.ar ? 28 : 38,
                          lineHeight: m.ar ? 36 : 41,
                          fontFamily: m.ar ? undefined : "MotexaCormorant",
                          color: palette.ivory,
                          textAlign: m.align,
                        }}
                      >
                        {steps[stage]}
                      </Text>

                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 12,
                          color: palette.ivory,
                          fontWeight: "600",
                          textAlign: m.align,
                        }}
                      >
                        {address || name}
                      </Text>

                      {!photoVisible && (
                        <Text
                          style={{
                            fontSize: 9,
                            color: palette.champagne,
                            textAlign: m.align,
                          }}
                        >
                          {m.t(
                            "Illustrative workshop photo",
                            "صورة توضيحية لورشة",
                          )}
                        </Text>
                      )}
                    </View>
                  </View>
                )}

                {!arrived&&<View style={{flexDirection:m.row,alignItems:'center',gap:12,
                  borderBottomWidth:1,borderColor:hairline,paddingBottom:10}}>
                  <View style={{flex:1,minWidth:0,gap:3}}>
                    <Text style={{fontSize:11,lineHeight:16,color:m.muted,textAlign:m.align}}>
                      {stage>2?m.t('Workshop status','حالة الورشة'):m.t('Time to arrival','الوقت المتبقّي للوصول')}
                    </Text>
                    <View style={{flexDirection:m.row,alignItems:'baseline',gap:5}}>
                      <Text testID="workshop-drive-readout" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65}
                        style={{flexShrink:1,fontSize:stage>2?28:45,lineHeight:stage>2?34:50,color:ink,
                          textAlign:m.align,fontFamily:m.ar?undefined:'MotexaCormorant',fontVariant:['tabular-nums']}}>
                        {stage>2?steps[stage]:minutes==null?'—':time}
                      </Text>
                      {navigating&&minutes!=null&&<Text style={{color:m.muted,fontSize:12}}>{m.t('min','دقيقة')}</Text>}
                    </View>
                  </View>
                  {!!kilometers&&navigating&&<View style={{minWidth:84,borderStartWidth:1,borderColor:hairline,paddingStart:14,gap:4}}>
                    <Text style={{color:m.muted,fontSize:11,textAlign:m.align}}>{m.t('Remaining','المسافة المتبقية')}</Text>
                    <Text style={{fontSize:19,lineHeight:24,fontWeight:'600',color:ink,textAlign:m.align,fontVariant:['tabular-nums']}}>
                      {kilometers+' '+m.t('km','كم')}
                    </Text>
                  </View>}
                </View>}

                {/* 08 — DESTINATION AND QUICK ACTIONS */}

                <View
                  style={{
                    flexDirection: m.row,
                    alignItems: "center",
                    gap: 9,
                  }}
                >
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 19,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: m.dark ? "#D8B68D20" : "#E9DCCB",
                    }}
                  >
                    <Ionicons
                      name="storefront-outline"
                      size={21}
                      color={accent}
                    />
                  </View>

                  <View
                    style={{
                      flex: 1,
                      minWidth: 0,
                      gap: 4,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 9,
                        color: m.muted,
                        textAlign: m.align,
                      }}
                    >
                      {m.t("Destination", "الوجهة")}
                    </Text>

                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 14,
                        fontWeight: "700",
                        color: ink,
                        textAlign: m.align,
                      }}
                    >
                      {name}
                    </Text>

                    {!!contactName && (
                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 10,
                          color: m.muted,
                          textAlign: m.align,
                        }}
                      >
                        {contactName}
                      </Text>
                    )}
                  </View>

                  {!!onContact && control("call-outline", m.t("Call workshop", "اتصل بالورشة"), onContact, false)}
                  {!!onDirections && control("navigate-outline", m.t("Directions", "الاتجاهات"), onDirections, false)}
                  <Pressable
                    focusVisibleOnly
                    accessibilityRole="button"
                    accessibilityLabel={m.t(
                      "Workshop details",
                      "تفاصيل الورشة",
                    )}
                    accessibilityState={{
                      expanded: snap !== "peek",
                    }}
                    onPress={() => setSnap(snap === "peek" ? "half" : "peek")}
                    style={{
                      width: 44,
                      height: 44,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <WorkshopGlass radius={22} />

                    <Ionicons
                      name={snap === "peek" ? "chevron-up" : "chevron-down"}
                      size={20}
                      color={accent}
                    />
                  </Pressable>
                </View>

                {/* Original journey action */}

                {action}
              </View>

              {/* 09 — EXPANDED JOURNEY DETAILS */}

              <View
                style={{
                  paddingHorizontal: 17,
                  paddingBottom: 25,
                  gap: 17,
                }}
              >
                <View
                  style={{
                    height: 1,
                    backgroundColor: hairline,
                  }}
                />

                <View style={{ gap: 6 }}>
                  <Text
                    style={{
                      fontSize: 9,
                      color: accent,
                      letterSpacing: m.ar ? 0 : 1.6,
                      textAlign: m.align,
                    }}
                  >
                    {m.t("MOTEXA JOURNEY", "رحلة موتيكسا")}
                  </Text>

                  <Text
                    accessibilityRole="header"
                    style={{
                      fontSize: m.ar ? 24 : 31,
                      lineHeight: m.ar ? 32 : 36,
                      fontFamily: m.ar ? undefined : "MotexaCormorant",
                      color: ink,
                      textAlign: m.align,
                    }}
                  >
                    {m.t("Your journey.", "رحلتك.")}
                  </Text>
                </View>

                <MotexaJourneyLine
                  labels={[
                    m.t("Discovery", "اختيار الورشة"),
                    m.t("Request", "إرسال الطلب"),
                    ...steps,
                  ]}
                  stage={stage + 2}
                />

                {snap !== "peek" && (
                  <View
                    style={{
                      borderRadius: 24,
                      padding: 15,
                      backgroundColor: surface,
                      gap: 12,
                    }}
                  >
                    <Text
                      accessibilityRole="header"
                      style={{
                        fontSize: 16,
                        fontWeight: "600",
                        color: ink,
                        textAlign: m.align,
                      }}
                    >
                      {m.t("Workshop details", "تفاصيل الورشة")}
                    </Text>

                    {!!address && (
                      <DriveDetail
                        icon="location-outline"
                        label={m.t("Address", "العنوان")}
                        value={address}
                      />
                    )}

                    {!!contactName && (
                      <DriveDetail
                        icon="person-outline"
                        label={m.t("Workshop contact", "مسؤول التواصل")}
                        value={contactName}
                      />
                    )}

                    {!!context && (
                      <DriveDetail
                        icon="information-circle-outline"
                        label={m.t("Journey information", "معلومات الرحلة")}
                        value={context}
                      />
                    )}
                  </View>
                )}

                {/* Original extended details */}

                {details}
              </View>
            </BottomSheetScrollView>
          </BottomSheet>
        </View>
      )}
    </View>
  );
}

/* FLOATING ACTION BUTTON */


function DriveDetail({
  icon,
  label,
  value,
}: {
  icon: IconName;
  label: string;
  value: string;
}) {
  const m = useMechanicTheme();

  return (
    <View
      style={{
        flexDirection: m.row,
        alignItems: "flex-start",
        gap: 11,
      }}
    >
      <View
        style={{
          width: 39,
          height: 39,
          borderRadius: 19,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: m.dark ? "#D8B68D20" : "#E9DCCB",
        }}
      >
        <Ionicons name={icon} size={18} color={m.bronze} />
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
            fontSize: 10,
            color: m.muted,
            textAlign: m.align,
          }}
        >
          {label}
        </Text>

        <Text
          style={{
            fontSize: 13,
            lineHeight: 21,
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
