import { useState } from "react";
import { Image, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMechanicTheme } from "./MechanicUI";
import { Text } from "./MotexaVisual";
import { WorkshopGlass } from "./design-system/WorkshopGlass";
import { automotiveEditorial as palette } from "./design-system/automotiveEditorial";
import { MapView } from "./design-system/MapView";
import { previewWorkshopRoute, workshopPreviewMap } from "./data/mock";
import { mechanicSpecializations } from "./mechanic-api";
import { workshopPoint } from "./workshop-directions";
import type { WorkshopProfileRoute } from "./WorkshopProfile";
import type { OwnerMechanic } from "./OwnerTypes";
import Pressable from "./MotionPressable";

type Section = "expertise" | "location" | "reviews";

type IconName = keyof typeof Ionicons.glyphMap;

const fallback = require("../../assets/images/mechanic-care-workshop-hyundai.jpg");

const illustrativeDetail = require("../../assets/images/owner-workshop-engine-fring-6870298.jpg");

type Props = {
  workshop: OwnerMechanic;
  preview: boolean;
  journey?: WorkshopProfileRoute;
};

export default function SpatialWorkshopProfile({
  workshop,
  preview,
  journey,
}: Props) {
  return (
    <WorkshopProfileContent
      key={workshop.userId}
      workshop={workshop}
      preview={preview}
      journey={journey}
    />
  );
}

