import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useReduced } from "../../motion";
import { useGarageTheme } from "../../theme/garage";
import { barPath, tabPosition } from "./tabGeometry";
import { GIcon, GIconName, GText } from "./text";

const AnimatedPath = Animated.createAnimatedComponent(Path);

export type GarageTabItem = {
  name: string;
  label: string;
  icon: GIconName;
  iconOn: GIconName;
  /** unread count shown on the icon */ badge?: number;
};
type BarProps = {
  state: { index: number; routes: { key: string; name: string; params?: object }[] };
  navigation: {
    emit: (e: { type: "tabPress"; target: string; canPreventDefault: true }) => { defaultPrevented: boolean };
    navigate: (name: string, params?: object) => void;
  };
};

export function GarageTabBar({ state, navigation, items }: BarProps & { items: GarageTabItem[] }) {
  const { g, row, dark, isArabic } = useGarageTheme();
  const insets = useSafeAreaInsets();
  const activeName = state.routes[state.index]?.name;
  const visible = items.flatMap((item) => {
    const route = state.routes.find((r) => r.name === item.name);
    return route ? [{ item, route }] : [];
  });
  const count = visible.length;
  const index = visible.findIndex(({ item }) => item.name === activeName);
  const active = visible[index]?.item;
  const [width, setWidth] = useState(0);
  const reduced = useReduced();
  const target = active ? tabPosition(index, count, isArabic) : 0.5;
  const position = useSharedValue(target);
  useEffect(() => {
    position.set(reduced ? target : withTiming(target, { duration: 280 }));
  }, [target, reduced, position]);

  const shape = useAnimatedProps(() => ({
    d: barPath(width, count, position.get() * width),
  }));
  const bubble = useAnimatedStyle(() => ({
    transform: [{ translateX: position.get() * width - 22 }],
  }));

  if (!count) return null;
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ position: "absolute", left: 16, right: 16, bottom: 10 + insets.bottom, height: 80 }}
    >
      {width > 0 && active ? (
        <>
          <Svg pointerEvents="none" width={width} height={80} style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="motexa-tab-glass" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={dark ? "#2B1C16" : "#FFFCF5"} stopOpacity={0.96} />
                <Stop offset="1" stopColor={dark ? "#211611" : "#F2E3CB"} stopOpacity={0.94} />
              </LinearGradient>
            </Defs>
            <AnimatedPath
              animatedProps={shape}
              fill="url(#motexa-tab-glass)"
              stroke={dark ? "#D6B68B66" : "#FFFFFF"}
              strokeWidth={1.2}
            />
          </Svg>
          <Animated.View
            aria-hidden
            pointerEvents="none"
            style={[
              styles.bubble,
              {
                backgroundColor: dark ? "#E0A36F" : "#C99B68",
                borderColor: dark ? "#E0A36F" : "#FFF1DC",
              },
              bubble,
            ]}
          >
            <GIcon name={active.iconOn} size={22} color={dark ? "#241A12" : "#362519"} />
            <Badge value={active.badge} />
          </Animated.View>
        </>
      ) : (
        <View style={[styles.fallback, { backgroundColor: g.bar }]} />
      )}
      <View style={[row, { height: 80 }]}>
        {visible.map(({ item: it, route }, i) => {
          const on = i === index;
          return (
            <Pressable
              key={it.name}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={it.badge ? `${it.label} (${it.badge})` : it.label}
              onPress={() => {
                const e = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) navigation.navigate(route.name, route.params);
              }}
              style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.65 : 1 }]}
            >
              <View aria-hidden style={{ height: 20, width: 20 }}>
                {on && width ? null : (
                  <>
                    <GIcon name={it.icon} size={20} color={dark ? "#BFA99B" : g.soft} />
                    <Badge value={it.badge} />
                  </>
                )}
              </View>
              <GText
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{
                  fontSize: 10,
                  lineHeight: 17,
                  fontWeight: on ? "700" : "500",
                  color: on ? g.ink : g.soft,
                  paddingHorizontal: 2,
                  maxWidth: "100%",
                }}
              >
                {it.label}
              </GText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Badge({ value }: { value?: number }) {
  const { g, isArabic } = useGarageTheme();
  if (!value) return null;
  return (
    <View style={[styles.badge, { [isArabic ? "left" : "right"]: -8, backgroundColor: g.danger }]}>
      <GText style={{ color: "#FFF", fontSize: 10, lineHeight: 14, fontWeight: "700" }}>
        {value > 99 ? "99+" : String(value)}
      </GText>
    </View>
  );
}

const styles = StyleSheet.create({
  tab: { flex: 1, alignItems: "center", justifyContent: "flex-end", paddingBottom: 8, gap: 3 },
  bubble: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 3px 10px rgba(72,43,25,0.18)",
  },
  badge: {
    position: "absolute",
    top: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  fallback: { position: "absolute", top: 15, left: 0, right: 0, height: 61, borderRadius: 30 },
});
