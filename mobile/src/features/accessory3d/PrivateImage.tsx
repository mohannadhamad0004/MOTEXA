import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { GText } from "../../components/garage/text";
import { useL } from "../../core/hooks/useL";
import { gType, useGarageTheme } from "../../theme/garage";

/** A private image fetched with the session (data URI in memory, never on disk). */
export function PrivateImage({ load, label, height = 150, width = "100%" }: { load: () => Promise<string>; label: string; height?: number; width?: number | `${number}%` }) {
  const { g } = useGarageTheme(); const { t } = useL();
  const [uri, setUri] = useState<string | null>(null), [failed, setFailed] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { let live = true; load().then(b => live && setUri(`data:image/jpeg;base64,${b}`), () => live && setFailed(true)); return () => { live = false; }; }, [label]);
  return uri ? <Image accessibilityLabel={label} source={{ uri }} resizeMode="cover" style={{ width, height, borderRadius: 12, backgroundColor: g.cardSoft }} />
    : <View style={{ width, height, borderRadius: 12, backgroundColor: g.cardSoft, alignItems: "center", justifyContent: "center", padding: 8 }}><GText soft style={gType.tiny}>{failed ? t("Could not load", "تعذّر التحميل") : t("Loading…", "جارٍ التحميل…")}</GText></View>;
}
