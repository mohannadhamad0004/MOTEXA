import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";
import { useL } from "../../core/hooks/useL";
import { useTheme } from "../../theme/useTheme";
import { Text, HeroReveal } from "../MotexaVisual";

// Both images illustrate the account page. This preview never changes the garage.
export default function SignupStudio() {
  const [inside, setInside] = useState(false);
  const { t, row, align } = useL();
  const { c } = useTheme();
  return (
    <HeroReveal style={[styles.scene, { borderColor: c.border }]}>
      <LinearGradient
        colors={["#1B1511", "#4A3828", "#221A14"]}
        locations={[0, 0.8, 1]}
        style={StyleSheet.absoluteFill}
      />
      {inside ? (
        <Image
          accessible={false}
          source={require("../../../assets/images/owner-interior-v3.png")}
          resizeMode="cover"
          style={styles.image}
        />
      ) : (
        <>
          <Svg
            pointerEvents="none"
            width="100%"
            height="100%"
            viewBox="0 0 390 260"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
          >
            <Path d="M-15 133 Q190 -35 415 118" fill="none" stroke="#D7B38855" strokeWidth={0.7} />
            <Circle cx={58} cy={91} r={3} fill="#E4B789" />
            <Ellipse cx={196} cy={216} rx={150} ry={13} fill="#090604" opacity={0.45} />
          </Svg>
          <Text accessible={false} numberOfLines={1} adjustsFontSizeToFit style={styles.backgroundType}>
            MOTEXA
          </Text>
          <Image
            accessible={false}
            source={require("../../../assets/images/owner-porsche-front-v5.png")}
            resizeMode="contain"
            style={styles.car}
          />
        </>
      )}
      <LinearGradient
        pointerEvents="none"
        colors={["#130E0B30", "#130E0B00", "#130E0BCA"]}
        locations={[0, 0.35, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[row, styles.switchRow]}>
        <View
          accessibilityRole="tablist"
          accessibilityLabel={t("Car preview", "معاينة السيارة")}
          style={[styles.tabs, row]}
        >
          {[t("Exterior", "خارجي"), t("Interior", "داخلي")].map((label, index) => {
            const selected = inside === (index === 1);
            return (
              <Pressable
                key={label}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected }}
                onPress={() => setInside(index === 1)}
                style={[styles.tab, selected && styles.active]}
              >
                <Text style={{ fontSize: 12, color: selected ? "#25190F" : "#E1CCB2" }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Text style={[styles.caption, align]}>
        {inside
          ? t("MOTEXA studio · Interior preview", "استوديو MOTEXA · صورة داخلية توضيحية")
          : t("911 Carrera · Studio example", "911 Carrera · مثال توضيحي")}
      </Text>
    </HeroReveal>
  );
}
const styles = StyleSheet.create({
  scene: {
    height: 205,
    borderRadius: 27,
    borderWidth: 1,
    overflow: "hidden",
    backgroundColor: "#241C16",
    marginTop: 15,
    marginBottom: 8,
  },
  image: { width: "100%", height: "100%" },
  car: { position: "absolute", top: 39, width: "110%", left: "-5%", height: 162 },
  backgroundType: {
    position: "absolute",
    top: 43,
    left: 12,
    right: 12,
    fontSize: 68,
    lineHeight: 87,
    fontWeight: "700",
    letterSpacing: -3,
    color: "#FFF0D917",
    textAlign: "center",
  },
  switchRow: { position: "absolute", top: 10, right: 12, left: 12, justifyContent: "flex-end" },
  tabs: {
    padding: 3,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: "#E5C49E30",
    backgroundColor: "#17110DEB",
    maxWidth: "100%",
  },
  tab: {
    minHeight: 44,
    flexShrink: 1,
    minWidth: 75,
    paddingHorizontal: 13,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  active: { backgroundColor: "#DDA56F" },
  caption: { position: "absolute", bottom: 9, left: 16, right: 16, fontSize: 10, lineHeight: 18, color: "#F3D9BB" },
});
