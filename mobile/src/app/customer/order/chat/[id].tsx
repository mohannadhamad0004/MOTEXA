import { useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { useL } from "../../../../core/hooks/useL";
import { customerOrders } from "../../../../features/orders/ordersService";
import { ThreadPage } from "../../../../components/manage/Thread";

// The order chat, customer side (same bubbles as the provider chat): agree on delivery time / place with the shop.
export default function CustomerOrderChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useL();
  const load = useCallback(() => customerOrders.messages(id), [id]);
  const markRead = useCallback(() => customerOrders.read(id), [id]);
  return (
    <ThreadPage
      title={t("Order chat", "محادثة الطلب")}
      line={t("With the shop. Do not share card details here.", "مع المتجر. لا تشارك بيانات البطاقة هنا.")}
      finishedNote={t("This order is finished.", "انتهى هذا الطلب.")}
      mine="ADMIN"
      names={{ me: t("You", "أنت"), other: t("Shop", "المتجر") }}
      load={load}
      markRead={markRead}
      send={(body) => customerOrders.send(id, body)}
      attachments={false}
    />
  );
}
