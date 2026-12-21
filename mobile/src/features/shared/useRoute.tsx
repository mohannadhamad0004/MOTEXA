import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { GText } from "../../components/garage";
import { useL } from "../../core/hooks/useL";
import { useGarageTheme } from "../../theme/garage";
import { LatLng, RouteResult, cachedRoute, getRoute, routeCacheKey } from "./routing";
import { shouldRefreshLocationRoute } from "../../core/constants/geo";

/**
 * The route from a pickup point to a provider for one request: a road route from OSRM, or a straight line when OSRM
 * is offline / slow. `route` is null while the first answer is on its way. Cached per request for the session.
 */
export function useRoute(requestId: string | null, from: LatLng | null, to: LatLng | null, movementThresholdMeters = 0) {
  const [anchor, setAnchor] = useState<{ requestId: string; from: LatLng; to: LatLng } | null>(null);
  let nextAnchor = anchor;
  if (movementThresholdMeters > 0 && requestId && from && to) {
    if (shouldRefreshLocationRoute(anchor, requestId, from, to, movementThresholdMeters)) {
      nextAnchor = { requestId, from, to };
    }
  } else {
    nextAnchor = null;
  }
  if (nextAnchor !== anchor) setAnchor(nextAnchor);
  const routeFrom = nextAnchor?.from ?? from;
  const routeTo = nextAnchor?.to ?? to;
  const key = requestId && routeFrom && routeTo ? routeCacheKey(requestId, routeFrom, routeTo) : null;
  // Keep endpoints stable for small GPS changes. Re-opening retries uncached straight-line fallbacks.
  const [request, setRequest] = useState({ key, from: routeFrom, to: routeTo });
  const [route, setRoute] = useState<RouteResult | null>(() => key ? cachedRoute(key) : null);
  if (key !== request.key) {
    setRequest({ key, from: routeFrom, to: routeTo });
    setRoute(key ? cachedRoute(key) : null);
  }
  useEffect(() => {
    if (!request.key || !request.from || !request.to || route) return;
    let live = true;
    getRoute(request.key, request.from, request.to).then(value => {
      if (live) setRoute(value);
    });
    return () => { live = false; };
  }, [request, route]);
  return { route, loading: !!key && !route };
}

/** "≈ 12.3 km by road" + "Estimated drive time (no traffic) ≈ 18 min", or "Straight line ≈ 10 km". Honest labels only. */
export function RouteSummary({ route, loading }: { route: RouteResult | null; loading: boolean }) {
  const { g, row, align } = useGarageTheme();
  const { t, isArabic } = useL();
  const num = { fontVariant: ["tabular-nums" as const], color: g.ink };
  if (loading) return (
    <View style={[row, { alignItems: "center", gap: 8 }]}>
      <ActivityIndicator size="small" color={g.accent} />
      <GText soft style={{ fontSize: 12 }}>{t("Finding the route…", "جارٍ حساب المسار…")}</GText>
    </View>
  );
  if (!route) return null;
  const km = route.km < 10 ? route.km.toFixed(1) : String(Math.round(route.km));
  const unit = isArabic ? "كم" : "km";
  return (
    <View style={{ gap: 4 }}>
      <View style={[row, { alignItems: "baseline", gap: 6 }]}>
        <GText style={[num, { fontSize: 14, fontWeight: "800" }]}>{`≈ ${km} ${unit}`}</GText>
        <GText soft style={{ fontSize: 12 }}>{route.kind === "road" ? t("by road", "بالطريق") : t("straight line", "خط مستقيم")}</GText>
      </View>
      {route.kind === "road" && route.minutes !== null ? (
        <View style={[row, { alignItems: "baseline", gap: 6, flexWrap: "wrap" }]}>
          <GText soft style={{ fontSize: 12 }}>{t("Estimated drive time (no traffic)", "وقت القيادة التقديري (بدون ازدحام)")}</GText>
          <GText style={[num, { fontSize: 12 }]}>{`≈ ${route.minutes} ${isArabic ? "د" : "min"}`}</GText>
        </View>
      ) : null}
      {route.kind === "line" ? <GText soft style={[{ fontSize: 11 }, align]}>{t("The road route is not available right now.", "مسار الطريق غير متاح حاليًا.")}</GText> : null}
    </View>
  );
}
