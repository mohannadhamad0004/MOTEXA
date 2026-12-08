import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { Card, ErrorState, GarageHero, GaragePage, GButton, GText, Note, SkeletonBlock, StatusChip } from "../../../../components/garage";
import { formatPrice } from "../../../../core/constants/money";
import { useL } from "../../../../core/hooks/useL";
import { isCheckoutExit } from "../../../../features/orders/checkoutRedirect";
import { PaymentBadge } from "../../../../features/orders/orderBits";
import { CardCheckout, CustomerOrder, customerOrders } from "../../../../features/orders/ordersService";
import { gType, useGarageTheme } from "../../../../theme/garage";

export default function CustomerPayOrder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useL();
  const { g, align } = useGarageTheme();
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [checkout, setCheckout] = useState<CardCheckout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const running = useRef(false);
  const checkoutOpen = useRef(false);
  const viewOrder = () => router.replace({ pathname: "/customer/order/[id]", params: { id } });

  const run = useCallback(async (action: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Could not update payment.", "تعذّر تحديث الدفع."));
      // A confirmation or the expiry timer may have changed the order in the meantime.
      await customerOrders.get(id).then(setOrder, () => {});
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [id, t]);

  useEffect(() => {
    let mounted = true;
    customerOrders.get(id).then((o) => { if (mounted) setOrder(o); }, (e: Error) => { if (mounted) setError(e.message); });
    return () => { mounted = false; };
  }, [id]);

  const closeCheckout = useCallback(() => {
    if (!checkoutOpen.current) return;
    checkoutOpen.current = false;
    setCheckout(null);
    setIncomplete(true);
    void run(async () => setOrder(await customerOrders.confirmPayment(id)));
  }, [id, run]);

  useEffect(() => {
    if (!checkout) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => { closeCheckout(); return true; });
    return () => subscription.remove();
  }, [checkout, closeCheckout]);

  if (checkout) {
    const exit = (url: string) => isCheckoutExit(url, checkout.callbackUrl, checkout.closeUrl);
    return <SafeAreaView style={{ flex: 1, backgroundColor: g.card }}>
      <GarageHero variant="detail" onBack={closeCheckout} title={t("Card payment", "الدفع بالبطاقة")} line={order ? formatPrice(order.total) : undefined} />
      <WebView source={{ uri: checkout.authorizationUrl }}
        originWhitelist={["*"]} setSupportMultipleWindows={false} thirdPartyCookiesEnabled
        onShouldStartLoadWithRequest={(request) => {
          if (request.isTopFrame !== false && exit(request.url)) { closeCheckout(); return false; }
          return request.url.startsWith("https://") || request.url === "about:blank";
        }}
        onNavigationStateChange={({ url }) => { if (exit(url)) closeCheckout(); }}
        onError={closeCheckout} />
    </SafeAreaView>;
  }

  const waiting = order?.payment === "ONLINE_CARD" && order.status === "PLACED" && !order.shopCanSee;
  const paid = order?.paymentStatus === "PAID";
  const start = () => void run(async () => {
    // Check for an earlier payment before reopening the same checkout.
    const latest = await customerOrders.confirmPayment(id);
    setOrder(latest);
    if (latest.paymentStatus !== "PENDING" || latest.status !== "PLACED") return;
    const session = await customerOrders.pay(id);
    checkoutOpen.current = true;
    setCheckout(session);
  });

  return <GaragePage hero={<GarageHero variant="detail" onBack={viewOrder} title={t("Card payment", "الدفع بالبطاقة")} />}>
    {!order && !error ? <SkeletonBlock height={120} /> : null}
    {!order && error ? <ErrorState text={error} onRetry={() => void run(async () => setOrder(await customerOrders.get(id)))} retryLabel={t("Try again", "حاول مجددًا")} /> : null}
    {order ? <>
      <Card style={{ gap: 10 }}>
        <View style={{ alignSelf: "flex-start" }}>
          {paid ? <StatusChip tone="success" icon="checkmark" label={t("Paid", "تم الدفع")} /> : <PaymentBadge status={order.paymentStatus} />}
        </View>
        <GText soft style={[gType.label, align]}>{t("Order total", "إجمالي الطلب")}</GText>
        <GText style={[gType.title, { writingDirection: "ltr" }]}>{formatPrice(order.total)}</GText>
      </Card>
      {busy ? <Note>{t("Checking your payment…", "جارٍ التحقق من الدفع…")}</Note> : null}
      {error && !paid ? <Note tone="danger">{error}</Note> : null}
      {incomplete && waiting && !busy ? <Note tone="warning">{t("Payment not completed", "لم يكتمل الدفع")}</Note> : null}
      {waiting && order.paymentStatus === "PENDING" && Platform.OS !== "web" ?
        <GButton icon="card-outline" label={incomplete || error ? t("Try again", "حاول مجددًا") : t("Continue to Lahza", "متابعة الدفع عبر لحظة")} disabled={busy || cancelling} onPress={start} /> : null}
      {waiting ? <>
        <GButton variant="secondary" label={t("Pay cash instead", "الدفع نقدًا بدلًا من ذلك")} disabled={busy || cancelling}
          onPress={() => void run(async () => { await customerOrders.payCash(id); viewOrder(); })} />
        {cancelling ? <Card style={{ gap: 8 }}>
          <GText style={align}>{t("Cancel this order?", "هل تريد إلغاء هذا الطلب؟")}</GText>
          <GButton variant="danger" label={t("Yes, cancel", "نعم، ألغِ")} disabled={busy}
            onPress={() => void run(async () => { await customerOrders.cancel(id); viewOrder(); })} />
          <GButton variant="secondary" label={t("Keep order", "إبقاء الطلب")} disabled={busy} onPress={() => setCancelling(false)} />
        </Card> : <GButton variant="danger" label={t("Cancel order", "إلغاء الطلب")} disabled={busy} onPress={() => setCancelling(true)} />}
      </> : null}
      <GButton variant={waiting ? "secondary" : "primary"} label={t("View order", "عرض الطلب")} disabled={busy} onPress={viewOrder} />
    </> : null}
  </GaragePage>;
}
