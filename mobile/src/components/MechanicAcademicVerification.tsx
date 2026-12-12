import { View } from "react-native";
import { Text } from "./MotexaVisual";
import { useMechanicTheme } from "./MechanicUI";
import { WorkspaceBadge } from "./MechanicWorkspaceUI";
import type { AcademicVerification } from "./mechanic-api";

const decisions = {
  AWAITING_LICENSE_REVIEW: ["Awaiting academic license decision", "بانتظار قرار التحقق الأكاديمي من الرخصة"],
  AWAITING_REQUIREMENTS: ["Matched · professional requirements pending", "مطابقة · المتطلبات المهنية قيد الاستكمال"],
  APPROVED: ["Automatically approved", "اعتماد تلقائي"],
  REJECTED: ["Automatically rejected", "رفض تلقائي"],
  REUPLOAD_REQUIRED: ["Re-upload requested", "طُلب إعادة رفع الوثيقة"],
  MANUAL_REVIEW: ["Manual review", "مراجعة يدوية"],
} as const;

const reasons = {
  MATCH: ["Certificate matches the registration.", "الشهادة مطابقة لبيانات التسجيل."],
  MISMATCH: ["Confirmed conflict with registration data.", "تعارض مؤكد مع بيانات التسجيل."],
  EXPIRED: ["The certificate has expired.", "انتهت صلاحية الشهادة."],
  UNREADABLE: ["A clear PNG or JPEG of the academic certificate is required.", "يلزم رفع صورة واضحة للشهادة التدريبية."],
  UNCERTAIN: ["The extracted fields need manual review.", "تحتاج الحقول المستخرجة إلى مراجعة يدوية."],
  UNAVAILABLE: ["The verifier is unavailable. The application awaits manual review.", "التحقق غير متاح. الطلب بانتظار المراجعة اليدوية."],
} as const;

const fields = {
  id: ["ID", "الهوية"],
  name: ["Name", "الاسم"],
  specialty: ["Specialty", "التخصص"],
  expiry: ["Expiry", "الصلاحية"],
} as const;

const states = {
  match: ["Match", "مطابق"],
  mismatch: ["Mismatch", "غير مطابق"],
  unclear: ["Unclear", "غير واضح"],
  valid: ["Valid", "سارية"],
  expired: ["Expired", "منتهية"],
} as const;

export default function MechanicAcademicVerification({ result }: { result: AcademicVerification }) {
  const m = useMechanicTheme();
  const translate = ([en, ar]: readonly [string, string]) => m.t(en, ar);
  const caption = { color: m.muted, textAlign: m.align, lineHeight: 22, fontSize: 13 };
  const details = result.evidence;
  return (
    <View style={{ borderColor: m.border, borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 12, gap: 7 }}>
      <Text accessibilityRole="header" style={{ color: m.ink, textAlign: m.align, fontWeight: "600" }}>
        {m.t("Academic document verification", "التحقق الأكاديمي من الوثائق")}
      </Text>
      <View style={{ flexDirection: m.row }}>
        <WorkspaceBadge label={translate(decisions[result.decision])} />
      </View>
      <Text style={caption}>
        {result.score === null
          ? m.t("Score unavailable", "الدرجة غير متاحة")
          : m.t(`Match score ${result.score}%`, `درجة المطابقة ${result.score}٪`)}
        {" · "}{result.decision === "REUPLOAD_REQUIRED" && result.reason === "UNCERTAIN"
          ? m.t("Upload a clearer license to verify the registration fields.", "ارفع رخصة أوضح للتحقق من بيانات التسجيل.")
          : translate(reasons[result.reason])}
      </Text>
      {details && (
        <Text style={caption}>
          {(Object.keys(fields) as (keyof typeof fields)[]).map((field) =>
            [translate(fields[field]), translate(states[details[field]])].join(" — ")
          ).join(" · ")}
        </Text>
      )}
    </View>
  );
}
