// Position is a fraction so rotation does not animate from an obsolete pixel offset.
export function tabPosition(index: number, count: number, rtl: boolean) {
  const slot = (index + 0.5) / count;
  return rtl ? 1 - slot : slot;
}

export function barPath(width: number, count: number, x: number) {
  "worklet";
  if (!width || !count) return "";
  const half = Math.min(38, width / count / 2);
  const bend = half - 8;
  // Taper the corners when the notch is over the first or last tab.
  const left = Math.max(0, x - half);
  const right = Math.min(width, x + half);
  const start = Math.min(30, left);
  const end = Math.max(width - 30, right);
  return `M ${start} 15 H ${left}
    C ${x - bend} 15 ${x - bend} 46 ${x} 46
    C ${x + bend} 46 ${x + bend} 15 ${right} 15
    H ${end} Q ${width} 15 ${width} 48 V 52
    Q ${width} 76 ${width - 30} 76 H 30 Q 0 76 0 52 V 48 Q 0 15 ${start} 15 Z`;
}
