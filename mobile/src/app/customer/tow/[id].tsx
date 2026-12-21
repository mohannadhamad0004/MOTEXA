import { isTowCompanyAvailable } from "../../../features/tow/truckAvailability";
import { freeDriverCountLabel } from "../../../features/tow/countLabels";
import { DriverCard } from "../../../features/tow/DriverCard";
import { FavoriteButton, useFavoritesFirst } from "../../../features/favorites/Favorites";
import { TowPublicProfile } from "../../../features/catalog/TowPublicProfile";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { Card, ErrorState, GarageHero, GaragePage, GButton, GText, ListRow, Note, Section, SkeletonBlock, StatusChip, StickyActionBar } from "../../../components/garage";
import { cityLabel } from "../../../core/constants/cities";
import { distanceLabel, getLocationMemory } from "../../../core/constants/geo";
import { useL } from "../../../core/hooks/useL";
import { useLoad } from "../../../core/hooks/useLoad";
import { useSessionUser } from "../../../core/session/session";
import { catalogService } from "../../../features/catalog/catalogService";
import { MAPS_AVAILABLE, PinMap } from "../../../features/shared/maps";
import { freeDriversOf } from "../../../features/tow/dispatchService";
import { gShape, gType, useGarageTheme } from "../../../theme/garage";

// Customers see approved trucks only, never plate numbers, documents or contact data.
export default function CustomerTowCompany() {
  const user = useSessionUser();
  const { row, align } = useGarageTheme();
  const { id, favoriteDriver, favoriteTruck } = useLocalSearchParams<{ id: string; favoriteDriver?: string; favoriteTruck?: string }>();
  const { t, isArabic } = useL();
  const from = getLocationMemory(user.id)?.point ?? null;
  const state = useLoad(() => catalogService.getTowCompany(id, from), [id, user.id]);
  const co = state.data?.company;
  const trucks = useFavoritesFirst("truck", state.data?.trucks ?? []);
  // FREE drivers a customer may ask directly (first name + truck type only)
  const drivers = useLoad(() => freeDriversOf(id), [id], 30_000);
  const orderedDrivers = useFavoritesFirst("driver", drivers.data ?? []);
  // The selected shortcut only changes display order. Dispatch always rechecks availability.
  const focus = <T extends { id: string },>(rows: T[], selected?: string) =>
    selected ? [...rows].sort((a, b) => Number(b.id === selected) - Number(a.id === selected)) : rows;

  return (
    <GaragePage
      onRefresh={async () => { await Promise.all([state.reload(), drivers.reload()]); }}
      refreshing={state.loading && !!state.data}
      hero={
        <GarageHero
          variant="detail"
          onBack={() => (router.canGoBack() ? router.back() : router.navigate("/customer/tow"))}
          title={co?.name ?? t("Tow company", "شركة سحب")}
          line={co ? [cityLabel(co.city, isArabic), co.address].filter(Boolean).join(" · ") : undefined}
        >
          {co ? (
            <View style={[row, { gap: 6, flexWrap: "wrap" }]}>
              <FavoriteButton kind="company" id={co.id} name={co.name} />
              <StatusChip tone="success" icon="shield-checkmark" label={t("Verified by MOTEXA", "موثّقة من موتكسا")} />
              <StatusChip tone={isTowCompanyAvailable(co) ? "success" : "neutral"} label={isTowCompanyAvailable(co) ? freeDriverCountLabel(co.freeDrivers, isArabic) : t("Unavailable right now", "غير متاحة حاليًا")} />
            </View>
          ) : null}
        </GarageHero>
      }
      bottom={
        co ? (
          <StickyActionBar note={!isTowCompanyAvailable(co) ? t("Unavailable right now", "غير متاحة حاليًا") : undefined}>
            <GButton flex icon="car-outline" label={t("Request a tow", "اطلب سحبًا")} disabled={!isTowCompanyAvailable(co)} onPress={() => router.push({ pathname: "/customer/towrequest/new", params: { companyId: co.id } })} />
          </StickyActionBar>
        ) : undefined
      }
    >
      {state.error && !co ? (
        <ErrorState text={state.error} onRetry={state.reload} retryLabel={t("Retry", "إعادة المحاولة")} />
      ) : !co ? (
        <SkeletonBlock height={200} radius={gShape.card} />
      ) : (
        <View>
          <Card pad={12}>
            {co.distanceKm != null ? <ListRow icon="navigate-outline" title={distanceLabel(co.distanceKm, isArabic)} sub={co.distanceSource === "city" ? t("from the city centre", "من مركز المدينة") : undefined} /> : null}
            <ListRow divider={co.distanceKm != null} icon="map-outline" title={t("View on map", "عرض على الخريطة")} onPress={() => router.push({ pathname: "/customer/tow/map", params: { focus: co.id } })} />
          </Card>

          {MAPS_AVAILABLE && co.baseLat !== null && co.baseLng !== null ? (
            <View style={{ marginTop: 12, borderRadius: gShape.card, overflow: "hidden" }}>
              <PinMap point={{ lat: co.baseLat, lng: co.baseLng }} height={160} />
            </View>
          ) : null}

          {favoriteTruck ? <Note>{t("A favorite truck is a shortcut. The company assigns the available truck.", "الشاحنة المفضلة اختصار لصفحة الشركة. تختار الشركة الشاحنة المتاحة.")}</Note> : null}
          {favoriteDriver && drivers.data && !orderedDrivers.some(d => d.id === favoriteDriver) ?
            <Note>{t("Your saved driver is unavailable right now.", "سائقك المفضّل غير متاح حاليًا.")}</Note> : null}
          <TowPublicProfile company={co} trucks={focus(trucks, favoriteTruck)}
            truckAction={truck => <View style={row}><FavoriteButton kind="truck" id={truck.id} name={truck.make + " " + truck.model} /></View>} />

          {drivers.data?.length ? (
            <Section title={t("Free drivers", "السائقون المتاحون")}>
              <Card pad={12}>
                {focus(orderedDrivers, favoriteDriver).map((d) => (
                  <View key={d.id} style={{ marginBottom: 8 }}>
                    <DriverCard d={d} action={<FavoriteButton kind="driver" id={d.id} name={d.name} />}
                      onPress={() => router.push({ pathname: "/customer/towrequest/new", params: { companyId: id, driverId: d.id } })} />
                  </View>
                ))}
              </Card>
              <GText soft style={[gType.caption, align, { marginTop: 6 }]}>{t("Or request the company: it sends whichever driver is free.", "أو اطلب الشركة: ترسل أي سائق متاح.")}</GText>
            </Section>
          ) : null}


          {!isTowCompanyAvailable(co) ? <View style={{ marginTop: 12 }}><Note>{t("Pull down to refresh driver availability.", "اسحب للأسفل لتحديث توفر السائقين.")}</Note></View> : null}
        </View>
      )}
    </GaragePage>
  );
}