function WorkshopProfileContent({ workshop, preview, journey }: Props) {
  const m = useMechanicTheme();
  const viewport = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const [loadedPhoto, setLoadedPhoto] = useState<string | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [section, setSection] = useState<Section>("expertise");
  const [spec, setSpec] = useState("");

  const title = workshop.workshopName || workshop.user.fullName;

  const address = workshop.workshopAddress || workshop.city;

  const point = workshopPoint(
    workshop.workshopLatitude,
    workshop.workshopLongitude,
  );

  const trip = preview ? previewWorkshopRoute(workshop.userId) : journey?.trip;

  const photos = [
    ...new Set([workshop.workshopPhoto, ...(workshop.workshopPhotos || [])]),
  ].filter((uri): uri is string => !!uri && (uri.startsWith("/photos/") || /^https:\/\//i.test(uri)));

  const galleryCount = photos.length || (preview ? 2 : 1);

  const activeIndex = Math.min(photoIndex, galleryCount - 1);

  const candidate = photos[activeIndex];

  const photo = candidate && candidate !== failedPhoto ? candidate : undefined;

  const photoLoaded = !!photo && loadedPhoto === photo;

  const specialties = workshop.specializations.flatMap((key) => {
    const definition = mechanicSpecializations.find((item) => item[0] === key);

    return definition ? [m.t(definition[1], definition[2])] : [];
  });

  const field = m.dark ? "#211A16" : "#F5F2ED";

  const surface = m.dark ? "#2D241E" : "#FBF8F3";

  const accent = m.dark ? "#D8B68D" : "#98734F";

  const hairline = m.dark ? "#D4B18B24" : "#98734F25";

  const heroHeight = Math.min(410, Math.max(330, viewport.height * 0.46 + insets.top));

  const number = new Intl.NumberFormat(m.ar ? "ar" : "en", {
    maximumFractionDigits: 1,
  });

  const tabs = [
    {
      id: "expertise",
      label: m.t("Expertise", "التخصصات"),
      icon: "construct-outline",
    },
    {
      id: "location",
      label: m.t("Location", "الموقع"),
      icon: "navigate-outline",
    },
    {
      id: "reviews",
      label: m.t("Reviews", "التقييمات"),
      icon: "star-outline",
    },
  ] as const;

  function changePhoto(offset: number) {
    const next = activeIndex + offset;

    if (next < 0 || next >= galleryCount) return;

    setFailedPhoto(null);
    setPhotoIndex(next);
  }

  return (
    <View
      testID="owner-mechanic-profile"
      style={{
        backgroundColor: field,
        paddingBottom: 24,
      }}
    >
      {/* 01 — IMMERSIVE WORKSHOP GALLERY */}

      <View
        style={{
          height: heroHeight,
          backgroundColor: palette.espresso,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <Image
          testID="workshop-editorial-photo"
          source={
            preview && activeIndex % 2 === 1 ? illustrativeDetail : fallback
          }
          resizeMode="cover"
          accessible={!photoLoaded}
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
            key={photo}
            source={{ uri: photo }}
            resizeMode="cover"
            accessible={photoLoaded}
            accessibilityLabel={title}
            onLoad={() => setLoadedPhoto(photo)}
            onError={() => setFailedPhoto(photo)}
            style={{
              position: "absolute",
              width: "100%",
              height: "100%",
              opacity: photoLoaded ? 1 : 0,
            }}
          />
        )}

        <LinearGradient
          pointerEvents="none"
          colors={["#211A1650", "#211A1600", "#211A1660", "#211A16F5"]}
          locations={[0, 0.28, 0.58, 1]}
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
          }}
        />

        {/* Editorial gallery label */}

        <View
          style={{
            position: "absolute",
            top: insets.top + 78,
            start: 20,
            end: 20,
            flexDirection: m.row,
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View
            style={{
              paddingHorizontal: 13,
              paddingVertical: 9,
              flexDirection: m.row,
              alignItems: "center",
              gap: 7,
            }}
          >
            <WorkshopGlass smoked radius={20} />

            <View
              style={{
                width: 16,
                height: 1,
                backgroundColor: palette.champagne,
              }}
            />

            <Text
              style={{
                fontSize: 9,
                letterSpacing: m.ar ? 0 : 1.8,
                color: palette.ivory,
              }}
            >
              {m.t("MOTEXA COLLECTION", "مجموعة موتيكسا")}
            </Text>
          </View>

          {galleryCount > 1 && (
            <View
              style={{
                paddingHorizontal: 12,
                paddingVertical: 9,
              }}
            >
              <WorkshopGlass smoked radius={18} />

              <Text
                style={{
                  color: palette.ivory,
                  fontSize: 11,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {number.format(activeIndex + 1) +
                  " / " +
                  number.format(galleryCount)}
              </Text>
            </View>
          )}
        </View>

        {/* Floating gallery navigation */}

        {galleryCount > 1 && (
          <View
            style={{
              position: "absolute",
              top: Math.max(insets.top+116,heroHeight*.35),
              end: 17,
              padding: 4,
              gap: 3,
            }}
          >
            <WorkshopGlass smoked radius={27} />

            <Pressable
              focusVisibleOnly
              accessibilityRole="button"
              accessibilityLabel={m.t("Previous photo", "الصورة السابقة")}
              disabled={activeIndex === 0}
              onPress={() => changePhoto(-1)}
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                alignItems: "center",
                justifyContent: "center",
                opacity: activeIndex === 0 ? 0.35 : 1,
              }}
            >
              <Ionicons
                name={m.ar ? "chevron-forward" : "chevron-back"}
                size={20}
                color={palette.ivory}
              />
            </Pressable>

            <View
              style={{
                height: 1,
                marginHorizontal: 10,
                backgroundColor: "#FFFFFF30",
              }}
            />

            <Pressable
              focusVisibleOnly
              accessibilityRole="button"
              accessibilityLabel={m.t("Next photo", "الصورة التالية")}
              disabled={activeIndex === galleryCount - 1}
              onPress={() => changePhoto(1)}
              style={{
                width: 42,
                height: 42,
                borderRadius: 21,
                alignItems: "center",
                justifyContent: "center",
                opacity: activeIndex === galleryCount - 1 ? 0.35 : 1,
              }}
            >
              <Ionicons
                name={m.ar ? "chevron-back" : "chevron-forward"}
                size={20}
                color={palette.ivory}
              />
            </Pressable>
          </View>
        )}

        {/* Editorial workshop identity */}

        <View
          style={{
            position: "absolute",
            bottom: 65,
            start: 24,
            end: 24,
            gap: 7,
          }}
        >
          <Text
            style={{
              color: palette.champagne,
              fontSize: 10,
              letterSpacing: m.ar ? 0 : 2.4,
              textAlign: m.align,
            }}
          >
            {m.t("WORKSHOP PROFILE", "ملف الورشة")}
          </Text>

          <Text
            accessibilityRole="header"
            numberOfLines={2}
            style={{
              fontFamily: m.ar ? undefined : "MotexaCormorant",
              fontSize: m.ar ? 35 : 45,
              lineHeight: m.ar ? 43 : 46,
              color: palette.ivory,
              textAlign: m.align,
            }}
          >
            {title}
          </Text>

          {!!address && (
            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                gap: 6,
              }}
            >
              <Ionicons
                name="location-outline"
                size={15}
                color={palette.champagne}
              />

              <Text
                numberOfLines={2}
                style={{
                  flex: 1,
                  fontSize: 12,
                  color: "#E5D9CA",
                  textAlign: m.align,
                }}
              >
                {address}
              </Text>
            </View>
          )}

          {!photoLoaded && (
            <Text
              style={{
                fontSize: 9,
                color: "#D8C4AE",
                textAlign: m.align,
              }}
            >
              {m.t("Illustrative workshop photo", "صورة توضيحية لورشة")}
            </Text>
          )}

          {galleryCount > 1 && (
            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                gap: 5,
              }}
            >
              {Array.from({ length: galleryCount }, (_, index) => (
                <Pressable
                  key={index}
                  focusVisibleOnly
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: activeIndex === index,
                  }}
                  accessibilityLabel={
                    m.t("Workshop photo ", "صورة الورشة ") + (index + 1)
                  }
                  onPress={() => {
                    setFailedPhoto(null);
                    setPhotoIndex(index);
                  }}
                  style={{
                    minWidth: 28,
                    height: 44,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{
                      height: 3,
                      width: activeIndex === index ? 26 : 7,
                      borderRadius: 2,
                      backgroundColor:
                        activeIndex === index ? palette.champagne : "#FFFFFF60",
                    }}
                  />
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </View>

      <View style={{marginTop:-26,marginStart:16,marginEnd:30,paddingHorizontal:14,paddingVertical:10,zIndex:2,
        flexDirection:m.row,alignItems:'center',gap:12}}>
        <WorkshopGlass radius={20}/>
        <View style={{flex:1,minWidth:0,gap:3}}>
          <Text style={{fontSize:10,color:m.muted,textAlign:m.align}}>{m.t("Workshop contact","مسؤول التواصل في الورشة")}</Text>
          <Text style={{fontSize:15,lineHeight:21,fontWeight:"600",color:m.ink,textAlign:m.align}}>{workshop.user.fullName}</Text>
          {workshop.openNow!=null&&<Text style={{fontSize:11,color:m.muted,textAlign:m.align}}>
            {workshop.openNow?m.t("Open now","مفتوحة الآن"):m.t("Closed now","مغلقة الآن")}
          </Text>}
        </View>
        {workshop.rating!=null&&<View style={{borderStartWidth:1,borderColor:hairline,paddingStart:12,alignItems:"center"}}>
          <Text style={{fontSize:18,lineHeight:23,fontWeight:"600",color:m.ink,fontVariant:["tabular-nums"]}}>
            {"★ "+number.format(workshop.rating)}
          </Text>
          {workshop.ratingCount!=null&&<Text style={{fontSize:10,color:m.muted}}>
            {number.format(workshop.ratingCount)+" "+m.t("ratings","تقييمات")}
          </Text>}
        </View>}
      </View>
      <View style={{paddingHorizontal:20,paddingTop:12,gap:18}}>
        {/* 04 — WORKSHOP METRICS */}

        {(workshop.yearsOfExperience != null || trip) && (
          <View
            style={{
              flexDirection: m.row,
              alignItems: "stretch",
              paddingVertical: 16,
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderColor: hairline,
            }}
          >
            {workshop.yearsOfExperience != null && (
              <ProfileMetric
                icon="ribbon-outline"
                value={number.format(workshop.yearsOfExperience)}
                label={m.t("Years of experience", "سنوات الخبرة")}
                accent={accent}
              />
            )}

            {workshop.yearsOfExperience != null && trip && (
              <View
                style={{
                  width: 1,
                  backgroundColor: hairline,
                }}
              />
            )}

            {!!trip && (
              <>
                <ProfileMetric
                  icon="time-outline"
                  value={number.format(trip.minutes)}
                  unit={m.t("min", "دقيقة")}
                  label={m.t("Estimated drive", "مدة القيادة")}
                  accent={accent}
                />

                <View
                  style={{
                    width: 1,
                    backgroundColor: hairline,
                  }}
                />

                <ProfileMetric
                  icon="navigate-outline"
                  value={number.format(trip.meters / 1000)}
                  unit={m.t("km", "كم")}
                  label={m.t("Route distance", "مسافة الطريق")}
                  accent={accent}
                />
              </>
            )}
          </View>
        )}

        {/* 05 — FLOATING SECTION NAVIGATION */}

        <View
          accessibilityRole="tablist"
          style={{
            flexDirection: m.row,
            padding: 5,
            gap: 3,
            borderRadius: 24,
          }}
        >
          <WorkshopGlass radius={24} />

          {tabs.map((tab) => {
            const active = section === tab.id;

            return (
              <Pressable
                key={tab.id}
                focusVisibleOnly
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{
                  selected: active,
                }}
                onPress={() => setSection(tab.id)}
                style={{
                  flex: 1,
                  minHeight: 62,
                  borderRadius: 19,
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 5,
                  backgroundColor: active
                    ? m.dark
                      ? "#C9A47D26"
                      : "#E9DCCB"
                    : "transparent",
                }}
              >
                <Ionicons
                  name={tab.icon}
                  size={20}
                  color={active ? accent : m.muted}
                />

                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: active ? "700" : "500",
                    color: active ? m.ink : m.muted,
                  }}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* 06 — EXPERTISE */}

        {section === "expertise" && (
          <View style={{ gap: 17 }}>
            <EditorialHeading
              eyebrow={m.t("THE EXPERTISE", "الخبرة الفنية")}
              title={m.t("Workshop expertise", "تخصصات الورشة")}
              accent={accent}
            />

            {!!specialties.length && (
              <View
                style={{
                  flexDirection: m.row,
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                {specialties.map((value) => {
                  const active = spec === value;

                  return (
                    <Pressable
                      key={value}
                      focusVisibleOnly
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: active,
                      }}
                      onPress={() => setSpec(active ? "" : value)}
                      style={{
                        minHeight: 46,
                        paddingHorizontal: 14,
                        borderRadius: 18,
                        flexDirection: m.row,
                        alignItems: "center",
                        gap: 7,
                        backgroundColor: active
                          ? m.dark
                            ? "#C9A47D30"
                            : "#E8D8C3"
                          : surface,
                      }}
                    >
                      <Ionicons
                        name={active ? "checkmark-circle" : "construct-outline"}
                        size={15}
                        color={accent}
                      />

                      <Text
                        style={{
                          fontSize: 12,
                          color: m.ink,
                          fontWeight: "600",
                        }}
                      >
                        {value}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View
              style={{
                flexDirection: m.row,
                alignItems: "flex-start",
                gap: 12,
                paddingVertical: 8,
              }}
            >
              <View
                style={{
                  width: 2,
                  alignSelf: "stretch",
                  borderRadius: 1,
                  backgroundColor: accent,
                }}
              />

              <Text
                style={{
                  flex: 1,
                  fontSize: 14,
                  lineHeight: 24,
                  color: m.muted,
                  textAlign: m.align,
                }}
              >
                {spec
                  ? m.t(
                      "Mention " +
                        spec.toLowerCase() +
                        " in your request so the workshop can prepare.",
                      "اذكر هذا التخصص في طلبك حتى تجهّز الورشة للزيارة.",
                    )
                  : workshop.experienceSummary ||
                    m.t(
                      "Describe what you noticed so the workshop can prepare for your visit.",
                      "صِف ما لاحظته حتى تجهّز الورشة لزيارتك.",
                    )}
              </Text>
            </View>

            {/* Secondary automotive photograph */}

            <View
              style={{
                height: 150,
                borderRadius: 24,
                overflow: "hidden",
                backgroundColor: palette.espresso,
              }}
            >
              <Image
                source={illustrativeDetail}
                resizeMode="cover"
                accessibilityLabel={m.t(
                  "Illustrative automotive service photo",
                  "صورة توضيحية لصيانة السيارات",
                )}
                style={{
                  position: "absolute",
                  width: "100%",
                  height: "100%",
                }}
              />

              <LinearGradient
                pointerEvents="none"
                colors={["#211A1600", "#211A16E0"]}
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
                  position: "absolute",
                  bottom: 15,
                  start: 17,
                  end: 17,
                  gap: 5,
                }}
              >
                <Text
                  style={{
                    color: palette.champagne,
                    fontSize: 9,
                    letterSpacing: m.ar ? 0 : 1.8,
                    textAlign: m.align,
                  }}
                >
                  {m.t("AUTOMOTIVE CARE", "العناية بالسيارات")}
                </Text>

                <Text
                  style={{
                    color: palette.ivory,
                    fontSize: 24,
                    fontFamily: m.ar ? undefined : "MotexaCormorant",
                    textAlign: m.align,
                  }}
                >
                  {m.t("Every detail matters.", "كل تفصيل مهم.")}
                </Text>

                <Text
                  style={{
                    color: "#D8C4AE",
                    fontSize: 9,
                    textAlign: m.align,
                  }}
                >
                  {m.t("Illustrative photo", "صورة توضيحية")}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* 07 — LOCATION AND ROUTE */}

        {section === "location" && (
          <View style={{ gap: 16 }}>
            <EditorialHeading
              eyebrow={m.t("YOUR DESTINATION", "وجهتك")}
              title={m.t("Address and hours", "العنوان وساعات العمل")}
              accent={accent}
            />

            {point && (
              <View
                style={{
                  borderRadius: 27,
                  overflow: "hidden",
                  backgroundColor: surface,
                }}
              >
                <MapView
                  pins={[
                    {
                      id: workshop.userId,
                      point,
                      name: title,
                      rating: workshop.rating,
                    },
                  ]}
                  selectedId={workshop.userId}
                  origin={
                    preview
                      ? workshopPreviewMap.origin
                      : journey?.origin || null
                  }
                  route={trip?.route}
                  offlineRoad={preview ? workshopPreviewMap.roads : undefined}
                  onSelect={() => {}}
                />
              </View>
            )}

            {!!address && (
              <InformationRow
                icon="location-outline"
                label={m.t("Workshop address", "عنوان الورشة")}
                value={address}
                accent={accent}
              />
            )}

            {!!workshop.workshopHours && (
              <InformationRow
                icon="time-outline"
                label={m.t("Working hours", "ساعات العمل")}
                value={workshop.workshopHours}
                accent={accent}
              />
            )}

            {!!trip && (
              <InformationRow
                icon="navigate-outline"
                label={m.t(
                  preview ? "Saved route preview" : "Estimated route",
                  preview ? "معاينة المسار المحفوظ" : "المسار التقديري",
                )}
                value={
                  number.format(trip.minutes) +
                  " " +
                  m.t("min", "دقيقة") +
                  " · " +
                  number.format(trip.meters / 1000) +
                  " " +
                  m.t("km", "كم")
                }
                accent={accent}
              />
            )}

            <View
              style={{
                flexDirection: m.row,
                alignItems: "center",
                padding: 15,
                borderRadius: 20,
                gap: 10,
                backgroundColor: surface,
              }}
            >
              <Ionicons name="lock-closed-outline" size={18} color={accent} />

              <Text
                style={{
                  flex: 1,
                  fontSize: 12,
                  lineHeight: 19,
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
        )}

        {/* 08 — CUSTOMER REVIEWS */}

        {section === "reviews" && (
          <View style={{ gap: 19 }}>
            <EditorialHeading
              eyebrow={m.t("CUSTOMER EXPERIENCE", "تجربة العملاء")}
              title={m.t("From other drivers.", "من تجارب السائقين.")}
              accent={accent}
            />

            {workshop.rating != null && (
              <View
                style={{
                  flexDirection: m.row,
                  alignItems: "center",
                  gap: 18,
                  padding: 19,
                  borderRadius: 26,
                  backgroundColor: surface,
                }}
              >
                <Text
                  style={{
                    fontSize: 49,
                    lineHeight: 54,
                    color: m.ink,
                    fontFamily: "MotexaCormorant",
                  }}
                >
                  {number.format(workshop.rating)}
                </Text>

                <View
                  style={{
                    flex: 1,
                    gap: 7,
                  }}
                >
                  <View
                    style={{
                      flexDirection: m.row,
                      gap: 4,
                    }}
                  >
                    {[1, 2, 3, 4, 5].map((star) => {
                      const rating = workshop.rating ?? 0;

                      return (
                        <Ionicons
                          key={star}
                          name={
                            rating >= star
                              ? "star"
                              : rating >= star - 0.5
                                ? "star-half"
                                : "star-outline"
                          }
                          size={17}
                          color={accent}
                        />
                      );
                    })}
                  </View>

                  <Text
                    style={{
                      fontSize: 12,
                      color: m.muted,
                      textAlign: m.align,
                    }}
                  >
                    {m.t("Overall workshop rating", "التقييم العام للورشة")}
                  </Text>
                </View>
              </View>
            )}

            {workshop.workshopReviews?.length ? (
              workshop.workshopReviews.map((review) => (
                <View
                  key={review.id}
                  style={{
                    gap: 12,
                    paddingBottom: 17,
                    borderBottomWidth: 1,
                    borderColor: hairline,
                  }}
                >
                  <View
                    style={{
                      flexDirection: m.row,
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <View
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 21,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: surface,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 17,
                          color: accent,
                          fontWeight: "600",
                        }}
                      >
                        {review.name.trim().charAt(0).toUpperCase()}
                      </Text>
                    </View>

                    <View
                      style={{
                        flex: 1,
                        gap: 4,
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
                        {review.name}
                      </Text>

                      <View
                        style={{
                          flexDirection: m.row,
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <Ionicons name="star" size={12} color={accent} />

                        <Text
                          style={{
                            fontSize: 12,
                            color: m.muted,
                          }}
                        >
                          {number.format(review.rating)}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <Text
                    style={{
                      fontSize: 13,
                      lineHeight: 23,
                      color: m.muted,
                      textAlign: m.align,
                    }}
                  >
                    {review.comment}
                  </Text>
                </View>
              ))
            ) : (
              <View
                style={{
                  alignItems: "center",
                  paddingVertical: 24,
                  gap: 12,
                }}
              >
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={30}
                  color={accent}
                />

                <Text
                  style={{
                    fontSize: 13,
                    lineHeight: 21,
                    color: m.muted,
                    textAlign: "center",
                  }}
                >
                  {m.t(
                    "Written reviews aren’t available yet.",
                    "لا توجد تقييمات مكتوبة حاليًا.",
                  )}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

function ProfileMetric({
  icon,
  value,
  unit,
  label,
  accent,
}: {
  icon: IconName;
  value: string;
  unit?: string;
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
        paddingHorizontal: 5,
        gap: 6,
      }}
    >
      <Ionicons name={icon} size={19} color={accent} />

      <View
        style={{
          flexDirection: m.row,
          alignItems: "baseline",
          gap: 3,
        }}
      >
        <Text
          style={{
            fontSize: 29,
            lineHeight: 34,
            color: m.ink,
            fontFamily: m.ar ? undefined : "MotexaCormorant",
            fontVariant: ["tabular-nums"],
          }}
        >
          {value}
        </Text>

        {!!unit && (
          <Text
            style={{
              fontSize: 10,
              color: m.muted,
            }}
          >
            {unit}
          </Text>
        )}
      </View>

      <Text
        style={{
          fontSize: 10,
          lineHeight: 15,
          color: m.muted,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function EditorialHeading({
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
            color: accent,
            letterSpacing: m.ar ? 0 : 1.8,
          }}
        >
          {eyebrow}
        </Text>
      </View>

      <Text
        accessibilityRole="header"
        style={{
          fontSize: 32,
          lineHeight: 39,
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

function InformationRow({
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
        paddingVertical: 7,
      }}
    >
      <View
        style={{
          width: 43,
          height: 43,
          borderRadius: 22,
          backgroundColor: m.dark ? "#C9A47D20" : "#E9DCCB",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name={icon} size={20} color={accent} />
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
            fontSize: 14,
            lineHeight: 21,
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
