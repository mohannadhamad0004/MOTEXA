import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { GText } from "../../../components/garage";
import { FilterChips, ManagePage, ManageRow } from "../../../components/manage/ManagePage";
import { formatPrice } from "../../../core/constants/money";
import { useL } from "../../../core/hooks/useL";
import { useLoad } from "../../../core/hooks/useLoad";
import { AdminRefundAction } from "../../../features/orders/AdminRefundAction";
import { type OrderStatus, type PaymentStatus, adminOrders } from "../../../features/orders/ordersService";
import { orderTone, useOrderLabels } from "../../../features/orders/orderBits";
import { fmtDateTime } from "../../../features/requests/requestBits";
import { gType, useGarageTheme } from "../../../theme/garage";

/** one chip row (max ~5): the order statuses grouped by what they mean for the admin */
const GROUPS: { key: string; en: string; ar: string; of: OrderStatus[] | null }[] = [
  { key: "ALL", en: "All", ar: "الكل", of: null },
  { key: "NEW", en: "New", ar: "جديدة", of: ["PLACED"] },
  { key: "ACTIVE", en: "In progress", ar: "قيد التنفيذ", of: ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "PICKED_UP"] },
  { key: "DONE", en: "Delivered", ar: "تم التسليم", of: ["DELIVERED"] },
  { key: "STOPPED", en: "Cancelled", ar: "ملغاة", of: ["CANCELLED", "REJECTED"] },
];
const OPEN: OrderStatus[] = ["PLACED", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "PICKED_UP"];
const PAYMENT_FILTERS: PaymentStatus[] = ["REFUND_PENDING", "PAID", "PENDING", "NOT_REQUIRED", "REFUNDED", "FAILED"];

/** Parts admins: every order, with active orders first. */
export default function AdminOrdersList() {
  const { t } = useL();
  const { align, row } = useGarageTheme();
  const L = useOrderLabels();
  const [group, setGroup] = useState("ALL"), [q, setQ] = useState("");
  const [payment, setPayment] = useState<PaymentStatus | "ALL">("ALL");
  const state = useLoad(() => adminOrders.list(undefined, payment === "ALL" ? undefined : payment), [payment], 15000);
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matching = (state.data ?? []).filter(o => {
    if (payment !== "ALL" && (payment === "REFUND_PENDING" || payment === "REFUNDED" ? o.onlineRefundStatus !== payment : o.paymentStatus !== payment)) return false;
    const hay = `${o.shop.name} ${o.customer.firstName}`.toLowerCase();
    return words.every(w => hay.includes(w));
  });
  const g = GROUPS.find(x => x.key === group)!;
  const rows = matching.filter(o => !g.of || g.of.includes(o.status))
    .sort((a, b) => Number(OPEN.includes(b.status)) - Number(OPEN.includes(a.status)) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const moving = (state.data ?? []).filter(o => OPEN.includes(o.status)).length;
  const filtered = q || group !== "ALL" || payment !== "ALL";
  const title = payment === "REFUND_PENDING" ? L.paymentStatus.REFUND_PENDING : t("Parts orders", "طلبات القطع");
  return (
    <ManagePage title={title} line={state.data && payment === "ALL" ? t(`${state.data.length} orders · ${moving} in progress`, `${state.data.length} طلب · ${moving} قيد التنفيذ`) : undefined}
      actions={[{ key: "map", label: t("Active deliveries", "التوصيلات الجارية"), icon: "map-outline", run: () => router.push("/dept/orders/map") }]}
      search={{ value: q, onChange: setQ, placeholder: t("Search shop or customer", "ابحث عن متجر أو عميل") }}
      filters={<View style={{ gap: 6 }}>
        <FilterChips value={group} onChange={setGroup} filters={GROUPS.map(x => ({ key: x.key, label: t(x.en, x.ar), count: state.data ? matching.filter(o => !x.of || x.of.includes(o.status)).length : undefined }))} />
        <FilterChips value={payment} onChange={(value) => { setPayment(value); setGroup("ALL"); }} filters={[
          { key: "ALL", label: t("All payments", "كل طرق الدفع") }, ...PAYMENT_FILTERS.map(key => ({ key, label: L.paymentStatus[key] })),
        ]} />
      </View>}
      items={rows} keyOf={o => o.id}
      renderItem={o => {
        const orderTitle = `${o.shop.name} · ${formatPrice(o.total)}`;
        const details = [o.customer.firstName, L.fulfilment[o.fulfilment], fmtDateTime(o.updatedAt)].join(" · ");
        const paymentLabel = L.paymentStatus[o.onlineRefundStatus ?? o.paymentStatus];
        return <View style={{ gap: 8 }}>
          <ManageRow title={orderTitle} sub={details} pressLabel={[orderTitle, details, paymentLabel, L.status[o.status]].join(". ")}
          status={{ label: L.status[o.status], tone: orderTone(o.status) }}
          columns={<View style={[row, { flex: 1, minWidth: 0, gap: 8, alignItems: "center" }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <GText numberOfLines={1} style={[gType.label, align]}>{orderTitle}</GText>
              <GText soft numberOfLines={1} style={[gType.caption, align]}>{details}</GText>
            </View>
            <GText numberOfLines={2} style={[gType.caption, align, { width: 85 }]}>{paymentLabel}</GText>
          </View>}
          onPress={() => router.push({ pathname: "/dept/orders/[id]", params: { id: o.id } })} />
          <AdminRefundAction order={o} reload={state.reload} />
        </View>;
      }}
      loading={!state.data && !state.error} error={state.error} onRetry={() => void state.reload()}
      empty={{ text: filtered ? t("No orders here.", "لا توجد طلبات هنا.") : t("No orders yet.", "لا توجد طلبات بعد."), action: filtered ? { label: t("Clear filters", "مسح الفلاتر"), onPress: () => { setQ(""); setGroup("ALL"); setPayment("ALL"); } } : undefined }}
      onRefresh={() => void state.reload()} refreshing={state.loading && !!state.data}
      detailHint={t("Tap an order to see it.", "اضغط على طلب لعرضه.")} />
  );
}
