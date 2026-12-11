import { Redirect, useLocalSearchParams } from "expo-router";
import { ReviewScreen } from "../../../../features/department/applications";

export default function DeptReviewRoute() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  if (!id || (kind !== "company" && kind !== "truck" && kind !== "shop")) return <Redirect href="/dept" />;
  return <ReviewScreen kind={kind} id={id} />;
}
