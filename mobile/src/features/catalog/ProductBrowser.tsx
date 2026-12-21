import { useInputsChanged } from "../../core/hooks/useInputsChanged";
import { router } from "expo-router";
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { Chip, EmptyState, ErrorState, GaragePage, GButton, GIcon, GText, Grid, IconButton, Note, OptionSheet, ProductCard, SearchBar, SkeletonCards, Tap } from "../../components/garage";
import { findCategory, labelOf } from "../../core/constants/categories";
import { useL } from "../../core/hooks/useL";
import { gType, useGarageTheme } from "../../theme/garage";
import { carName } from "./catalogBits";
import { CatalogProduct, PartSort, type VehicleRow, appendDistinct, catalogService } from "./catalogService";
import { GaragePicks } from "./GaragePicks";
import { ActiveFilters, FilterSheet } from "./FilterSheet";
import { Car, openMyCarPicker, openAddGarageCar, activateCar, garageError, matchingGarageCars, canAddGarageCar, useGarage } from "./myCar";
import { useVehicleList } from "./VehiclePicker";
import { CITIES } from "../../core/constants/cities";
import { matchPartsRequest, matchVehicle } from "./vehicleMatch";
import { EMPTY_FILTERS, PartFilters, countFilters, filterMemory, filterParams, priceProblem } from "./filters";

type Proposal = { car: Car | null; category: string | null; filters: PartFilters; remaining: string; ai: boolean };

/** Keyed by the query so a late response cannot replace a newer search. */
function SmartSearch({ query, vehicles, filters, carLabel, onApply }: {
  query: string;
  vehicles: VehicleRow[];
  filters: PartFilters;
  carLabel: (c: Car) => string;
  onApply: (proposal: Proposal) => void;
}) {
  const { t, row, align, isArabic } = useL();
  const [pending, setPending] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [empty, setEmpty] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  const suggest = async () => {
    if (pending) return;
    setUnavailable(false);
    setPending(true);
    const parsed = matchPartsRequest(query, vehicles, CITIES);
    const result = parsed.remaining ? await catalogService.suggestPart(parsed.remaining).catch(() => null) : null;
    const part = result?.suggestion;
    const match = parsed.vehicle;
    const category = findCategory(part?.category)?.key ?? null;
    const next = { ...filters, ...parsed.filters };
    if (priceProblem(next)) {
      // An existing opposite bound can conflict with the new explicit budget.
      next.minPrice = parsed.filters.minPrice ?? "";
      next.maxPrice = parsed.filters.maxPrice ?? "";
    }
    if (priceProblem(next) || (!match && !category && !Object.keys(parsed.filters).length)) {
      if (parsed.remaining && (!result || result.reason)) setUnavailable(true);
      else setEmpty(true);
    } else {
      setProposal({
        car: match ? { make: match.v.make, model: match.v.model, year: match.year ? String(match.year) : "", trim: "" } : null,
        filters: next, category, remaining: category && part ? part.remaining : parsed.remaining,
        ai: part?.source === "local-ai",
      });
    }
    setPending(false);
  };

  if (empty) return <Note>{t("No clear filters found. Try the filter button or edit your search.", "لم نجد فلاتر واضحة. جرّب زر التصفية أو عدّل بحثك.")}</Note>;
  if (!proposal) return (
    <View style={{ marginTop: 6, gap: 6 }}>
      {unavailable && <Note>{t("Suggestions are temporarily unavailable. You can still search or use filters.", "الاقتراحات غير متاحة مؤقتًا. يمكنك البحث أو استخدام الفلاتر.")}</Note>}
      <View style={row}>
        <GButton variant="ghost" icon="sparkles-outline" label={t("Suggest filters", "اقتراح فلاتر")} busy={pending} onPress={() => void suggest()} />
      </View>
    </View>
  );
  const details = [
    labelOf(findCategory(proposal.category), isArabic),
    proposal.car && carLabel(proposal.car),
    proposal.remaining,
  ].filter(Boolean).join(" · ");
  return (
    <View style={{ marginTop: 12, gap: 6 }}>
      <GText style={[gType.caption, align]}>{proposal.ai ? t("Review local AI suggestion", "راجع اقتراح الذكاء الاصطناعي المحلي") : t("Review filters", "راجع الفلاتر")}</GText>
      {details ? <GText style={[gType.title, align]}>{details}</GText> : null}
      <ActiveFilters value={proposal.filters} onChange={(value) => setProposal({ ...proposal, filters: value })} />
      <View style={[row, { gap: 8 }]}>
        <GButton flex label={t("Apply", "تطبيق")} disabled={!details && !countFilters(proposal.filters)} onPress={() => onApply(proposal)} />
        <GButton flex variant="secondary" label={t("Cancel", "إلغاء")} onPress={() => setProposal(null)} />
      </View>
    </View>
  );
}

