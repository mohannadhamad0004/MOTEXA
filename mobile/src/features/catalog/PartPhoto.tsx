import { useInputsChanged } from "../../core/hooks/useInputsChanged";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { View, ViewStyle } from "react-native";
import { GText } from "../../components/garage/text";
import { isDevSeedTile } from "../../core/constants/files";
import { API_URL, privateImageSource } from "../../core/config/api";

/** Clean light studio background for product photos, in both themes (photos are shot on white / light grey). */
export const PHOTO_BG = "#F4EFE8";

/**
 * A product's real photo on a neutral square: `scale-down` shows the whole picture (never cropped or stretched) and never
 * enlarges a small one. No photo, a failed load or a dev seed tile shows a plain MOTEXA tile (never an illustration) and
 * calls `onFail`, so a list can drop the product (customers only ever get products that have a real photo).
 */
export function PartPhoto({ uri, style, onFail }: { uri?: string | null; style?: ViewStyle; onFail?: () => void }) {
  const [bad, setBad] = useState(false);
  const [authenticated, setAuthenticated] = useState<{ uri: string; headers: Record<string, string> } | null>(null);
  const gated = !!uri && uri.startsWith(`${API_URL}/files/private/`);
  const source = gated ? authenticated?.uri === uri ? authenticated : null : uri ? { uri } : null;
  if (useInputsChanged(uri)) { setBad(false); setAuthenticated(null); }
  useEffect(() => {
    if (gated && uri) {
      let alive = true;
      void privateImageSource(uri.slice(API_URL.length)).then(value => { if (alive) setAuthenticated(value); }, () => { if (alive) setBad(true); });
      return () => { alive = false; };
    }
    if (!uri) onFail?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri, gated]);
  const fail = () => {
    setBad(true);
    onFail?.();
  };
  return (
    <View style={[{ width: "100%", aspectRatio: 1, borderRadius: 14, overflow: "hidden", backgroundColor: PHOTO_BG, alignItems: "center", justifyContent: "center", padding: 6 }, style]}>
      {source && !bad ? (
        <Image
          source={source}
          cachePolicy={gated ? "none" : undefined}
          style={{ width: "100%", height: "100%" }}
          contentFit="scale-down"
          onError={fail}
          onLoad={(e) => isDevSeedTile(e.source.width, e.source.height) && fail()}
        />
      ) : (
        <GText accessibilityElementsHidden style={{ color: "#B9AFA3", fontSize: 30, fontWeight: "800" }}>M</GText>
      )}
    </View>
  );
}
