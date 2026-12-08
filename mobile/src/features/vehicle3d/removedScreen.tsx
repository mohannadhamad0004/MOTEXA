import { Note } from "../../components/garage";
import { Page } from "../../components/manage/Page";
import { useL } from "../../core/hooks/useL";
import { CAR_3D_UNAVAILABLE } from "../car3d/availabilityText";

// REMOVED FROM UX (Dec 2026) – delete after the defense
export function RemovedCustomerCar3DScreen() {
  const { t } = useL();
  return <Page title={t("Car 3D view", "عرض السيارة ثلاثي الأبعاد")}>
    <Note>{t(...CAR_3D_UNAVAILABLE)}</Note>
  </Page>;
}

export function RemovedAdminCar3DScreen() {
  const { t } = useL();
  return <Page title={t("Vehicle 3D", "نماذج السيارات ثلاثية الأبعاد")}>
    <Note>{t("Car generation from photos was removed. Add car models from the 3D models screen.", "أُزيل إنشاء نماذج السيارات من الصور. أضف نماذج السيارات من شاشة النماذج ثلاثية الأبعاد.")}</Note>
  </Page>;
}