/** What a page hero may show: the real result count, the car, and the "Fits my car" switch. */
export type BrowserState = {
  total: number | null;
  car: { make: string; model: string; year: string; trim: string } | null;
  fitOn: boolean;
  /** the list is filtered by another car the customer searched for (not their own) */
  browsing: boolean;
  /** turn "Fits my car" on / off (opens the car sheet when no car is set) */
  setFit: (on: boolean) => void;
  openCar: () => void;
};

/**
 * The customer product list: search, filters (bottom sheet), sort, "Fits my car", Load more and pull-to-refresh. Used by
 * the Parts tab and a category screen, which only differ in the hero and what the list is limited to.
 */
export function ProductBrowser({
  hero,
  footerExtra,
  topExtra,
  afterSearch,
  category: fixedCategory,
  group,
  shopId,
  initialQ,
  initialSort,
  tabs = false,
  entry,
  emptyText,
}: {
  /** the page hero, given the live list state */
  hero?: (s: BrowserState) => ReactNode;
  /** shown after the product list */
  footerExtra?: ReactNode;
  /** shown above the search row */
  topExtra?: ReactNode;
  /** shown under the search row (the Parts tab puts its category groups here) */
  afterSearch?: ReactNode;
  category?: string | null;
  group?: string | null;
  shopId?: string | null;
  initialQ?: string;
  /** from a link such as "See all" on Home */
  initialSort?: PartSort;
  tabs?: boolean;
  /** main tab key for the first-visit entrance */
  entry?: string;
  emptyText?: string;
}) {
  const { t, row, align, isArabic } = useL();
  const { g } = useGarageTheme();
  const [q, setQ] = useState(initialQ ?? "");
  const [suggestedCategory, setSuggestedCategory] = useState<string | null>(null);
  if (useInputsChanged(group, initialQ, fixedCategory)) setSuggestedCategory(null);
  const category = fixedCategory ?? suggestedCategory;
  // the account's car (shared by every screen) and, from a search like "elantra 2018", another car being browsed
  const { activeCar: myCar, garageCars, selectionRevision, busy, error: garageLoadError } = useGarage();
  const [browse, setBrowse] = useState<Car | null>(null);
  const [fitEnabled, setFitEnabled] = useState(false);
  const [refreshPicks, setRefreshPicks] = useState(0);
  const vehicles = useVehicleList().list;
  const [sort, setSort] = useState<PartSort>(initialSort ?? "relevance");
  const [sortOpen, setSortOpen] = useState(false);
  const [filters, setFilters] = useState<PartFilters>(filterMemory.current);
  const [sheetOpen, setSheetOpen] = useState(false);
  const applyFilters = (f: PartFilters) => {
    filterMemory.current = f;
    setFilters(f);
    setSheetOpen(false);
  };
  const activeCount = countFilters(filters);
  const clearCar = () => { setBrowse(null); setFitEnabled(false); };
  const clearFilters = () => {
    setSuggestedCategory(null);
    clearCar();
    applyFilters(EMPTY_FILTERS);
  };

  const [items, setItems] = useState<CatalogProduct[]>([]);
  // products whose photo could not be shown are dropped from the list (never replaced by a drawing)
  const [broken, setBroken] = useState<string[]>([]);
  const dropBroken = useCallback((id: string) => setBroken((b) => (b.includes(id) ? b : [...b, id])), []);
  const [total, setTotal] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0); // ignore answers of searches that were replaced by a newer one

  if (useInputsChanged(initialSort) && initialSort) setSort(initialSort);
  if (useInputsChanged(initialQ) && typeof initialQ === "string") setQ(initialQ);

  const car = browse ?? myCar;
  const carSet = !!car;
  const fitOn = fitEnabled && carSet;
  const { make = "", model = "", year = "", trim = "" } = fitOn && car ? car : {};

  const openCar = openMyCarPicker;
  // Changing a Garage selection must never silently narrow the catalog.
  const myKey = myCar ? `${myCar.id}|${myCar.make}|${myCar.model}|${myCar.year}|${myCar.generation?.id ?? ""}` : "";
  if (useInputsChanged(myKey, selectionRevision)) {
    setBrowse(null);
    setFitEnabled(false);
  }
  const onFitPress = () => {
    if (!carSet) openCar();
    else setFitEnabled(!fitEnabled);
  };

  // car-aware search: "corolla 2016" / "كورولا 2016" offers that car as a filter (my car is not changed)
  const hit = useMemo(() => (vehicles && q.trim() ? matchVehicle(q, vehicles) : null), [q, vehicles]);
  const hitCar: Car | null = hit ? { make: hit.v.make, model: hit.v.model, year: hit.year ? String(hit.year) : "", trim: "" } : null;
  const hitIsActive = !!hitCar && !!car && fitOn && hitCar.make === car.make && hitCar.model === car.model && (!hitCar.year || hitCar.year === car.year);
  const carLabel = (c: Car) => {
    const v = vehicles?.find((x) => x.make === c.make && x.model === c.model);
    const name = v && isArabic ? `${v.makeAr} ${v.modelAr}` : `${c.make} ${c.model}`;
    return c.year ? `${name} ${c.year}` : name;
  };
  // A deliberate search only. Pagination, refreshes, keystrokes and a single shop never count.
  const submitDemand = () => {
    if (!tabs || shopId || group || category || !vehicles || q.length > 100 || /[@:]|[0-9٠-٩]{5}/.test(q)) return;
    const parsed = matchPartsRequest(q, vehicles, CITIES);
    if (!parsed.remaining || !/\p{L}/u.test(parsed.remaining)) return;
    const vehicle = parsed.vehicle
      ? { make: parsed.vehicle.v.make, model: parsed.vehicle.v.model, year: parsed.vehicle.year ?? 0 }
      : fitOn ? { make, model, year: Number(year) || 0 } : null;
    void catalogService.recordDemand(parsed.remaining, vehicle).catch(() => undefined);
  };
  const applyHit = () => {
    if (!hit || !hitCar) return;
    submitDemand();
    setBrowse(hitCar);
    setFitEnabled(true);
    setQ(hit.rest);
  };
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const savedMatches = browse ? matchingGarageCars(garageCars, browse) : [];
  const setAsMine = async () => {
    if (!browse?.year) return;
    setSaveErr(null);
    if (savedMatches.length > 1) { openCar(); return; }
    try {
      if (savedMatches.length === 1) { await activateCar(savedMatches[0].id); setBrowse(null); setFitEnabled(true); }
      else openAddGarageCar({ make: browse.make, model: browse.model, year: Number(browse.year) });
    } catch (e) { setSaveErr(garageError(e, t)); }
  };

  const run = useCallback(
    async (pageNo: number, mode: "replace" | "more" | "refresh") => {
      const mine = ++seq.current;
      if (mode === "more") setLoadingMore(true);
      else if (mode === "refresh") setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const r = await catalogService.searchParts({
          q,
          ...(fitOn ? { make, model, year: year.trim(), trim: trim.trim() } : {}),
          ...(category ? { category } : {}),
          ...(group ? { group } : {}),
          ...(shopId ? { shopId } : {}),
          ...filterParams(filters),
          sort,
          page: pageNo,
        });
        if (mine !== seq.current) return;
        setItems((cur) => (mode === "more" ? appendDistinct(cur, r.products) : r.products));
        setPage(r.page);
        setTotal(r.total);
        setHasMore(r.hasMore);
      } catch (e: any) {
        if (mine === seq.current) setError(e.message);
      } finally {
        if (mine === seq.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [q, make, model, year, trim, fitOn, sort, category, group, shopId, filters]
  );

  // Search as the user types, after a short pause.
  useEffect(() => {
    const h = setTimeout(() => run(1, "replace"), 350);
    return () => clearTimeout(h);
  }, [run]);

  const SORTS: { key: PartSort; label: string }[] = [
    { key: "relevance", label: t("Relevance", "الأكثر صلة") },
    { key: "price_asc", label: t("Price: low to high", "السعر: من الأقل إلى الأعلى") },
    { key: "price_desc", label: t("Price: high to low", "السعر: من الأعلى إلى الأقل") },
    { key: "newest", label: t("Newest", "الأحدث") },
    { key: "discount", label: t("Biggest discount", "أكبر خصم") },
  ];
  const sortLabel = SORTS.find((s) => s.key === sort)!.label;

  const visibleItems = items.filter((p) => !broken.includes(p.id));
  // with a car: grouped by category (in the order the results bring them)
  const groups = useMemo(() => {
    if (!fitOn) return null;
    const by = new Map<string, CatalogProduct[]>();
    for (const p of visibleItems) by.set(p.category ?? "", [...(by.get(p.category ?? "") ?? []), p]);
    return [...by.entries()];
  }, [fitOn, visibleItems]);

  return (
    <GaragePage
      tabs={tabs}
      entry={entry}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshPicks(n => n + 1);
        setBroken([]);
        return run(1, "refresh");
      }}
      hero={hero?.({ total, car: fitOn ? car : myCar, browsing: fitOn && !!browse, fitOn, setFit: (on) => (on && !myCar ? openCar() : (setBrowse(null), setFitEnabled(on))), openCar })}
    >
      {topExtra}
      {tabs && !category && !group && !shopId && !q.trim() && !activeCount && !fitOn && sort === "relevance" ? (
        <View style={{ marginBottom: 16 }}>
          <GaragePicks refresh={refreshPicks} />
        </View>
      ) : null}
      <View style={[row, { alignItems: "center", gap: 10 }]}>
        <View style={{ flex: 1 }}>
          <SearchBar value={q} onChangeText={setQ} onSubmit={submitDemand} placeholder={t("Search parts, OEM, brand", "ابحث عن قطعة أو رقم أو ماركة")} />
        </View>
        <IconButton icon="options-outline" label={t("Filters", "التصفية")} onPress={() => setSheetOpen(true)} tone={activeCount ? "accent" : "card"} badge={activeCount || undefined} />
      </View>
      {tabs && !category && !group && vehicles && q.trim().length >= 2 && q.length <= 100 && !/^(?=.*\d)[a-z\d./-]+$/i.test(q.trim()) ? (
        <SmartSearch key={JSON.stringify([q, filters])} query={q} vehicles={vehicles} filters={filters} carLabel={carLabel}
          onApply={(p) => {
            submitDemand();
            if (p.car) {
              setBrowse(p.car);
              setFitEnabled(true);
            }
            setSuggestedCategory(p.category);
            applyFilters(p.filters);
            setQ(p.remaining);
          }} />
      ) : null}
      {suggestedCategory ? (
        <View style={[row, { marginTop: 8 }]}>
          <Chip on icon="close" label={labelOf(findCategory(suggestedCategory), isArabic)} onPress={() => setSuggestedCategory(null)} />
        </View>
      ) : null}
      {hitCar && !hitIsActive ? (
        <View style={[row, { marginTop: 10 }]}>
          <Chip icon="search" label={`${t("Show parts for", "عرض قطع")} ${carLabel(hitCar)}`} onPress={applyHit} />
        </View>
      ) : null}
      {(!tabs || fitOn) && <View style={[row, { marginTop: 12, alignItems: "center", gap: 8, flexWrap: "wrap" }]}>
        {fitOn && car ? (
          <>
            <View style={{ flexShrink: 1 }}>
              <Chip icon="car-sport" label={`${t("Parts for", "قطع تناسب")} ${carLabel(car)}`} on onPress={openCar} />
            </View>
            <Tap label={t("Clear vehicle", "إزالة المركبة")} onPress={clearCar} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <GIcon name="close" size={18} color={g.soft} />
            </Tap>
            {browse?.year ? <GButton variant="ghost" icon="car-sport-outline" label={savedMatches.length ? t("Make active", "تعيين كنشطة") : t("Add to Garage", "إضافة إلى الكراج")} disabled={busy || !!garageLoadError || (!savedMatches.length && !canAddGarageCar(garageCars))} onPress={() => void setAsMine()} style={{ minHeight: 44 }} /> : null}
          </>
        ) : (
          <Chip icon="car-sport-outline" label={carSet ? `${t("Show parts for", "عرض قطع")} ${carLabel(car!)}` : t("Find parts for your car", "ابحث عن قطع لسيارتك")} onPress={carSet ? onFitPress : openCar} />
        )}
      </View>}
      {browse && !canAddGarageCar(garageCars) && !savedMatches.length ? <Note>{t("You've reached the 10-car Garage limit.", "وصلت إلى الحد الأقصى للكراج: 10 سيارات.")}</Note> : null}
      {saveErr ? <Note tone="danger" icon="alert-circle-outline">{saveErr}</Note> : null}

      {afterSearch ? <View style={{ marginTop: 8 }}>{afterSearch}</View> : null}

      <View style={[row, { marginTop: 18, alignItems: "center", justifyContent: "space-between" }]}>
        <GText soft style={[gType.caption, { fontWeight: "700" }]}>{total !== null ? `${total} ${total === 1 ? t("part", "قطعة") : t("parts", "قطع")}` : " "}</GText>
        <Tap label={t("Sort", "ترتيب")} onPress={() => setSortOpen(true)} style={[row, { minHeight: 44, alignItems: "center", gap: 4, paddingHorizontal: 4 }]}>
          <GIcon name="swap-vertical-outline" size={16} />
          <GText style={[gType.caption, { fontWeight: "800", color: g.accentText }]}>{sort === "relevance" ? t("Sort", "ترتيب") : sortLabel}</GText>
        </Tap>
      </View>
      <ActiveFilters value={filters} onChange={(f) => f === EMPTY_FILTERS ? clearFilters() : applyFilters(f)} />

      <View style={{ marginTop: 10 }}>
        {loading && !items.length ? (
          <SkeletonCards />
        ) : error && !items.length ? (
          <ErrorState text={error} onRetry={() => run(1, "replace")} retryLabel={t("Retry", "إعادة المحاولة")} />
        ) : !visibleItems.length ? (
          <EmptyState
            photo="empty.search"
            text={fitOn && car && !q.trim() && !activeCount && !category && !group && !shopId ? `${t("No compatible parts found for", "لا توجد قطع متوافقة مع")} ${carName(car)}.` : fitOn || q.trim() || activeCount || suggestedCategory ? t("No parts match your current search, filters or car.", "لا توجد قطع مطابقة للبحث أو التصفية أو السيارة الحالية.") : (emptyText ?? t("No parts are available yet.", "لا توجد قطع متاحة بعد."))}
            action={activeCount || suggestedCategory ? { label: t("Clear filters", "مسح التصفية"), onPress: clearFilters } : undefined}
          />
        ) : (
          <>
            {error ? <Note tone="danger" icon="alert-circle-outline">{error}</Note> : null}
            {groups ? (
              groups.map(([cat, list]) => (
                <View key={cat || "none"} style={{ marginTop: 8 }}>
                  <GText style={[gType.title, align, { marginBottom: 10 }]}>{cat ? labelOf(findCategory(cat), isArabic) || t("Other parts", "قطع أخرى") : t("Other parts", "قطع أخرى")}</GText>
                  <Grid>
                    {list.map((p) => (
                      <ProductCard key={p.id} p={p} car={car} mine={!browse} onBroken={dropBroken} onPress={() => router.push(`/customer/parts/${p.id}`)} />
                    ))}
                  </Grid>
                </View>
              ))
            ) : (
              <Grid>
                {visibleItems.map((p) => (
                  <ProductCard key={p.id} p={p} car={null} onBroken={dropBroken} onPress={() => router.push(`/customer/parts/${p.id}`)} />
                ))}
              </Grid>
            )}
            {hasMore && (
              <View style={{ marginTop: 16 }}>
                <GButton variant="secondary" icon="chevron-down-outline" label={loadingMore ? t("Loading…", "جارٍ التحميل…") : t("Load more", "تحميل المزيد")} disabled={loadingMore} onPress={() => run(page + 1, "more")} />
              </View>
            )}
          </>
        )}
      </View>

      {footerExtra}

      <FilterSheet visible={sheetOpen} value={filters} category={category} group={group}
        activeName={myCar ? carLabel(myCar) : undefined} browsedName={browse ? carLabel(browse) : undefined}
        vehicle={fitOn ? (browse ? "browsed" : "active") : "off"}
        onApply={(next, vehicle) => {
          if (vehicle !== "browsed") setBrowse(null);
          setFitEnabled(vehicle !== "off");
          applyFilters(next);
        }} onClose={() => setSheetOpen(false)} />
      <OptionSheet visible={sortOpen} onClose={() => setSortOpen(false)} closeLabel={t("Close", "إغلاق")} title={t("Sort by", "ترتيب حسب")} value={sort} options={SORTS} onSelect={(k) => { setSort(k); setSortOpen(false); }} />
    </GaragePage>
  );
}
