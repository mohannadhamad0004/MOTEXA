import { useRef, useState } from "react";
import { View } from "react-native";
import { GButton, GText, Sheet } from "../../components/garage";
import { useL } from "../../core/hooks/useL";
import { gType, useGarageTheme } from "../../theme/garage";
import { adminOrders, type AdminOrder } from "./ordersService";

export function AdminRefundAction({ order, reload }: { order: AdminOrder; reload: () => Promise<void> }) {
  const { t } = useL();
  const { align, row, g } = useGarageTheme();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const submitting = useRef(false);
  if (order.onlineRefundStatus !== "REFUND_PENDING") return null;

  const label = t("Retry refund", "إعادة محاولة الاسترداد");
  const close = () => { if (!submitting.current) setConfirm(false); };
  const retry = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await adminOrders.retryRefund(order.id);
      if (updated.onlineRefundStatus === "REFUND_PENDING") {
        setFeedback(t("The refund is still pending.", "لا يزال الاسترداد قيد الانتظار."));
      }
    } catch {
      setFeedback(t("Could not check the refund. Try again.", "تعذّر التحقق من الاسترداد. حاول مرة أخرى."));
    } finally {
      setConfirm(false);
      await reload();
      submitting.current = false;
      setBusy(false);
    }
  };

  return <View style={{ gap: 8 }}>
    {order.refund?.needsAction ? <GText style={[gType.label, align]}>{t("Refund failed – needs action", "فشل الاسترداد – يلزم التدخل")}</GText> : null}
    {order.refund?.lastError ? <GText soft style={[gType.bodySm, align]}>{order.refund.lastError}</GText>
      : order.refund?.unconfirmed ? <GText soft style={[gType.bodySm, align]}>{t("Lahza has yet to confirm the previous submission.", "لم تؤكّد لحظة الطلب السابق بعد.")}</GText> : null}
    {feedback ? <GText accessibilityLiveRegion="polite" style={[gType.bodySm, align, { color: g.ink }]}>{feedback}</GText> : null}
    <GButton label={label} variant="secondary" busy={busy} disabled={busy} onPress={() => setConfirm(true)} />
    <Sheet visible={confirm} onClose={close} title={t("Retry this refund?", "إعادة محاولة هذا الاسترداد؟")} closeLabel={t("Close", "إغلاق")}>
      <View style={{ gap: 12 }}>
        <GText style={[gType.bodySm, align]}>{t("MOTEXA checks Lahza for an existing refund before it submits another request.", "يتحقّق موتكسا من وجود استرداد في لحظة قبل إرسال طلب جديد.")}</GText>
        <View style={[row, { gap: 8, flexWrap: "wrap" }]}>
          <GButton flex variant="secondary" label={t("Cancel", "إلغاء")} disabled={busy} onPress={close} />
          <GButton flex label={label} busy={busy} disabled={busy} onPress={() => void retry()} />
        </View>
      </View>
    </Sheet>
  </View>;
}
