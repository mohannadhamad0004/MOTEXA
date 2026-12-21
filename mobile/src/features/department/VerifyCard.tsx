import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { GButton, GIcon, GText } from "../../components/garage";
import { useL } from "../../core/hooks/useL";
import { gType, useGarageTheme } from "../../theme/garage";
import type { Application } from "../provider/api";
import { docLabel, fmtTime } from "../provider/labels";

const summary: Record<string, [string, string]> = {
  QUEUED: ["Waiting for the document reader", "بانتظار فحص المستندات"],
  RUNNING: ["Reading documents…", "جارٍ قراءة المستندات…"],
  CONSISTENT: ["The checked details match", "البيانات التي تم فحصها متطابقة"],
  CORRECTION: ["Possible corrections needed", "قد تحتاج البيانات إلى تصحيح"],
  REVIEW: ["Check the flagged documents", "راجع المستندات المحددة"],
  STALE: ["The check is out of date", "يلزم تحديث الفحص"],
  DEMO_APPROVED: ["Demo approved automatically", "تم قبول الطلب التجريبي تلقائيًا"],
};
const reasons: Record<string, [string, string]> = {
  BUSINESS: ["Business name matched. Expiry checked.", "تطابق اسم المنشأة وتم فحص الصلاحية."],
  OWNER: ["Owner name matched. Expiry checked.", "تطابق اسم المالك وتم فحص الصلاحية."],
  PLATE: ["Plate number matched. Expiry checked.", "تطابق رقم اللوحة وتم فحص الصلاحية."],
  PHOTO: ["Image opens. Confirm its content yourself.", "الصورة قابلة للعرض. تحقّق من محتواها يدويًا."],
  PDF: ["Open the PDF for manual review.", "افتح ملف PDF للمراجعة اليدوية."],
  EXPIRED: ["The expiry date has passed.", "انتهت الصلاحية."],
  DATE: ["Confirm the expiry date.", "تحقّق من تاريخ انتهاء الصلاحية."],
  NAME: ["Could not match the name or plate.", "تعذّرت مطابقة الاسم أو رقم اللوحة."],
  UNCLEAR: ["Check legibility before requesting a new image.", "تحقّق من وضوح الصورة قبل طلب بديل."],
  TYPE: ["Confirm the document type.", "تأكد من نوع المستند."],
  UNCERTAIN: ["Low confidence. Check the original.", "القراءة غير مؤكدة. راجع الأصل."],
  INCOMPLETE: ["Required details are missing.", "بعض البيانات المطلوبة ناقصة."],
  DUPLICATE: ["This file appears more than once.", "استُخدم الملف أكثر من مرة."],
  LIMIT: ["Too many files for one check. Review manually.", "عدد الملفات كبير. راجعها يدويًا."],
  UNAVAILABLE: ["Could not read the file. Review manually.", "تعذّرت قراءة الملف. راجعه يدويًا."],
};

export function VerifyCard({ app, busy, run }: { app: Application; busy: boolean; run: () => void }) {
  const { t } = useL();
  const { g, row, align } = useGarageTheme();
  const [open, setOpen] = useState(false);
  const result = app.verification;
  const status = result?.outcome ?? "";
  const processing = ["QUEUED", "RUNNING"].includes(status);
  const checks = result?.findings ?? [];
  const more = open ? t("Hide checks", "إخفاء الفحص") : t("Show checks", "عرض الفحص");
  const title = summary[status] ? t(...summary[status]) : t("Check this application", "افحص هذا الطلب");
  const retry = !result || status === "STALE" || checks.some(f => f.code === "UNAVAILABLE");

  return (
    <View style={{ backgroundColor: g.card, borderRadius: 18, padding: 16, gap: 10, borderWidth: 1, borderColor: g.line }}>
      <View style={[row, { alignItems: "center", gap: 9 }]}>
        <GIcon name="scan-outline" size={22} color={g.accentText} />
        <GText style={[gType.label, align, { flex: 1, color: g.accentText, fontWeight: "800" }]}>MOTEXA Verify</GText>
        {processing ? <ActivityIndicator color={g.accentText} /> : null}
      </View>
      <GText accessibilityLiveRegion="polite" style={[gType.bodySm, align, { fontWeight: "800" }]}>{title}</GText>
      {status !== "DEMO_APPROVED" ? <GText soft style={[gType.caption, align]}>
        {status === "CORRECTION" ? t("Confirm the flagged items before requesting changes.", "تأكد من الملاحظات قبل طلب التعديلات.")
          : t("AI compares text. Review the originals and photos before deciding.", "يقارن الذكاء الاصطناعي النصوص. راجع المستندات الأصلية والصور قبل اتخاذ القرار.")}
      </GText> : null}
      {checks.length > 0 ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(v => !v)}
          style={[row, { minHeight: 44, alignItems: "center", gap: 6, borderTopColor: g.line, borderTopWidth: 1 }]}>
          <GText style={[gType.caption, align, { flex: 1, fontWeight: "700" }]}>{more} ({checks.length})</GText>
          <GIcon name={open ? "chevron-up" : "chevron-down"} size={16} />
        </Pressable>
      ) : null}
      {open ? checks.map((finding, index) => {
        const { code, field, truck } = finding;
        const label = field === "PROFILE" ? t("Application", "الطلب") : docLabel(t, field);
        const reason = code !== "MATCH" ? code : truck ? "PLATE"
          : ["OWNER_ID", "DRIVER_LICENCE"].includes(field) ? "OWNER" : "BUSINESS";
        const icon = code === "MATCH" ? "checkmark-circle-outline" : code === "PHOTO" ? "image-outline" : "alert-circle-outline";
        return <View key={index} style={[row, { gap: 8, alignItems: "flex-start" }]}>
          <GIcon name={icon} size={19} color={code === "EXPIRED" ? g.danger : g.accentText} />
          <View style={{ flex: 1, gap: 2 }}>
            <GText style={[gType.caption, align, { fontWeight: "800" }]}>{truck ? t(`Truck ${truck} · ${label}`, `الشاحنة ${truck} · ${label}`) : label}</GText>
            <GText soft style={[gType.caption, align]}>{t(...(reasons[reason] ?? reasons.UNAVAILABLE))}</GText>
          </View>
        </View>;
      }) : null}
      {open && result?.completedAt ? <GText soft style={[gType.tiny, align]}>{fmtTime(result.completedAt)}</GText> : null}
      {app.status === "PENDING" && !processing && retry ? (
        <GButton variant="secondary" icon="scan-outline" disabled={busy} onPress={run}
          label={result ? t("Check again", "إعادة الفحص") : t("Run document check", "فحص المستندات")} />
      ) : null}
    </View>
  );
}
