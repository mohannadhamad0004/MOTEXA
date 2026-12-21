import { router, type Href } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Chip, GButton, GText, Note } from "../../../components/garage";
import { Block, Facts, Loaded, Page } from "../../../components/manage/Page";
import { findCategory, labelOf } from "../../../core/constants/categories";
import { useL } from "../../../core/hooks/useL";
import { useLoad } from "../../../core/hooks/useLoad";
import { partsShopService, type ShopInsights } from "../../../features/parts/partsService";
import { gShape, gType, useGarageTheme } from "../../../theme/garage";

function Opportunities({ data }: { data: ShopInsights }) {
  const { t, isArabic } = useL();
  const { g, row, align } = useGarageTheme();
  return <View style={{ gap: 14 }}>
    <GText soft style={[gType.bodySm, align]}>
      {t("Confirmed searches across MOTEXA, counted once per customer, part and vehicle each day. A miss means no matching stock at the time.",
        "عمليات بحث مؤكدة في موتكسا، تُحسب مرة يوميًا لكل عميل وقطعة وسيارة. تُسجَّل كطلب غير ملبّى عند غياب مخزون مطابق وقت البحث.")}
    </GText>
    {!data.opportunities.length ? <Note icon="search-outline">
      {t(`No gaps to show yet. A part appears after at least ${data.minCustomers} different customers couldn’t find it in stock.`,
        `لا توجد فرص لعرضها حاليًا. تظهر القطعة عندما لا يجدها ${data.minCustomers} عملاء مختلفين على الأقل في المخزون.`)}
    </Note> : null}
    {data.opportunities.map(item => {
      const vehicle = [item.make, item.model, item.year || ""].filter(Boolean).join(" ");
      const percent = Math.round(100 * item.missed / item.searches);
      return <Block key={item.category + "|" + vehicle}>
        <View style={{ paddingVertical: 10, gap: 8 }}>
          <GText style={[gType.title, align]}>{labelOf(findCategory(item.category), isArabic)}</GText>
          <GText soft style={[gType.bodySm, align]}>{vehicle || t("No vehicle specified", "لم تُحدَّد سيارة")}</GText>
          <View style={[row, { justifyContent: "space-between", gap: 8 }]}>
            <GText style={[gType.label, align, { flex: 1 }]}>{t(`${item.missed} of ${item.searches} searches unmet`, `${item.missed} من ${item.searches} عمليات بحث بلا مخزون`)}</GText>
            <GText style={[gType.label, { color: g.accentText }]}>{percent}%</GText>
          </View>
          <View style={{ height: 6, borderRadius: gShape.small, backgroundColor: g.tint, overflow: "hidden" }}>
            <View style={{ height: 6, width: `${percent}%`, backgroundColor: g.accent, alignSelf: isArabic ? "flex-end" : "flex-start" }} />
          </View>
          <GText style={[gType.bodySm, align]}>{item.inStockNow
            ? t("Available now in the marketplace. Check current supply before ordering.", "متوفرة حاليًا في السوق. راجع المعروض قبل الطلب.")
            : t("Still unavailable. Check supplier prices and fitment before stocking.", "ما زالت غير متوفرة. راجع أسعار المورد والتوافق قبل الشراء.")}</GText>
        </View>
      </Block>;
    })}
    {data.opportunities.length ? <GButton label={t("Add product", "إضافة منتج")} icon="add-outline" onPress={() => router.push("/provider/parts/new" as Href)} /> : null}
  </View>;
}

