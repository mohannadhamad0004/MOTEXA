import { router } from "expo-router";
import { useRef, useState } from "react";
import { Platform, View } from "react-native";
import { Card, ErrorState, Field, GarageHero, GaragePage, GButton, GIcon, GText, ListRow, Note, Section, SkeletonBlock, StickyActionBar, Tap } from "../../components/garage";
import { cityCentre, cityLabel } from "../../core/constants/cities";
import { Point } from "../../core/constants/geo";
import { formatPrice } from "../../core/constants/money";
import { useL } from "../../core/hooks/useL";
import { useLoad } from "../../core/hooks/useLoad";
import { useSessionUser } from "../../core/session/session";
import { catalogService } from "../../features/catalog/catalogService";
import { cartSubtotal, checkoutKey, clearCart, useCart } from "../../features/orders/cart";
import { type Fulfilment, type PlaceOrder, customerOrders } from "../../features/orders/ordersService";
import { MAPS_AVAILABLE, PinMap } from "../../features/shared/maps";
import { LocationProblem, useCurrentLocation } from "../../features/shared/useCurrentLocation";
import { gShape, gType, useGarageTheme } from "../../theme/garage";

/**
 * Checkout for the one-shop cart: pickup (shop, area, hours, "View on map" with the in-app route) or delivery (a pin on our map
 * + a note), the payment method, delivery fee, and review.
 */
