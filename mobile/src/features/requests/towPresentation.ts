import type { TowStatus } from "./requestsService";

export function towStageLabel(t: (en: string, ar: string) => string, stage?: string) {
  switch (stage) {
    case "ARRIVED": return t("Arrived", "وصل");
    case "LOADING": return t("Loading", "التحميل");
    case "TOWING": return t("Towing", "جارٍ السحب");
    case "DELIVERED": return t("Delivered", "تم التسليم");
    default: return null;
  }
}

export function towHeadline(t: (en: string, ar: string) => string, status: TowStatus, name: string, stage?: string) {
  switch (status) {
    case "REQUESTED":
      return t(`Waiting for ${name} to answer`, `بانتظار رد ${name}`);
    case "ACCEPTED":
      return t(`${name} accepted your request`, `${name} قبلت طلبك`);
    case "EN_ROUTE":
      if (stage === "ARRIVED") return t("Your driver has arrived", "وصل سائقك");
      if (stage === "LOADING") return t("Your car is being loaded", "يتم تحميل سيارتك");
      return t(`${name} is on the way`, `${name} في الطريق إليك`);
    case "IN_PROGRESS":
      if (stage === "TOWING") return t("Your car is being towed", "يتم سحب سيارتك");
      if (stage === "DELIVERED") return t("Your car has been delivered", "تم تسليم سيارتك");
      return t(`${name} is working on your car`, `${name} تعمل على سيارتك`);
    case "COMPLETED":
      return t("Tow completed", "اكتمل السحب");
    case "DECLINED":
      return t(`${name} declined your request`, `${name} رفضت طلبك`);
    default:
      return t("Request cancelled", "تم إلغاء الطلب");
  }
}
