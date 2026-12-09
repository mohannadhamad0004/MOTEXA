import { useLocalSearchParams } from "expo-router";
import { useL } from "../../../../core/hooks/useL";
import { TowChat } from "../../../../features/tow/TowChat";

export default function DispatchChat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useL();
  return <TowChat base={`/tow/me/requests/${id}`} other={t("Driver", "السائق")} readOnly />;
}