export default function CustomerCheckout() {
  const user = useSessionUser();
  const { g, row, align } = useGarageTheme();
  const { t, isArabic } = useL();
  const cart = useCart();
  const shop = useLoad(() => (cart ? catalogService.getShop(cart.shopId) : Promise.resolve(null)), [cart?.shopId]);
  const s = shop.data?.shop ?? null;
  const paymentOptions = useLoad(() => Platform.OS === "web" ? Promise.resolve(null) : customerOrders.paymentOptions(), []);
  const delivers = !!s?.delivery?.enabled;
  const [mode, setMode] = useState<Fulfilment>("PICKUP");
  const [chosenPin, setPin] = useState<Point | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const placing = useRef(false);
  const [wantsCard, setWantsCard] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const loc = useCurrentLocation("directions", user.id);
  const back = () => (router.canGoBack() ? router.back() : router.navigate("/customer/cart"));

  const pin = chosenPin ?? (s ? cityCentre(s.city) ?? (s.baseLat !== null && s.baseLng !== null ? { lat: s.baseLat, lng: s.baseLng } : null) : null);
  const findMyLocation = async () => {
    const p = await loc.locate();
    if (p) setPin(p);
  };

  if (!cart) {
    return (
      <GaragePage hero={<GarageHero variant="detail" onBack={back} title={t("Checkout", "إتمام الطلب")} />}>
        <Note>{t("Your cart is empty.", "سلتك فارغة.")}</Note>
      </GaragePage>
    );
  }

  const subtotal = cartSubtotal(cart);
  const fee = mode === "DELIVERY" ? (s?.delivery?.fee ?? null) : null;
  const total = subtotal + (fee ?? 0);
  const showCard = paymentOptions.data?.onlineCard === true;
  const canPayOnline = showCard && (mode === "PICKUP" || fee !== null) && total > 0;
  const online = canPayOnline && wantsCard;
  const canPlace = !!s && (mode === "PICKUP" || (delivers && !!pin));
  const place = async () => {
    if (!s || placing.current) return;
    placing.current = true;
    setBusy(true);
    setErr(null);
    try {
      const input: PlaceOrder = {
        shopId: cart.shopId,
        items: cart.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        fulfilment: mode,
        ...(online ? { payment: "ONLINE_CARD" } : {}),
        ...(mode === "DELIVERY" && pin ? { deliveryLat: pin.lat, deliveryLng: pin.lng, deliveryNote: note.trim() || undefined } : {}),
      };
      const o = await customerOrders.place(input, checkoutKey(user.id, input));
      clearCart();
      if (online) router.replace({ pathname: "/customer/order/pay/[id]", params: { id: o.id } });
      else router.replace({ pathname: "/customer/order/[id]", params: { id: o.id } });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      placing.current = false;
      setBusy(false);
    }
  };

  const option = (key: Fulfilment, icon: "storefront-outline" | "bicycle-outline", title: string, sub: string, disabled = false) => {
    const on = mode === key;
    return (
      <Tap key={key} label={title} disabled={disabled} onPress={() => setMode(key)} style={[{ flex: 1, minHeight: 96, padding: 14, borderRadius: gShape.card, borderWidth: 1.5, borderColor: on ? g.accent : g.line, backgroundColor: on ? g.tint : g.card, opacity: disabled ? 0.5 : 1, gap: 6 }]}>
        <View style={[row, { alignItems: "center", gap: 8 }]}>
          <GIcon name={icon} size={20} />
          <GIcon name={on ? "radio-button-on" : "radio-button-off"} size={18} color={on ? g.accent : g.soft} />
        </View>
        <GText style={[gType.label, { fontWeight: "800" }, align]}>{title}</GText>
        <GText soft style={[gType.caption, align]}>{sub}</GText>
      </Tap>
    );
  };

  return (
    <GaragePage
      hero={<GarageHero variant="detail" onBack={back} title={t("Checkout", "إتمام الطلب")} line={cart.shopName} />}
      bottom={
        <StickyActionBar note={err ?? undefined}>
          <View style={{ justifyContent: "center", paddingHorizontal: 4 }}>
            <GText soft style={gType.caption}>{t("Total", "الإجمالي")}</GText>
            <GText style={[gType.title, { writingDirection: "ltr" }]}>{formatPrice(total)}</GText>
          </View>
          <GButton flex icon={online ? "card-outline" : "checkmark"} label={online ? t("Continue to payment", "متابعة الدفع") : t("Place order", "إرسال الطلب")} busy={busy} disabled={!canPlace} onPress={() => void place()} />
        </StickyActionBar>
      }
    >
      {shop.error && !s ? <ErrorState text={shop.error} onRetry={shop.reload} retryLabel={t("Retry", "إعادة المحاولة")} /> : null}
      {!s && !shop.error ? <SkeletonBlock height={120} radius={gShape.card} /> : null}

      {s ? (
        <>
          {loc.message ? <LocationProblem loc={loc} /> : null}
          {loc.dialog}
          <Section title={t("How do you get it?", "كيف تستلم طلبك؟")} style={{ marginTop: 4 }}>
            <View style={[row, { gap: 10 }]}>
              {option("PICKUP", "storefront-outline", t("Pick up from shop", "الاستلام من المتجر"), t("Collect your order in person", "استلم طلبك بنفسك"))}
              {option("DELIVERY", "bicycle-outline", t("Delivery", "توصيل"), delivers ? t("The owner delivers", "يوصله صاحب المتجر") : t("This shop does not deliver", "هذا المتجر لا يوصل"), !delivers)}
            </View>
          </Section>

          {mode === "PICKUP" ? (
            <Card style={{ marginTop: 14 }} pad={12}>
              <ListRow icon="storefront-outline" title={(isArabic && s.nameAr) || s.name} sub={[cityLabel(s.city, isArabic), s.address].filter(Boolean).join(" · ")} />
              {s.workingHours ? <ListRow divider icon="time-outline" title={t("Opening hours", "ساعات العمل")} sub={s.workingHours} /> : null}
              {s.baseLat !== null ? <ListRow divider icon="map-outline" title={t("View on map", "عرض على الخريطة")} sub={t("With the route from where you are", "مع الطريق من موقعك")} onPress={() => router.push({ pathname: "/customer/parts/map", params: { focus: s.id } })} /> : null}
            </Card>
          ) : (
            <Section title={t("Where should it be delivered?", "أين نوصل الطلب؟")}>
              {s.delivery?.areaNote ? <Note icon="bicycle-outline">{`${t("The shop delivers to", "يوصل المتجر إلى")}: ${s.delivery.areaNote}`}</Note> : null}
              {MAPS_AVAILABLE && pin ? (
                <View style={{ borderRadius: gShape.card, overflow: "hidden", marginTop: 10 }}>
                  <PinMap point={pin} onChange={setPin} height={240} />
                </View>
              ) : null}
              <GText soft style={[gType.caption, align, { marginTop: 6 }]}>{t("Drag the pin or tap the map to set the exact place.", "اسحب الدبوس أو اضغط على الخريطة لتحديد المكان بدقة.")}</GText>
              <GButton variant="secondary" icon="navigate-outline" label={loc.locating ? t("Finding your location…", "جارٍ تحديد موقعك…") : t("Use my location", "استخدم موقعي")} busy={loc.locating} onPress={() => void findMyLocation()} style={{ marginTop: 10 }} />
              <LocationProblem loc={loc} />
              {loc.dialog}
              <View style={{ marginTop: 12 }}>
                <Field label={t("Note for the driver (optional)", "ملاحظة للتوصيل (اختياري)")} value={note} onChangeText={setNote} placeholder={t("Building, floor, landmark", "المبنى، الطابق، علامة مميزة")} maxLength={300} multiline />
              </View>
            </Section>
          )}

          <Section title={t("Payment", "الدفع")}>
            <Card pad={12}>
              <ListRow icon="cash-outline" title={mode === "DELIVERY" ? t("Cash on delivery", "الدفع نقدًا عند التوصيل") : t("Cash at the shop", "الدفع نقدًا في المتجر")}
                onPress={canPayOnline ? () => setWantsCard(false) : undefined} end={<GIcon name={!online ? "radio-button-on" : "radio-button-off"} size={18} color={!online ? g.accent : g.soft} />} />
              {showCard ? <ListRow divider icon="card-outline" title={t("Pay online (card)", "الدفع عبر الإنترنت (بطاقة)")}
                sub={!canPayOnline ? (mode === "DELIVERY" && fee === null ? t("Requires a fixed delivery fee", "يتطلب رسوم توصيل محددة") : t("Unavailable for this total", "غير متاح لهذا الإجمالي")) : undefined}
                onPress={canPayOnline ? () => setWantsCard(true) : undefined} end={<GIcon name={online ? "radio-button-on" : "radio-button-off"} size={18} color={online ? g.accent : g.soft} />} /> : null}
            </Card>
          </Section>

          <Section title={t("Review", "المراجعة")}>
            <Card>
              {cart.lines.map((l) => (
                <View key={l.productId} style={[row, { gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: g.line }]}>
                  <GText numberOfLines={2} style={[gType.bodySm, align, { flex: 1 }]}>{`${l.quantity} × ${l.name}`}</GText>
                  <GText style={[gType.bodySm, { fontWeight: "800", writingDirection: "ltr" }]}>{formatPrice(l.price * l.quantity)}</GText>
                </View>
              ))}
              <View style={[row, { justifyContent: "space-between", marginTop: 8 }]}>
                <GText soft style={gType.bodySm}>{t("Subtotal", "المجموع الفرعي")}</GText>
                <GText style={[gType.bodySm, { fontWeight: "800", writingDirection: "ltr" }]}>{formatPrice(subtotal)}</GText>
              </View>
              {mode === "DELIVERY" ? (
                <View style={[row, { justifyContent: "space-between", marginTop: 6 }]}>
                  <GText soft style={gType.bodySm}>{t("Delivery", "التوصيل")}</GText>
                  <GText style={[gType.bodySm, { fontWeight: "800", writingDirection: "ltr" }]}>{fee === null ? t("Agreed with the shop", "بالاتفاق مع المتجر") : formatPrice(fee)}</GText>
                </View>
              ) : null}
              <GText soft style={[gType.caption, align, { marginTop: 10 }]}>
                {online ? t("You’ll see the final total before paying. The shop receives the order after payment is confirmed.", "سترى الإجمالي النهائي قبل الدفع. يستلم المتجر طلبك بعد تأكيد الدفع.") :
                  t("The shop confirms prices and stock when it accepts. You can cancel until then, and agree on the time in the order chat.", "يؤكد المتجر الأسعار والمخزون عند القبول. يمكنك الإلغاء حتى ذلك الحين، والاتفاق على الوقت في محادثة الطلب.")}
              </GText>
            </Card>
          </Section>
        </>
      ) : null}
    </GaragePage>
  );
}
