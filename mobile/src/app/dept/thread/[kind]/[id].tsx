import { Redirect, useLocalSearchParams } from "expo-router";
import { DeptThread } from "../../../../features/department/applications";

export default function DeptThreadRoute() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  if (!id || (kind !== "PARTS" && kind !== "TOW")) return <Redirect href="/dept" />;
  return <DeptThread kind={kind} id={id} />;
}
