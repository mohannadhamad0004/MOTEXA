import { useState } from "react";
import { View } from "react-native";
import { Text } from "./MotexaVisual";
import { useMechanicTheme } from "./MechanicUI";
import { WorkspaceBadge, WorkspaceButton, WorkspaceCard } from "./MechanicWorkspaceUI";
import report from "./mechanic-verification-results.json";

const cases = {
  matching: ["Matching", "مطابقة"],
  mismatching: ["Mismatching", "غير مطابقة"],
  expired: ["Expired", "منتهية الصلاحية"],
  unclear: ["Unclear", "غير واضحة"],
} as const;

const decisions = {
  approve: ["Approved", "معتمدة"],
  reject: ["Rejected", "مرفوضة"],
  manual_review: ["Manual review", "مراجعة يدوية"],
} as const;

const fields = {
  id: ["ID", "الهوية"],
  name: ["Name", "الاسم"],
  specialty: ["Specialty", "التخصص"],
  expiry: ["Expiry", "الصلاحية"],
} as const;

const evidenceLabels = {
  match: ["Match", "مطابق"],
  mismatch: ["Mismatch", "غير مطابق"],
  unclear: ["Unclear", "غير واضح"],
  valid: ["Valid", "سارية"],
  expired: ["Expired", "منتهية"],
} as const;

export default function MechanicVerificationSimulation() {
  const [expanded, setExpanded] = useState(false);
  const m = useMechanicTheme();
  const translate = ([en, ar]: readonly [string, string]) => m.t(en, ar);
  const detailStyle = { color: m.muted, textAlign: m.align, fontSize: 13, lineHeight: 22 };
  return (
    <View style={{ gap: 10 }}>
      <WorkspaceButton
        secondary
        small
        icon="document-text-outline"
        label={expanded
          ? m.t("Hide simulation results", "إخفاء نتائج المحاكاة")
          : m.t("Document verification simulation", "محاكاة التحقق من الوثائق")}
        onPress={() => setExpanded((open) => !open)}
      />
      {expanded && (
        <WorkspaceCard>
          <Text accessibilityRole="header" style={{ color: m.ink, textAlign: m.align, fontWeight: "600" }}>
            {m.t("Academic simulation · fictional applications", "محاكاة أكاديمية · طلبات خيالية")}
          </Text>
          <Text style={detailStyle}>
            {m.t(
              `Held-out results · image classification ${report.classifierCorrect}/${report.testCount} · OCR on readable specimens ${report.ocrCorrect}/${report.ocrTotal} fields · decisions ${report.decisionCorrect}/${report.testCount}`,
              `نتائج عينة الاختبار · تصنيف الصور ${report.classifierCorrect}/${report.testCount} · قراءة حقول العينات الواضحة ${report.ocrCorrect}/${report.ocrTotal} · القرارات ${report.decisionCorrect}/${report.testCount}`,
            )}
          </Text>
          {report.results.map((sample) => {
            const decision = sample.decision as keyof typeof decisions;
            const testCase = cases[sample.case as keyof typeof cases];
            const expected = decisions[sample.expected as keyof typeof decisions];
            const evidence = (Object.keys(fields) as (keyof typeof fields)[]).map((field) => {
              const status = sample.evidence[field] as keyof typeof evidenceLabels;
              return [translate(fields[field]), translate(evidenceLabels[status])].join(" — ");
            });
            return (
              <View key={sample.sample} style={{ borderTopWidth: 1, borderColor: m.border, paddingTop: 10, gap: 5 }}>
                <Text style={{ color: m.ink, textAlign: m.align }}>
                  {sample.sample} · {translate(testCase)} · {sample.score}/100
                </Text>
                <View style={{ flexDirection: m.row }}>
                  <WorkspaceBadge
                    label={translate(decisions[decision])}
                    tone={decision === "approve" ? "green" : decision === "reject" ? "red" : "grey"}
                  />
                </View>
                <Text style={detailStyle}>{evidence.join(" · ")}</Text>
                {sample.decision !== sample.expected && (
                  <Text style={detailStyle}>{m.t("Expected", "المتوقع")} · {translate(expected)}</Text>
                )}
              </View>
            );
          })}
        </WorkspaceCard>
      )}
    </View>
  );
}
