import { router } from "expo-router";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, Pressable, View } from "react-native";
import { GIcon, GText, Rail, Section, Tap } from "../../components/garage";
import { api } from "../../core/config/api";
import { useL } from "../../core/hooks/useL";
import { useLoad } from "../../core/hooks/useLoad";
import { useSessionUser } from "../../core/session/session";
import { gShape, gType, useGarageTheme } from "../../theme/garage";
import { favoriteKey, favoritesFirst, type Favorite, type FavoriteKind } from "./order";

const path = "/catalog/favorites";
const read = async () => (await api<{ favorites: Favorite[] }>("GET", path)).favorites;
const empty: Favorite[] = [];

function useCustomerFavorites() {
  const { t } = useL();
  const { data, error, reload } = useLoad(read, []);
  const favorites = data ?? empty;
  const keys = useMemo(() => new Set(favorites.map(f => favoriteKey(f.kind, f.id))), [favorites]);
  const pending = useRef(new Set<string>());
  const [busy, setBusy] = useState(new Set<string>());
  const toggle = useCallback(async (kind: FavoriteKind, id: string) => {
    const key = favoriteKey(kind, id);
    if (pending.current.has(key)) return;
    if (!data || error) {
      await reload();
      return;
    }
    pending.current.add(key);
    setBusy(new Set(pending.current));
    try {
      await api(keys.has(key) ? "DELETE" : "PUT", path + "/" + kind + "/" + encodeURIComponent(id));
      await reload();
    } catch {
      Alert.alert(t("Favorites", "المفضلة"), t("Couldn’t update your favorites. Please try again.", "تعذّر تحديث المفضلة. حاول مرة أخرى."));
      await reload();
    } finally {
      pending.current.delete(key);
      setBusy(new Set(pending.current));
    }
  }, [data, error, keys, reload, t]);
  return { favorites, keys, busy, toggle, reload, error, ready: !!data };
}

const Context = createContext<ReturnType<typeof useCustomerFavorites> | null>(null);

function CustomerFavorites({ children }: { children: ReactNode }) {
  const value = useCustomerFavorites();
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

// State lives only in this customer's navigation tree and is discarded at logout.
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const user = useSessionUser();
  return <CustomerFavorites key={user.id}>{children}</CustomerFavorites>;
}

export function useFavorites() {
  const value = useContext(Context);
  if (!value) throw Error("Missing customer favorites provider");
  return value;
}

export function useFavoritesFirst<T extends { id: string }>(kind: FavoriteKind, rows: T[], explicitSort = false) {
  const { keys } = useFavorites();
  return favoritesFirst(rows, kind, keys, explicitSort);
}

export function FavoriteButton({ kind, id, name }: { kind: FavoriteKind; id: string; name: string }) {
  const { t } = useL();
  const { g, shadow } = useGarageTheme();
  const { keys, busy, ready, error, toggle } = useFavorites();
  const key = favoriteKey(kind, id);
  const saved = keys.has(key);
  const waiting = busy.has(key) || (!ready && !error);
  const label = error ? t("Reload favorites", "إعادة تحميل المفضلة")
    : saved ? t("Remove from favorites", "إزالة من المفضلة") : t("Add to favorites", "إضافة إلى المفضلة");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label + " · " + name}
      accessibilityState={{ selected: saved, busy: waiting, disabled: waiting }}
      disabled={waiting}
      onPress={() => void toggle(kind, id)}
      style={({ pressed }) => [shadow(1), {
        width: 44, height: 44, alignItems: "center", justifyContent: "center",
        borderRadius: 22, backgroundColor: g.card, opacity: pressed ? 0.65 : 1,
      }]}
    >
      {waiting ? <ActivityIndicator color={g.accentText} /> :
        <GIcon name={error ? "refresh-outline" : saved ? "heart" : "heart-outline"} color={saved ? g.accentText : g.ink} size={22} />}
    </Pressable>
  );
}

const icons = { shop: "storefront-outline", company: "business-outline", driver: "person-outline", truck: "car-outline" } as const;
export function FavoritesRail({ towOnly = false }: { towOnly?: boolean }) {
  const { favorites, error, reload } = useFavorites();
  const { t, isArabic } = useL();
  const { g, row, align, shadow } = useGarageTheme();
  const kinds = { shop: t("Parts shop", "متجر قطع"), company: t("Tow company", "شركة سحب"), driver: t("Tow driver", "سائق سحب"), truck: t("Tow truck", "شاحنة سحب") };
  const rows = towOnly ? favorites.filter(f => f.kind !== "shop") : favorites;
  if (!rows.length && !error) return null;
  return (
    <Section title={towOnly ? t("Tow favorites", "مفضلة السحب") : t("Your favorites", "مفضلتك")}>
      {error ? <Tap label={t("Retry", "إعادة المحاولة")} onPress={reload} style={{ minHeight: 44, justifyContent: "center" }}>
        <GText style={[gType.caption, align]}>{t("Couldn’t refresh favorites. Tap to retry.", "تعذّر تحديث المفضلة. اضغط للمحاولة.")}</GText>
      </Tap> : null}
      <Rail>
        {rows.map(f => {
          const name = (isArabic && f.nameAr) || f.name;
          const open = () => {
            if (f.kind === "shop") router.push({ pathname: "/customer/shops/[id]", params: { id: f.id } });
            else router.push({ pathname: "/customer/tow/[id]", params: { id: f.companyId ?? f.id,
              ...(f.kind === "driver" ? { favoriteDriver: f.id } : f.kind === "truck" ? { favoriteTruck: f.id } : {}) } });
          };
          return (
            <View key={favoriteKey(f.kind, f.id)} style={[row, shadow(1), {
              backgroundColor: g.card, borderRadius: gShape.card, width: 226, padding: 12, gap: 8, alignItems: "center",
            }]}>
              <Tap label={kinds[f.kind] + " · " + name} onPress={open} style={{ flex: 1, gap: 4, minHeight: 54, justifyContent: "center" }}>
                <View style={[row, { alignItems: "center", gap: 5 }]}>
                  <GIcon name={icons[f.kind]} size={16} color={g.accentText} />
                  <GText numberOfLines={1} style={[gType.caption, align, { color: g.accentText, flexShrink: 1 }]}>{kinds[f.kind]}</GText>
                </View>
                <GText numberOfLines={2} style={[gType.label, align]}>{name}</GText>
                {f.companyName ? <GText numberOfLines={1} soft style={[gType.tiny, align]}>{f.companyName}</GText> : null}
              </Tap>
              <FavoriteButton kind={f.kind} id={f.id} name={name} />
            </View>
          );
        })}
      </Rail>
    </Section>
  );
}
