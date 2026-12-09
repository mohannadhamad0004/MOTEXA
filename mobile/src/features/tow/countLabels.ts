export function freeDriverCountLabel(count: number, isArabic: boolean) {
  if (!isArabic) return `${count} free ${count === 1 ? "driver" : "drivers"}`;
  if (count === 0) return "لا يوجد سائق متاح";
  if (count === 1) return "سائق واحد متاح";
  if (count === 2) return "سائقان متاحان";
  const lastTwoDigits = count % 100;
  return lastTwoDigits >= 3 && lastTwoDigits <= 10 ? `${count} سائقين متاحين` : `${count} سائقًا متاحًا`;
}

export function towFleetCountLabel(drivers: number, trucks: number, isArabic: boolean) {
  if (isArabic) return `السائقون (${drivers}) · الشاحنات (${trucks})`;
  return `${drivers} ${drivers === 1 ? "driver" : "drivers"} · ${trucks} ${trucks === 1 ? "truck" : "trucks"}`;
}
