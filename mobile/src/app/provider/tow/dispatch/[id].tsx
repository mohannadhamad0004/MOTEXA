import { DispatchTip } from "../../../../features/tow/TowInsights";
// One request, company side = Detail: who has it (and who the customer asked for), the live map, the timeline, the facts. ONE primary
// in the footer: assign / transfer to a FREE driver (a sheet of free drivers, nearest to the pickup first: live point while Online,
// else the truck / company base; until the driver is on the way), or, for a company
// without drivers, answer it on the classic screen. Decline a new one / cancel an accepted one (reason required) are in ⋮.
// Only the driver moves a job he has.
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { GButton, Note, Sheet, StatusChip, Timeline } from "../../../../components/garage";
import type { ItemAction } from "../../../../components/ItemActionsMenu";
import { ManageEntry } from "../../../../components/manage/ManagePage";
import { Block, Facts, Loaded, Page } from "../../../../components/manage/Page";
import { useL } from "../../../../core/hooks/useL";
import { useLoad } from "../../../../core/hooks/useLoad";
import { OrderMap } from "../../../../features/orders/orderBits";
import { toSteps, towTone } from "../../../../features/requests/garageBits";
import { buildTimeline, useProblemLabels, useTowStatusLabels } from "../../../../features/requests/requestBits";
import { TowTimelineStatus, companyTowRequests } from "../../../../features/requests/requestsService";
import { companyDispatch, liveLabel } from "../../../../features/tow/dispatchService";

const DRIVER_PATH: TowTimelineStatus[] = ["REQUESTED", "ACCEPTED", "EN_ROUTE", "ARRIVED", "LOADING", "IN_PROGRESS", "DELIVERED", "COMPLETED"];
const COMPANY_PATH: TowTimelineStatus[] = ["REQUESTED", "ACCEPTED", "EN_ROUTE", "IN_PROGRESS", "COMPLETED"];

