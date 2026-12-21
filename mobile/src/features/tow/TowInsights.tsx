import { router } from "expo-router";
import { ManageEntry } from "../../components/manage/ManagePage";
import { Block, Facts } from "../../components/manage/Page";
import { cityLabel } from "../../core/constants/cities";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { GButton, Note } from "../../components/garage";
import { fmtDateTime, useProblemLabels } from "../requests/requestBits";
import type { TowProblem } from "../requests/requestsService";
import { useLoad } from "../../core/hooks/useLoad";
import { useL } from "../../core/hooks/useL";
import { api } from "../shared/api";
import type { NearestDriver } from "./dispatchService";

const base = "/tow/insights/";
type Pick = { id: string; reason: "requested" | "distance" | "departure"; minutes?: number; samples?: number };

export function DispatchTip({ id, free }: { id: string; free: NearestDriver[] }) {
  const { t } = useL();
  const state = useLoad(() => api<{ pick: Pick | null }>("GET", base + "dispatch/" + id), [id]);
  const pick = state.data?.pick;
  const driver = free.find(d => d.id === pick?.id);
  if (state.loading) return <Note>{t("Checking available drivers…", "جارٍ فحص السائقين المتاحين…")}</Note>;
  if (state.error || !driver || !pick) return <Note>{t("No suggestion. Choose a driver below.", "لا يوجد اقتراح. اختر سائقاً من القائمة.")}</Note>;
  const why = pick.reason === "requested" ? t("Requested by the customer.", "طلبه الزبون.")
    : pick.reason === "departure" ? t(
      `Among nearby drivers, shortest median time to depart after accepting. ${pick.minutes} min across ${pick.samples} jobs.`,
      `أقصر وقت وسيط للانطلاق بعد القبول بين السائقين القريبين. ${pick.minutes} دقيقة عبر ${pick.samples} مهمة.`)
    : t("Closest eligible driver by estimated distance.", "أقرب سائق مؤهل حسب المسافة التقديرية.");
  return <Note icon="navigate-outline">{t("Suggested", "المقترح")} · {driver.name}{"\n"}{why} {t("Check truck suitability before assigning.", "تأكد من ملاءمة الشاحنة قبل الإسناد.")}</Note>;
}

