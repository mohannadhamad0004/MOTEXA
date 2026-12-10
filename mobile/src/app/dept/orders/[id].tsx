import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { Card, ErrorState, GText, Section, SkeletonBlock, StatusChip } from "../../../components/garage";
import { Block, Facts, Page } from "../../../components/manage/Page";
import { cityLabel } from "../../../core/constants/cities";
import { useL } from "../../../core/hooks/useL";
import { useLoad } from "../../../core/hooks/useLoad";
import { AdminRefundAction } from "../../../features/orders/AdminRefundAction";
import { adminOrders } from "../../../features/orders/ordersService";
import { MoneyCard, OrderMap, OrderTimeline, PaymentBadge, orderTone, useOrderLabels } from "../../../features/orders/orderBits";
import { bi } from "../../../features/provider/labels";
import { fmtDateTime } from "../../../features/requests/requestBits";
import { gShape, gType, useGarageTheme } from "../../../theme/garage";

/** One order for parts admins, including refund status and reconciliation. */
export default function AdminOrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { g, row, align } = useGarageTheme();
  const { t, isArabic } = useL();
  const L = useOrderLabels();
  const state = useLoad(() => adminOrders.get(id), [id], 15000);
  const o = state.data?.order ?? null;
  const delivery = o?.delivery?.lat != null && o.delivery.lng != null ? { lat: o.delivery.lat, lng: o.delivery.lng } : null;
  const shop = o?.shop.lat != null && o.shop.lng != null ? { lat: o.shop.lat, lng: o.shop.lng } : null;
  const finished = !!o && ["PICKED_UP", "DELIVERED", "CANCELLED", "REJECTED"].includes(o.status);

  return (
    <Page title={o ? o.shop.name : t("Order", "الطلب")} line={o ? `${o.customer.firstName} · ${o.id.slice(0, 8).toUpperCase()}` : undefined}
      actions={o && !finished ? [{
        key: "cancel", label: t("Cancel order", "إلغاء الطلب"), icon: "close-circle-outline", destructive: true,
        confirm: {
          title: t("Cancel this order?", "إلغاء هذا الطلب؟"),
          message: t("Both parties will be notified. A paid order enters the refund process.", "سيتم إبلاغ الطرفين. يبدأ رد المبلغ للطلب المدفوع."),
          reason: { label: t("Reason", "السبب"), required: true },
          confirmLabel: t("Cancel order", "إلغاء الطلب"),
        },
        run: async reason => { await adminOrders.cancel(o.id, reason); await state.reload(); },
        success: t("Order cancelled.", "تم إلغاء الطلب."),
      }] : undefined}
      onRefresh={state.reload} refreshing={state.loading && !!o}>
      {o ? <View style={[row, { gap: 6, flexWrap: "wrap" }]}>
        <StatusChip tone={orderTone(o.status)} label={L.status[o.status]} />
        <PaymentBadge status={o.paymentStatus} />
        {o.onlineRefundStatus && o.onlineRefundStatus !== o.paymentStatus ? <PaymentBadge status={o.onlineRefundStatus} /> : null}
      </View> : null}
      {state.error && !o ? <ErrorState text={state.error} onRetry={state.reload} retryLabel={t("Retry", "إعادة المحاولة")} /> : null}
      {!o && !state.error ? <SkeletonBlock height={220} radius={gShape.card} /> : null}
      {o ? (
        <>
          <Section title={t("Status", "الحالة")}>
            <Card>
              <OrderTimeline o={o} />
            </Card>
          </Section>
          <Block title={L.fulfilment[o.fulfilment]}>
            <Facts rows={[[t("Shop", "المتجر"), `${o.shop.name} · ${cityLabel(o.shop.city, isArabic)}`], [t("Customer", "الزبون"), [o.customer.firstName, o.delivery?.area ? cityLabel(o.delivery.area, isArabic) : null].filter(Boolean).join(" · ")], [t("Note", "ملاحظة"), o.delivery?.note], [t("Payment", "الدفع"), L.payment[o.payment]]]} />
          </Block>
          {o.paymentReference && o.onlineRefundStatus === "REFUND_PENDING" ? <Block title={t("Lahza transaction reference", "مرجع المعاملة في لحظة")}>
            <GText selectable style={[gType.bodySm, { writingDirection: "ltr", paddingVertical: 8 }]}>{o.paymentReference}</GText>
            <AdminRefundAction order={o} reload={state.reload} />
          </Block> : null}
          {o.fulfilment === "DELIVERY" ? (
            <Section title={t("Map", "الخريطة")}>
              <OrderMap orderId={o.id} height={260} delivery={delivery} shop={shop} approximate={o.delivery?.approximate} courier={o.live ? { lat: o.live.lat, lng: o.live.lng } : null} />
            </Section>
          ) : null}
          <Section title={t("Items", "القطع")}>
            <MoneyCard o={o} />
          </Section>
          <Section title={t("Order chat", "محادثة الطلب")}>
            <Card>
              {finished ? <GText soft style={[gType.caption, align]}>{t("This order is finished.", "انتهى هذا الطلب.")}</GText> : null}
              {state.data!.messages.map((m, i) => (
                <View key={m.id} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: g.line }}>
                  <View style={[row, { justifyContent: "space-between", gap: 8 }]}>
                    <GText style={[gType.caption, { fontWeight: "800", color: m.from === "SYSTEM" ? g.soft : g.ink }]}>{m.from === "SYSTEM" ? "MOTEXA" : m.from === "PROVIDER" ? t("Shop", "المتجر") : t("Customer", "الزبون")}</GText>
                    <GText soft style={[gType.tiny, { writingDirection: "ltr" }]}>{fmtDateTime(m.at)}</GText>
                  </View>
                  <GText style={[gType.bodySm, align]}>{m.from === "SYSTEM" ? bi(isArabic, m.body) : m.body}</GText>
                </View>
              ))}
            </Card>
          </Section>
        </>
      ) : null}
    </Page>
  );
}
