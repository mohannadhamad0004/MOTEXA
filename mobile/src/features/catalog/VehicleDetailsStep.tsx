import { useState } from "react";
import { View } from "react-native";
import { Chip, Field, GButton, GText } from "../../components/garage";
import { useL } from "../../core/hooks/useL";
import { gType } from "../../theme/garage";
import type { VehicleDetails } from "./catalogService";

type Option = "engineType" | "transmission" | "drivetrain";
type Labels = [string, string];
const groups: { [K in Option]: { title: Labels; choices: Record<NonNullable<VehicleDetails[K]>, Labels> } } = {
  engineType: {
    title: ["Engine", "المحرك"],
    choices: { TURBO: ["Turbo", "تيربو"], NATURALLY_ASPIRATED: ["Naturally aspirated", "تنفس طبيعي"] },
  },
  transmission: {
    title: ["Transmission", "ناقل الحركة"],
    choices: {
      MANUAL: ["Manual", "يدوي"], AUTOMATIC: ["Automatic", "أوتوماتيكي"],
      CVT: ["CVT", "متغير باستمرار CVT"], DCT: ["Dual clutch", "مزدوج القابض"],
      SINGLE_SPEED: ["Single speed", "سرعة واحدة"], POWER_SPLIT: ["Power split", "تقسيم القدرة"],
    },
  },
  drivetrain: {
    title: ["Drive wheels", "نظام الدفع"],
    choices: {
      FWD: ["Front (FWD)", "أمامي FWD"], RWD: ["Rear (RWD)", "خلفي RWD"],
      AWD: ["All (AWD)", "كلي AWD"], "4WD": ["Four (4WD)", "رباعي 4WD"],
    },
  },
};

export function VehicleDetailsStep({ value, onChange, mileage, onMileage, invalid }: {
  value: VehicleDetails; onChange: (value: VehicleDetails) => void;
  mileage: string; onMileage: (value: string) => void; invalid: boolean;
}) {
  const { t, row, align } = useL();
  const [expanded, setExpanded] = useState(invalid);
  return (
    <View style={{ marginTop: 16, gap: 12 }}>
      <GButton variant="secondary" label={expanded
        ? t("Hide vehicle details", "إخفاء تفاصيل السيارة")
        : t("Vehicle details (optional)", "تفاصيل السيارة (اختياري)")}
        onPress={() => setExpanded(!expanded)} disabled={invalid} />
      {expanded ? <>
        <GText soft style={align}>{t("Leave anything you’re unsure of blank. Tap a choice again to clear it.",
          "اترك ما لا تعرفه فارغًا. اضغط على الخيار مرة أخرى لإلغاء تحديده.")}</GText>
        {(Object.keys(groups) as Option[]).map(key => (
          <View key={key} style={{ gap: 8 }}>
            <GText style={[gType.title, align]}>{t(...groups[key].title)}</GText>
            <View style={[row, { flexWrap: "wrap", gap: 8 }]}>
              {Object.entries<Labels>(groups[key].choices).map(([code, label]) => (
                <Chip key={code} label={t(...label)} on={value[key] === code}
                  onPress={() => onChange({ ...value, [key]: value[key] === code ? null : code })} />
              ))}
            </View>
          </View>
        ))}
        <Field label={t("Odometer (km)", "عداد المسافة (كم)")} value={mileage} keyboardType="number-pad"
          onChangeText={onMileage} error={invalid ? t("Enter a whole number from 0 to 5,000,000.",
            "أدخل عددًا صحيحًا من ٠ إلى ٥٬٠٠٠٬٠٠٠.") : undefined} />
      </> : null}
    </View>
  );
}
