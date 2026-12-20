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
  INCOMPLETE: ["Required license fields are missing or unreadable.", "بعض الحقول المطلوبة في الرخصة ناقصة أو غير مقروءة."],
  UNSUPPORTED: ["The image was not recognized as a vocational license.", "تعذّر التعرّف على الصورة كرخصة مهنية."],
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

const suggestions = {
  CONSISTENT_FIELDS: ["The comparison supports a match. Review the original certificate.", "تدعم المقارنة تطابق الحقول. راجع الشهادة الأصلية."],
  CHECK_REGISTRATION: ["Check the extracted fields against the registration.", "راجع الحقول المستخرجة وقارنها ببيانات التسجيل."],
  CHECK_EXPIRY: ["Check the expiry date on the original certificate.", "راجع تاريخ الصلاحية على الشهادة الأصلية."],
  RETAKE_IMAGE: ["Request a clearer photo of the certificate.", "اطلب صورة أوضح للشهادة."],
  REVIEW_FIELDS: ["Review the unclear fields on the original certificate.", "راجع الحقول غير الواضحة على الشهادة الأصلية."],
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
        <WorkspaceBadge label={result.finalized ? translate(({
          APPROVED:["Accepted","مقبول"], REJECTED:["Rejected","مرفوض"],
          REUPLOAD_REQUIRED:["Completion requested","طُلب الاستكمال"], MANUAL_REVIEW:["Manual review","مراجعة يدوية"],
        } as const)[result.decision as "APPROVED"|"REJECTED"|"REUPLOAD_REQUIRED"|"MANUAL_REVIEW"] ?? decisions[result.decision])
          : translate(decisions[result.decision])} />
      </View>
      <Text style={caption}>
        {result.score === null
          ? m.t("Score unavailable", "الدرجة غير متاحة")
          : m.t(`Match score ${result.score}%`, `درجة المطابقة ${result.score}٪`)}
        {" · "}{result.decision === "REUPLOAD_REQUIRED" && result.reason === "UNCERTAIN"
          ? m.t("Upload a clearer license to verify the registration fields.", "ارفع رخصة أوضح للتحقق من بيانات التسجيل.")
          : translate(reasons[result.reason])}
      </Text>
      {result.documentFields&&<Text style={caption}>
        {m.t("Qualification no.","رقم التأهيل")} {result.documentFields.qualificationNumber??"—"}{" · "}
        {m.t("Issued","الإصدار")} {result.documentFields.issueDate??"—"}{" · "}
        {m.t("Expires","الانتهاء")} {result.documentFields.expiryDate??"—"}
      </Text>}
      {result.documentFields&&[
        [m.t("Full name","الاسم الكامل"),result.documentFields.fullName],
        [m.t("National ID","رقم الهوية"),result.documentFields.nationalId],
        [m.t("Specialty","التخصص المهني"),result.documentFields.specialty],
        [m.t("Issuing authority","الجهة المصدرة"),result.documentFields.issuer],
      ].map(([label,value])=><Text key={label} style={caption}>{label} · {value??"—"}</Text>)}
      {details && (
        <Text style={caption}>
          {(Object.keys(fields) as (keyof typeof fields)[]).map((field) =>
            [translate(fields[field]), translate(states[details[field]])].join(" — ")
          ).join(" · ")}
        </Text>
      )}
      {result.reviewerSuggestion && (
        <View style={{ gap: 3, borderTopWidth: 1, borderColor: m.border, paddingTop: 8 }}>
          <Text accessibilityRole="header" style={{ ...caption, color: m.ink, fontWeight: "600" }}>
            {m.t("AI review suggestion", "اقتراح الذكاء الاصطناعي للمراجعة")}
          </Text>
          <Text style={caption}>{translate(suggestions[result.reviewerSuggestion])}</Text>
        </View>
      )}
    </View>
  );
}
