import { useState, type ReactNode } from "react";
import { Platform, ScrollView, View } from "react-native";
import * as Haptics from 'expo-haptics';
import Animated,{FadeInDown,ReduceMotion} from 'react-native-reanimated';
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Text,useReducedMotion } from "./MotexaVisual";
import { useMechanicTheme } from "./MechanicUI";
import { WorkshopGlass } from "./design-system/WorkshopGlass";
import { automotiveEditorial as palette } from "./design-system/automotiveEditorial";
import OwnerCarPhotoPicker from "./OwnerCarPhotoPicker";
import Pressable from "./MotionPressable";
import { visitOptions } from "./workshop-visit-time";

const localZone = "Asia/Jerusalem";

const dayKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: localZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const hourKey = new Intl.DateTimeFormat("en", {
  timeZone: localZone,
  hour: "numeric",
  hourCycle: "h23",
});

type Props = {
  scheduledAt?: string;
  photo?: string;
  busy: boolean;
  onSchedule: (v?: string) => void;
  onPhoto: (v?: string) => void;
  beforeAttachment?: ReactNode;
  attachmentInBrief?: boolean;
  concierge?: boolean;
};

export default function WorkshopBookingOptions({
  scheduledAt,
  photo,
  busy,
  onSchedule,
  onPhoto,
  beforeAttachment,
  attachmentInBrief=false,
  concierge=false,
}: Props) {
  const m = useMechanicTheme();
  const reduced=useReducedMotion();

  const [choices] = useState(() => visitOptions());
  const [adding, setAdding] = useState(false);

  const scheduling = Boolean(scheduledAt);

  const accent = m.dark ? "#D8B68D" : "#98734F";

  const surface = m.dark ? "#2D241E" : "#FBF8F3";

  const hairline = m.dark ? "#D4B18B30" : "#98734F25";

  const dates = Array.from(
    new Map(
      choices.map((value) => [dayKey.format(new Date(value)), value]),
    ).entries(),
  );

  const activeDay = scheduledAt
    ? dayKey.format(new Date(scheduledAt))
    : dates[0]?.[0];

  const locale = m.ar ? "ar" : "en";

  const weekday = new Intl.DateTimeFormat(locale, {
    timeZone: localZone,
    weekday: "short",
  });

  const dayNumber = new Intl.DateTimeFormat(locale, {
    timeZone: localZone,
    day: "numeric",
  });

  const month = new Intl.DateTimeFormat(locale, {
    timeZone: localZone,
    month: "short",
  });

  const fullDate = new Intl.DateTimeFormat(locale, {
    timeZone: localZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  const time = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
  });

  const selectedTime = new Intl.DateTimeFormat(locale, {
    timeZone: localZone,
    hour: "numeric",
    minute: "2-digit",
  });

  const attachmentLabel = photo
    ? m.t("Photo attached", "تم إرفاق صورة")
    : m.t(
        "Add a photo of the issue (optional)",
        "إضافة صورة للمشكلة (اختياري)",
      );

  const modes = [
    {
      preferred: false,
      icon: "time-outline",
      title: m.t("Next available", "أقرب وقت متاح"),
    },
    {
      preferred: true,
      icon: "calendar-outline",
      title: m.t("Preferred time", "وقت مفضّل"),
    },
  ] as const;

  return (
    <View style={{ gap: 17 }}>
      <View style={{gap:6}}>
        <Text accessibilityRole="header" style={{fontSize:16,lineHeight:22,fontWeight:"600",color:m.ink,textAlign:m.align}}>
          {m.t("Visit time","موعد الزيارة")}
        </Text>
        {concierge?<View style={{flexDirection:m.row,paddingHorizontal:5,paddingVertical:2}}>
          <WorkshopGlass radius={18}/>
          <View aria-hidden pointerEvents="none" style={{position:'absolute',start:'25%',end:'25%',top:24,height:1,backgroundColor:accent}}/>
          {modes.map(mode=>{
            const active=mode.preferred===scheduling;
            const disabled=busy||(mode.preferred&&!choices.length);
            return <Pressable key={String(mode.preferred)} focusVisibleOnly accessibilityRole="button"
              aria-pressed={active} accessibilityLabel={mode.title} disabled={disabled}
              onPress={()=>{
                if(active)return;
                onSchedule(mode.preferred?scheduledAt||choices[0]:undefined);
                if(Platform.OS!=='web')void Haptics.selectionAsync().catch(()=>{});
              }}
              style={({pressed})=>({flex:1,minWidth:0,minHeight:69,paddingHorizontal:5,paddingVertical:8,
                alignItems:'center',gap:4,
                transform:pressed&&!reduced?[{scale:.98}]:undefined,opacity:disabled?.5:1})}>
              <View style={{width:29,height:29,borderRadius:15,alignItems:'center',justifyContent:'center',
                borderWidth:1,borderColor:accent,backgroundColor:active?palette.night:surface}}>
                <Ionicons aria-hidden name={mode.icon} size={15} color={active?palette.champagne:accent}/>
              </View>
              <Text style={{fontSize:12,lineHeight:16,fontWeight:active?'700':'500',color:active?m.ink:m.muted,textAlign:'center'}}>{mode.title}</Text>
            </Pressable>;
          })}
        </View>:<View style={{flexDirection:m.row,borderBottomWidth:1,borderColor:hairline}}>
          {modes.map(mode=>{
            const active=mode.preferred===scheduling;
            const disabled=busy||(mode.preferred&&!choices.length);
            return <Pressable key={String(mode.preferred)} focusVisibleOnly accessibilityRole="button" aria-pressed={active}
              accessibilityLabel={mode.title} disabled={disabled} onPress={()=>onSchedule(mode.preferred?scheduledAt||choices[0]:undefined)}
              style={{flex:1,minWidth:0,minHeight:48,paddingHorizontal:4,flexDirection:m.row,alignItems:"center",
                justifyContent:"center",gap:7,borderBottomWidth:2,borderColor:active?accent:"transparent",opacity:disabled?.5:1}}>
              <Ionicons aria-hidden name={mode.icon} size={17} color={active?accent:m.muted}/>
              <Text style={{flexShrink:1,fontSize:13,lineHeight:17,fontWeight:active?"700":"500",color:active?m.ink:m.muted,textAlign:"center"}}>
                {mode.title}
              </Text>
            </Pressable>;
          })}
        </View>}
        {!scheduling&&<Text style={{fontSize:11,lineHeight:16,color:m.muted,textAlign:m.align}}>
          {m.t("The workshop will propose a time after reviewing your request.","تقترح الورشة وقتًا بعد مراجعة طلبك.")}
        </Text>}
      </View>

      {/* 02 — EDITORIAL CALENDAR */}

      {scheduling && (
        <Animated.View entering={concierge&&!reduced?FadeInDown.duration(180).reduceMotion(ReduceMotion.System):undefined}
          style={{
            gap: 14,
            paddingTop: 6,
          }}
        >
          <Text accessibilityRole="header" style={{fontSize:14,lineHeight:20,fontWeight:"600",color:m.ink,textAlign:m.align}}>
            {m.t("Choose a date","اختر يوم الزيارة")}
          </Text>

          {/* HORIZONTAL DATE CAROUSEL */}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{
              direction: m.ar ? "rtl" : "ltr",
            }}
            contentContainerStyle={{
              gap: 9,
              paddingVertical: 3,
              paddingHorizontal: 2,
            }}
          >
            {dates.map(([key, value]) => {
              const active = key === activeDay;
              const date = new Date(value);

              return (
                <Pressable
                  key={key}
                  focusVisibleOnly
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: active,
                  }}
                  accessibilityLabel={fullDate.format(date)}
                  disabled={busy}
                  onPress={() => {
                    if (!active) {
                      onSchedule(
                        choices.find(
                          (slot) => dayKey.format(new Date(slot)) === key,
                        ),
                      );
                    }
                  }}
                  style={{
                    width: 72,
                    minHeight: 112,
                    paddingVertical: 12,
                    paddingHorizontal: 5,
                    borderRadius: 24,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    overflow: "hidden",
                    backgroundColor: active
                      ? palette.espresso
                      : m.dark
                        ? "#392E26"
                        : "#F0E9DF",
                  }}
                >
                  {active && (
                    <LinearGradient
                      colors={["#30231C", "#74563F"]}
                      style={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        left: 0,
                        right: 0,
                      }}
                    />
                  )}

                  <Text
                    style={{
                      fontSize: 11,
                      color: active ? palette.champagne : m.muted,
                    }}
                  >
                    {weekday.format(date)}
                  </Text>

                  <Text
                    style={{
                      fontSize: 32,
                      lineHeight: 37,
                      fontFamily: m.ar ? undefined : "MotexaCormorant",
                      fontVariant: ["tabular-nums"],
                      color: active ? palette.ivory : m.ink,
                    }}
                  >
                    {dayNumber.format(date)}
                  </Text>

                  <Text
                    style={{
                      fontSize: 10,
                      color: active ? palette.champagne : m.muted,
                    }}
                  >
                    {month.format(date)}
                  </Text>

                  <View
                    style={{
                      width: active ? 18 : 5,
                      height: 3,
                      borderRadius: 2,
                      backgroundColor: active ? palette.champagne : "#B69C8060",
                    }}
                  />
                </Pressable>
              );
            })}
          </ScrollView>

          <View
            style={{
              height: 1,
              backgroundColor: hairline,
            }}
          />

          {/* 03 — PREFERRED TIME */}

          <View style={{ gap: 5 }}>
            <Text
              accessibilityRole="header"
              style={{
                fontSize: 16,
                fontWeight: "600",
                color: m.ink,
                textAlign: m.align,
              }}
            >
              {m.t("Preferred arrival time", "وقت الوصول المفضّل")}
            </Text>

            <Text
              style={{
                fontSize: 11,
                color: m.muted,
                lineHeight: 18,
                textAlign: m.align,
              }}
            >
              {m.t(
                "Choose the time that suits your day.",
                "اختر الوقت الذي يناسب يومك.",
              )}
            </Text>
          </View>

          <View
            style={{
              flexDirection: m.row,
              gap: 8,
            }}
          >
            {[9, 12, 15].map((hour) => {
              const value = choices.find(
                (slot) =>
                  dayKey.format(new Date(slot)) === activeDay &&
                  Number(hourKey.format(new Date(slot))) === hour,
              );

              const label = time.format(Date.UTC(2000, 0, 1, hour));

              const selected = !!value && value === scheduledAt;

              const period =
                hour === 9
                  ? m.t("Morning", "صباحًا")
                  : hour === 12
                    ? m.t("Midday", "ظهرًا")
                    : m.t("Afternoon", "بعد الظهر");

              return (
                <Pressable
                  key={hour}
                  focusVisibleOnly
                  accessibilityRole="button"
                  accessibilityState={{
                    selected,
                    disabled: !value || busy,
                  }}
                  accessibilityLabel={
                    value
                      ? label
                      : label + " · " + m.t("Unavailable", "غير متاح")
                  }
                  disabled={!value || busy}
                  onPress={() => {
                    if (value) onSchedule(value);
                  }}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    minHeight: 91,
                    borderRadius: 20,
                    paddingHorizontal: 5,
                    paddingVertical: 12,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    opacity: value ? 1 : 0.45,
                    borderWidth: 1,
                    borderColor: selected ? accent : "transparent",
                    backgroundColor: selected
                      ? m.dark
                        ? "#C9A47D30"
                        : "#E8D8C3"
                      : m.dark
                        ? "#392E26"
                        : "#F0E9DF",
                  }}
                >
                  <Ionicons
                    name={
                      selected
                        ? "checkmark-circle"
                        : hour === 9
                          ? "partly-sunny-outline"
                          : "sunny-outline"
                    }
                    size={19}
                    color={accent}
                  />

                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: selected ? "700" : "500",
                      color: value ? m.ink : m.muted,
                      textDecorationLine: value ? "none" : "line-through",
                      textAlign: "center",
                    }}
                  >
                    {label}
                  </Text>

                  <Text
                    style={{
                      fontSize: 9,
                      color: m.muted,
                      textAlign: "center",
                    }}
                  >
                    {period}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {scheduledAt&&(
            <View style={{borderTopWidth:1,borderColor:hairline,paddingTop:12,flexDirection:m.row,alignItems:'center',gap:10}}>
              <Ionicons name="calendar-outline" size={20} color={accent}/>
              <View style={{flex:1,minWidth:0,gap:2}}>
                <Text style={{fontSize:11,color:m.muted,textAlign:m.align}}>{m.t("Requested visit", "موعد الزيارة المطلوب")}</Text>
                <Text style={{fontSize:14,lineHeight:20,fontWeight:"600",color:m.ink,textAlign:m.align}}>
                  {fullDate.format(new Date(scheduledAt))}
                </Text>
              </View>
              <View style={{paddingStart:10,borderStartWidth:1,borderColor:hairline,gap:2}}>
                <Text style={{fontSize:14,fontVariant:["tabular-nums"],color:m.ink,textAlign:m.align}}>
                  {selectedTime.format(new Date(scheduledAt))}
                </Text>
                <Text style={{fontSize:10,color:m.muted,textAlign:m.align}}>{m.t("Palestine time","بتوقيت فلسطين")}</Text>
              </View>
            </View>
          )}

          {/* Confirmation notice */}

          <View
            style={{
              flexDirection: m.row,
              alignItems: "flex-start",
              gap: 8,
            }}
          >
            <Ionicons
              name="information-circle-outline"
              size={17}
              color={accent}
            />

            <Text
              style={{
                flex: 1,
                fontSize: 11,
                lineHeight: 18,
                color: m.muted,
                textAlign: m.align,
              }}
            >
              {m.t(
                "Your preferred time is subject to confirmation by the workshop.",
                "موعد الزيارة المفضّل خاضع لتأكيد الورشة.",
              )}
            </Text>
          </View>
        </Animated.View>
      )}

      {/* EXISTING BOOKING FORM CONTENT */}

      {beforeAttachment}

      {/* 05 — ISSUE PHOTO ATTACHMENT */}

      {!attachmentInBrief&&<View
        style={{
          borderRadius: 26,
          backgroundColor: surface,
          padding: 15,
          gap: 13,
        }}
      >
        <Pressable
          focusVisibleOnly
          accessibilityRole="button"
          accessibilityLabel={attachmentLabel}
          accessibilityState={{
            expanded: adding,
            disabled: busy,
          }}
          disabled={busy}
          onPress={() => setAdding((value) => !value)}
          style={{
            flexDirection: m.row,
            alignItems: "center",
            gap: 13,
            minHeight: 64,
          }}
        >
          <View
            style={{
              width: 58,
              height: 58,
              borderRadius: 22,
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            <LinearGradient
              colors={
                photo
                  ? ["#49372B", "#927353"]
                  : m.dark
                    ? ["#392E26", "#594434"]
                    : ["#E9DCCB", "#DCC8AF"]
              }
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                right: 0,
              }}
            />

            <Ionicons
              name={photo ? "checkmark-circle-outline" : "camera-outline"}
              size={27}
              color={photo ? palette.ivory : accent}
            />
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
                lineHeight: 20,
                fontWeight: "600",
                color: m.ink,
                textAlign: m.align,
              }}
            >
              {photo
                ? m.t("Photo attached", "تم إرفاق الصورة")
                : m.t("Add an issue photo", "أضف صورة للمشكلة")}
            </Text>

            <Text
              style={{
                fontSize: 11,
                lineHeight: 17,
                color: m.muted,
                textAlign: m.align,
              }}
            >
              {photo
                ? m.t("View or update your attachment", "عرض الصورة أو تعديلها")
                : m.t(
                    "Optional · Help the workshop understand the issue",
                    "اختياري · ساعد الورشة على فهم المشكلة",
                  )}
            </Text>
          </View>

          <View
            style={{
              width: 31,
              height: 31,
              borderRadius: 16,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <WorkshopGlass radius={16} />

            <Ionicons
              name={adding ? "chevron-up" : photo ? "chevron-down" : "add"}
              size={19}
              color={accent}
            />
          </View>
        </Pressable>

        {adding && (
          <View
            style={{
              paddingTop: 13,
              borderTopWidth: 1,
              borderColor: hairline,
              gap: 10,
            }}
          >
            <OwnerCarPhotoPicker
              purpose="issue"
              base64={photo}
              removed={false}
              busy={busy}
              onChange={onPhoto}
            />
          </View>
        )}
      </View>}
    </View>
  );
}