// Run only on a tap. Key this component by input so an old answer cannot
// replace a newer note or another account's data.
function OnDemand<T>({ label, load, children }: { label: string; load: () => Promise<T>; children: (data: T) => ReactNode }) {
  const { t } = useL();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<T | null>(null);
  async function check() {
    setBusy(true);
    setFailed(false);
    setResult(null);
    try { setResult(await load()); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <View style={{ gap: 8, paddingVertical: 8 }}>
    <GButton icon="sparkles-outline" label={label} variant="secondary" busy={busy} onPress={() => void check()} />
    {failed ? <Note>{t("Unavailable right now. Try again later.", "الخدمة غير متاحة حالياً. حاول لاحقاً.")}</Note> : null}
    {result ? children(result) : null}
  </View>;
}

type Suggestion = { problem: TowProblem | null; source: "model" | "keywords" | "unclear" };
export function TowProblemTip({ notes, apply, chosen }: { chosen: TowProblem | null; notes: string; apply: (problem: TowProblem) => void }) {
  const { t } = useL();
  const labels = useProblemLabels();
  if (notes.trim().length < 3) return null;
  return <OnDemand key={notes} label={t("Suggest from notes", "اقترح من الملاحظات")}
    load={() => api<Suggestion>("POST", base + "problem", { notes })}>
    {({ problem, source }) => problem ? <>
      <Note>{source === "model" ? t("Local AI suggestion", "اقتراح الذكاء الاصطناعي المحلي") : t("Keyword match", "مطابقة كلمات")} · {labels[problem]}</Note>
      <GButton variant="ghost" disabled={chosen === problem} label={chosen === problem ? t("Selected", "تم الاختيار") : t("Use suggestion", "استخدم الاقتراح")} onPress={() => apply(problem)} />
    </> : <Note>{t("Please choose the problem above.", "يرجى اختيار المشكلة من الأعلى.")}</Note>}
  </OnDemand>;
}

type Forecast = { tooLarge: boolean; areas: { city: string; startHour: number; estimate: number; total: number }[] };
const clock = (hour: number) => String(hour % 24).padStart(2, "0") + ":00";

export function DemandForecast() {
  const { t, isArabic } = useL();
  return <Block title={t("Demand by area", "الطلب حسب المنطقة")}>
    <OnDemand label={t("Estimate next week", "تقدير الأسبوع القادم")} load={() => api<Forecast>("GET", base + "forecast")}>
      {({ tooLarge, areas }) => areas.length ? <>
        <Note>{t("Expected jobs over the next 7 days by nearby city and Palestine time. Recent weeks count more. Based on completed jobs only.",
          "المهام المتوقعة خلال ٧ أيام حسب أقرب مدينة وبتوقيت فلسطين. للأسابيع الأخيرة وزن أكبر. التقدير حسب المهام المكتملة فقط.")}</Note>
        <Facts rows={areas.map(a => [cityLabel(a.city, isArabic) + "\n" + clock(a.startHour) + " – " + clock(a.startHour + 6),
          t(`≈ ${a.estimate} jobs · ${a.total} in 28 days`, `نحو ${a.estimate} مهمة · ${a.total} خلال ٢٨ يوماً`)])} />
      </> : <Note>{tooLarge ? t("Too many jobs to estimate reliably.", "عدد المهام أكبر من حد التقدير.")
        : t("Needs 5 mapped jobs in the same area and time window across at least 3 of the past 4 weeks.",
          "يتطلب ٥ مهام بمواقع محددة في نفس المنطقة والفترة خلال ٣ أسابيع على الأقل من آخر ٤ أسابيع.")}</Note>}
    </OnDemand>
  </Block>;
}

type Workload = { mode: "jobs" | "minutes"; balanced: boolean;
  drivers: { name: string; jobs: number; minutes: number | null; lightest: boolean }[] };

export function WorkloadPanel() {
  const { t } = useL();
  return <Block title={t("Driver workload · 24 hours", "عبء السائقين · ٢٤ ساعة")}>
    <OnDemand label={t("Compare free drivers", "مقارنة السائقين المتاحين")} load={() => api<Workload>("GET", base + "workload")}>
      {r => r.drivers.length ? <>
        <Note>{r.mode === "minutes" ? t("Minutes on completed jobs, starting at acceptance.", "دقائق العمل في المهام المكتملة من وقت القبول.")
          : t("Some times are missing. Comparing completed jobs.", "بعض الأوقات مفقودة. المقارنة حسب عدد المهام المكتملة.")}
          {" "}{r.drivers.length < 2 ? t("Only one free driver.", "سائق واحد متاح.")
            : r.balanced ? t("Workloads are equal.", "عبء العمل متساوٍ.")
            : t("If distance and truck suitability are similar, consider the lightest load.", "عند تقارب المسافة وملاءمة الشاحنة، يُفضّل مَن لديه أقل عبء.")}</Note>
        <Facts rows={r.drivers.map(d => [d.name, [
          d.lightest ? t("Lightest", "الأخف") : null,
          d.minutes === null ? null : t(`${d.minutes} min`, `${d.minutes} د`), t(`${d.jobs} jobs`, `${d.jobs} مهمة`),
        ].filter(Boolean).join(" · ")])} />
      </> : <Note>{t("No free drivers.", "لا يوجد سائقون متاحون.")}</Note>}
    </OnDemand>
  </Block>;
}

type ReviewSummary = { total: number; low: number; source: "none" | "model" | "keywords"; sample: number;
  topics: { topic: "SPEED" | "CARE" | "COMMUNICATION" | "PRICE" | "OTHER"; count: number; low: number }[] };

export function ReviewInsights({ companyId }: { companyId?: string }) {
  const { t } = useL();
  const labels = { SPEED: t("Punctuality", "المواعيد"), CARE: t("Vehicle care", "العناية بالسيارة"),
    COMMUNICATION: t("Communication", "التواصل"), PRICE: t("Price", "السعر"), OTHER: t("Other", "أخرى") };
  const path = companyId ? "reviews/" + companyId : "reviews";
  return <Block title={t("Company reviews · 30 days", "تقييمات الشركة · ٣٠ يوماً")}>
    <OnDemand key={path} label={t("Analyze reviews", "تحليل التقييمات")} load={() => api<ReviewSummary>("GET", base + path)}>
      {r => r.total ? <>
        <Facts rows={[[t("Ratings", "التقييمات"), r.total], [t("1–2 stars", "نجمة أو نجمتان"), r.low]]} />
        {r.sample ? <>
          <Note>{r.source === "model" ? t("Local AI topics", "مواضيع بالذكاء الاصطناعي المحلي") : t("Keyword topics", "مواضيع حسب الكلمات")}
            {" · "}{t(`${r.sample} recent comments`, `${r.sample} من أحدث التعليقات`)}</Note>
          <Facts rows={r.topics.map(row => [labels[row.topic], t(`${row.count} mentions · ${row.low} rated 1–2`, `${row.count} إشارة · ${row.low} بتقييم ١–٢`)])} />
        </> : <Note>{t("No written feedback.", "لا توجد تعليقات مكتوبة.")}</Note>}
      </> : <Note>{t("No ratings in this period.", "لا توجد تقييمات خلال هذه الفترة.")}</Note>}
    </OnDemand>
  </Block>;
}

type Patterns = { patterns: { id: string; count: number; at: string }[] };
export function PatternReview() {
  const { t } = useL();
  return <Block title={t("Cancellation patterns", "أنماط الإلغاء")}>
    <OnDemand label={t("Check last 24 hours", "فحص آخر ٢٤ ساعة")} load={() => api<Patterns>("GET", base + "patterns")}>
      {({ patterns }) => <>
        <Note>{t("Review only. Shows up to 10 accounts with 3 or more cancellations within 10 minutes of requesting. Open the latest case to check the context.",
          "للمراجعة فقط. يظهر حتى ١٠ حسابات ألغت ٣ طلبات أو أكثر خلال ١٠ دقائق من كل طلب. افتح أحدث حالة للتحقق من السياق.")}</Note>
        {patterns.length ? patterns.map(p => <ManageEntry key={p.id} icon="time-outline"
          title={t(`${p.count} quick cancellations`, `${p.count} إلغاءات سريعة`)}
          sub={fmtDateTime(p.at)} onPress={() => router.push({ pathname: "/dept/tows/[id]", params: { id: p.id } })} />)
          : <Note>{t("No matching cases.", "لا توجد حالات مطابقة.")}</Note>}
      </>}
    </OnDemand>
  </Block>;
}