function Inventory({ data, prioritize }: { data: ShopInsights; prioritize: () => void }) {
  const { t } = useL();
  const { g, align } = useGarageTheme();
  const { inventory, priority } = data;
  const first = inventory.items.find(item => item.id === priority?.id);
  return <View style={{ gap: 14 }}>
    <GText style={[gType.title, align]}>{t("Stock outlook", "توقعات المخزون")}</GText>
    <GText soft style={[gType.bodySm, align]}>
      {t(`Estimates for ${inventory.estimated} of ${inventory.total} active products. Based on completed sales over 30 days, excluding reserved stock.`,
        `التقديرات متاحة لـ ${inventory.estimated} من ${inventory.total} منتج نشط. تعتمد على المبيعات المكتملة خلال ٣٠ يومًا، بعد استبعاد المخزون المحجوز.`)}
    </GText>
    {inventory.estimated < inventory.total ? <Note>{t("Estimates need a full sales window and at least 3 completed orders across 2 or more days per product.",
      "يحتاج التقدير لفترة مبيعات كاملة و٣ طلبات مكتملة على الأقل في يومين مختلفين أو أكثر لكل منتج.")}</Note> : null}
    {first ? <Note icon="sparkles-outline">{[
      priority?.source === "local-ai" ? t("Local AI priority", "أولوية الذكاء الاصطناعي المحلي") : t("Sales priority", "أولوية حسب المبيعات"),
      first.name, t(`About ${first.daysLeft} days left at this pace. Review adding ${first.reorder} units for 14 days of cover.`,
        `المتبقي نحو ${first.daysLeft} يوم بهذا المعدل. راجع إضافة ${first.reorder} وحدة لتغطية ١٤ يومًا.`),
    ].join("\n")}</Note> : inventory.items.filter(i => i.reorder).length >= 2 ?
      <GButton icon="sparkles-outline" label={t("Prioritize with AI", "رتّب الأولويات بالذكاء الاصطناعي")} onPress={prioritize} /> : null}
    {inventory.items.length ? <GText style={[gType.label, align, { color: g.accentText }]}>
      {t("Low stock and forecasts · up to 10", "المخزون المنخفض والتوقعات · حتى ١٠ منتجات")}
    </GText> : <Note>{t("No low stock or estimates to show.", "لا توجد منتجات بمخزون منخفض أو تقديرات لعرضها.")}</Note>}
    {inventory.items.map(item => <Block title={item.name} key={item.id}>
      <Facts rows={[
        [t("Available", "متاح"), String(item.available)],
        [t("Sold", "المبيعات"), t(`${item.sold} units`, `${item.sold} وحدة`)],
        [t("Est. cover", "تغطية تقريبية"), item.daysLeft == null ? t("More history needed", "سجل المبيعات غير كافٍ")
          : t(`${item.daysLeft} days`, `${item.daysLeft} يوم`)],
        item.reorder != null && [t("14-day top-up", "لتغطية ١٤ يومًا"), t(`${item.reorder} units`, `${item.reorder} وحدة`)],
      ]} />
      <GButton label={t("View product", "عرض المنتج")} variant="ghost" onPress={() => router.push(`/provider/parts/products/${item.id}` as Href)} />
    </Block>)}
  </View>;
}

export default function ShopInsightsPage() {
  const { t } = useL();
  const { row } = useGarageTheme();
  const [inventory, setInventory] = useState(false);
  const [prioritize, setPrioritize] = useState(false);
  const state = useLoad(() => partsShopService.insights(prioritize), [prioritize]);
  return <Page title={t("Shop insights", "مؤشرات المتجر")} line={t("Last 30 days", "آخر ٣٠ يومًا")}
    refreshing={state.loading && !!state.data} onRefresh={() => void state.reload()}>
    <View style={[row, { flexWrap: "wrap", gap: 8 }]}>
      <Chip label={t("Market opportunities", "فرص السوق")} on={!inventory} onPress={() => setInventory(false)} />
      <Chip label={t("Inventory", "المخزون")} on={inventory} onPress={() => setInventory(true)} />
    </View>
    <Loaded state={state}>{data => inventory
      ? <Inventory data={data} prioritize={() => setPrioritize(true)} />
      : <Opportunities data={data} />}</Loaded>
  </Page>;
}
