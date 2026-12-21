import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { GIcon, GText, Note, ProductCard, Rail, Section, SkeletonBlock, Tap } from "../../components/garage";
import { useL } from "../../core/hooks/useL";
import { useLoad } from "../../core/hooks/useLoad";
import { gType, useGarageTheme } from "../../theme/garage";
import { catalogService, type GarageCar } from "./catalogService";
import { useGarage } from "./myCar";

type Props = { shopId?: string; home?: boolean; refresh?: number };

export function GaragePicks(props: Props) {
  const { userId, garageCars, loaded } = useGarage();
  const { t } = useL();
  if (!loaded || !garageCars.length) {
    if (!loaded || props.shopId || props.home) return null;
    return (
      <Tap label={t("Open My Garage", "افتح كراجي")} onPress={() => router.push("/customer/garage")}>
        <Note icon="car-sport-outline">{t("Add a car to My Garage for parts recommendations.", "أضف سيارة إلى كراجي لتظهر لك قطع مقترحة.")}</Note>
      </Tap>
    );
  }
  // Scope state to this account and set of cars. Activating another car alone changes neither.
  const key = JSON.stringify([userId, props.shopId, props.refresh,
    garageCars.map(c => [c.id, c.make, c.model, c.year, c.generationId].join("|")).sort()]);
  return <Recommendations key={key} {...props} cars={garageCars} />;
}

function Recommendations({ cars, shopId, home }: Props & { cars: GarageCar[] }) {
  const { t } = useL();
  const { row, align, g } = useGarageTheme();
  const { data, loading, error, reload } = useLoad(() => catalogService.garagePicks(shopId), [shopId]);
  const [broken, setBroken] = useState<string[]>([]);
  const available = (data?.picks ?? []).filter(p => !broken.includes(p.product.id));
  const matches = available.some(p => p.carIds.length);
  const ai = data?.source === "local-ai" && matches && available.length > 1;
  const title = available.length && !matches ? t("Universal parts", "قطع عامة") : t("For your garage", "مقترحات لكراجك");
  if (shopId && !available.length && !loading) return null;
  return (
    <Section title={title} style={{ marginTop: 16 }}
      action={home ? { label: t("All parts", "كل القطع"), onPress: () => router.navigate("/customer/parts") } : undefined}>
      {available.length ? (
        <>
          <View style={[row, { gap: 6, alignItems: "center", marginBottom: 10 }]}>
            <GIcon name={ai ? "sparkles-outline" : "car-sport-outline"} color={g.accentText} size={16} />
            <GText soft style={[gType.caption, align, { flex: 1 }]}>
              {ai ? t("Ranked by local AI across your garage", "رتّبها الذكاء الاصطناعي المحلي لكل سياراتك")
                : matches ? t("Based on your saved cars", "حسب سياراتك المحفوظة")
                : t("No specific matches yet. Check sizes before ordering.", "لا توجد قطع مطابقة بعد. تحقّق من المقاسات قبل الطلب.")}
            </GText>
          </View>
          <Rail>
            {available.map(({ product, carIds, checkVariant }) => {
              const names = carIds.map(id => cars.find(c => c.id === id))
                .flatMap(c => c ? [[c.make, c.model, c.year].join(" ")] : []);
              if (carIds.length && !names.length) return null;
              return (
                <View key={product.id} style={{ width: 164, gap: 7 }}>
                  <ProductCard p={product} compact width={164} onPress={() => router.push(`/customer/parts/${product.id}`)}
                    onBroken={id => setBroken(prev => prev.includes(id) ? prev : [...prev, id])} />
                  <GText style={[gType.caption, align, { color: g.accentText, fontWeight: "700" }]}>
                    {names.length ? [...new Set(names)].join(" · ") : t("Universal · Check size", "قطعة عامة · تحقّق من المقاس")}
                  </GText>
                  {checkVariant ? <GText soft style={[gType.caption, align]}>{t("Confirm the exact version", "تحقّق من الفئة والجيل")}</GText> : null}
                </View>
              );
            })}
          </Rail>
        </>
      ) : loading ? (
        <View style={[row, { gap: 12 }]}>{[1, 2].map(i => <SkeletonBlock key={i} height={168} width={144} radius={16} />)}</View>
      ) : error || broken.length ? (
        <Tap label={t("Retry recommendations", "أعد تحميل المقترحات")} onPress={() => { setBroken([]); void reload(); }}>
          <Note>{t("Couldn’t load recommendations. Tap to retry.", "تعذّر تحميل المقترحات. اضغط لإعادة المحاولة.")}</Note>
        </Tap>
      ) : (
        <Note>{t("No matching parts in stock for your garage yet.", "لا توجد حاليًا قطع متوفرة تناسب سيارات كراجك.")}</Note>
      )}
    </Section>
  );
}