export default function CompanyDispatchDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useL();
  const L = useTowStatusLabels();
  const problem = useProblemLabels();
  const state = useLoad(() => Promise.all([companyTowRequests.get(id), companyDispatch.drivers(), companyDispatch.nearest(id)]).then(([r, drivers, nearest]) => ({ r, drivers, nearest })), [id], 10_000);
  const [picking, setPicking] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const r = state.data?.r, drivers = state.data?.drivers ?? [];
  let stage: TowTimelineStatus | undefined = r?.status;
  if (r?.status === "EN_ROUTE" && r.loadingAt) stage = "LOADING";
  else if (r?.status === "EN_ROUTE" && r.arrivedAt) stage = "ARRIVED";
  else if (r?.status === "IN_PROGRESS" && r.deliveredAt) stage = "DELIVERED";
  const free = (state.data?.nearest ?? []).filter((d) => d.id !== r?.driver?.id);
  const away = (d: { distanceKm: number | null; source: string }) => d.distanceKm === null ? t("distance unknown", "المسافة غير معروفة") : `${d.distanceKm} ${t("km", "كم")} · ${d.source === "live" ? t("live", "مباشر") : t("from base", "من المقر")}`;
  const live = r?.driver?.live ?? null;
  const assign = async (driverId: string) => {
    setBusy(true); setError(null);
    try { await companyDispatch.assign(id, driverId); setPicking(false); await state.reload(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const actions: ItemAction[] = !r ? [] : [
    ...(r.status === "REQUESTED" ? [{ key: "decline", label: t("Decline request", "رفض الطلب"), icon: "close-circle-outline" as const, destructive: true,
      confirm: { title: t("Decline this request?", "رفض هذا الطلب؟"), confirmLabel: t("Decline", "رفض"), reason: { label: t("Reason (the customer sees this)", "السبب (يراه الزبون)"), required: true } },
      run: (why?: string) => companyTowRequests.decline(r.id, why ?? "").then(() => state.reload()) }] : []),
    ...(r.status === "ACCEPTED" || r.status === "EN_ROUTE" ? [{ key: "cancel", label: t("Cancel job", "إلغاء المهمة"), icon: "close-circle-outline" as const, destructive: true,
      confirm: { title: t("Cancel this job?", "إلغاء هذه المهمة؟"), confirmLabel: t("Cancel job", "إلغاء المهمة"), reason: { label: t("Reason (the customer sees this)", "السبب (يراه الزبون)"), required: true } },
      run: (why?: string) => companyTowRequests.cancel(r.id, why ?? "").then(() => state.reload()) }] : []),
  ];
  const classic = !!r && !r.driver && (r.status === "REQUESTED" && !drivers.length || ["ACCEPTED", "EN_ROUTE", "IN_PROGRESS"].includes(r.status));
  const footer = !r ? undefined : r.canReassign && drivers.length
    ? <GButton icon="person-add-outline" label={r.driver ? t("Transfer to another driver", "التحويل إلى سائق آخر") : t("Assign a driver", "إسناد سائق")} busy={busy} disabled={busy} onPress={() => setPicking(true)} />
    : classic ? <GButton icon="open-outline" label={r.status === "REQUESTED" ? t("Answer and choose a truck", "الرد واختيار شاحنة") : t("Update job", "تحديث المهمة")} onPress={() => router.push({ pathname: "/provider/tow/requests/[id]", params: { id: r.id } })} />
    : undefined;
  return (
    <Page title={r ? `${r.customerName} · ${r.vehicle.make} ${r.vehicle.model}` : t("Request", "الطلب")} line={r?.pickupAddress ?? undefined} actions={actions.length ? actions : undefined}
      onRefresh={() => void state.reload()} refreshing={false} footer={footer}>
      <Loaded state={state}>{({ r }) => (
        <>
          <View style={{ alignSelf: "flex-start" }}><StatusChip tone={towTone(r.status)} label={L[stage ?? r.status]} /></View>
          {error ? <Note tone="danger" icon="alert-circle-outline">{error}</Note> : null}
          {r.driver && r.status !== "REQUESTED" ? <ManageEntry icon="chatbubbles-outline" title={t("Job conversation", "محادثة المهمة")}
            sub={t("Read-only", "للقراءة فقط")} onPress={() => router.push({ pathname: "/provider/tow/dispatch/chat", params: { id: r.id } })} /> : null}
          <Block title={t("Driver", "السائق")}>
            <Facts rows={[[t("Driver", "السائق"), r.driver ? `${r.driver.name} · ${liveLabel(live, t)}` : t("No driver yet", "لا يوجد سائق بعد")], [t("The customer asked for", "طلب الزبون"), r.requestedDriver?.name]]} />
          </Block>
          {r.canReassign && (r.status === "ACCEPTED" || r.status === "EN_ROUTE") && r.driver ? <Note icon="information-circle-outline">{t("Transferring frees the current truck; the customer is told and sees the new driver's card; the new driver accepts with his own truck.", "التحويل يحرّر الشاحنة الحالية؛ يُبلَّغ الزبون ويرى بطاقة السائق الجديد؛ ويقبل السائق الجديد بشاحنته.")}</Note> : null}
          {r.approximate ? <Note icon="location-outline">{t("Approximate area. The address and phone are shared after acceptance.", "المنطقة تقريبية. يظهر العنوان ورقم الهاتف بعد القبول.")}</Note> : null}
          {r.pickup ? <OrderMap orderId={`tow:${r.id}`} height={260} delivery={r.pickup} shop={null} courier={live ? { lat: live.lat, lng: live.lng } : null} /> : null}
          <Block title={t("Status", "الحالة")}>
            <View style={{ paddingVertical: 10 }}><Timeline steps={toSteps(buildTimeline(r.driver ? DRIVER_PATH : COMPANY_PATH, r.timeline, stage ?? r.status, L))} /></View>
          </Block>
          <Block title={t("Details", "التفاصيل")}>
            <Facts rows={[[t("Pickup", "الاستلام"), r.pickupAddress], [t("Destination", "الوجهة"), r.dropoffAddress], [t("Problem", "المشكلة"), problem[r.problemType]],
              [t("Customer phone", "هاتف الزبون"), r.contactPhone], [t("Notes", "ملاحظات"), r.notes], [t("Truck", "الشاحنة"), r.truck ? [r.truck.plateNumber, r.truck.make, r.truck.model].filter(Boolean).join(" · ") : null]]} />
          </Block>
        </>
      )}</Loaded>
      <Sheet visible={picking} onClose={() => setPicking(false)} title={r?.driver ? t("Transfer to a free driver", "التحويل إلى سائق متاح") : t("Assign to a free driver", "الإسناد إلى سائق متاح")} closeLabel={t("Close", "إغلاق")}>
        <View style={{ gap: 8 }}>
          {picking && free.length > 0 && r?.canReassign ? <DispatchTip key={[id, r.status, r.driver?.id, ...free.map(d => d.id)].join(":")} id={id} free={free} /> : null}
          {free.length ? free.map((d, i) => <ManageEntry key={d.id} icon={i === 0 ? "navigate-outline" : "person-outline"} title={i === 0 ? `${d.name} · ${t("nearest", "الأقرب")}` : d.name} sub={away(d)} onPress={() => void assign(d.id)} />)
            : <Note>{t("No other driver is free right now.", "لا يوجد سائق آخر متاح الآن.")}</Note>}
          {error ? <Note tone="danger" icon="alert-circle-outline">{error}</Note> : null}
        </View>
      </Sheet>
    </Page>
  );
}
