/** Existing MOTEXA values: keep the established visual identity. */
export const motion = {
  press: 120,
  release: 180,
  reveal: 380,
  selection: 220,
} as const;
export const layout = {
  pagePadding: 20,
  contentWidth: 760,
  fieldHeight: 56,
  touchTarget: 44,
  cardRadius: 24,
} as const;
export const palette = {
  canvas: ["#FFF9EF", "#FBF0E0", "#F3DFC4"] as const,
  canvasDark: ["#17100C", "#17100C", "#17100C"] as const,
  border: "#C69C6E",
  borderDark: "#9B7852",
  ink: "#432D1E",
  inkDark: "#FFF5EA",
  muted: "#62452D",
  mutedDark: "#BFA99B",
} as const;

/** Warm workspace values shared by the existing mechanic and administration screens. */
export const workspace = {
  cream:'#FFF9EF', surface:'#FFFAF1', chocolate:'#432D1E', primary:'#573822',
  bronze:'#E0A36F', border:'#E5D1B3', muted:'#80664C',
  cardRadius:26, cardPadding:20, controlHeight:48, bodySize:14, captionSize:12,
} as const;

/** Approved MOTEXA automotive palette. References refine composition, not brand colors. */
export const automotive = {
 dark:{canvas:'#17100C',surface:'#2B1C16',soft:'#38261D',ink:'#FFF5EA',muted:'#BFA99B',inactive:'#746258',bronze:'#E0A36F',border:'#513A2D'},
 light:{canvas:'#FFF9EF',surface:'#FFFAF1',soft:'#F1E1CE',ink:'#432D1E',muted:'#80664C',inactive:'#9B8878',bronze:'#986333',border:'#E3CDB4'},
 radius:{hero:34,panel:26,control:17},
 spacing:{page:20,section:28,gap:14},
} as const;

/** Shared owner showcase scale, also consumed by the web Service selection. */
export const ownerShowcase = {
  color: {
    cream: '#FBF4EA', espresso: '#2A1B12', copper: '#C89B6A', gold: '#E0BE92',
    light: {canvas:'#FBF4EA',surface:'#FDF7EF',soft:'#F1E1CE',ink:'#2A1B12',muted:'#6D5140',inactive:'#796659',bronze:'#855324',border:'#CDAE90'},
    dark: {canvas:'#19120F',surface:'#261C17',soft:'#36271E',ink:'#FAE9D7',muted:'#D1B9A6',inactive:'#B3A094',bronze:'#E0BE92',border:'#876447'},
  },
  typography: {caption:11, body:14, heading:22, hero:34, ui:'ServiceJakarta', arabic:'ServiceArabic'},
  spacing: {small:7, gap:12, page:18, section:26, stickyControl:56},
  radius: {control:19, card:22, panel:26, hero:29},
  shadows: {surface:'0 10px 27px #56331b13, 0 2px 5px #56331b12', dark:'0 12px 28px #120D0B66'},
  motion: {feedback:220, arrive:360, scene:600, curve:[.22, 1, .36, 1] as const},
} as const;

export const workshopJourney = {
  light: {
    surface:'#FFFAF1', highlight:'#F1D8B5', track:'#E9D5BC', border:'#D5B491', stripe:'#FFF8EB',
    filled:'#A36F43',
  },
  dark: {
    surface:'#2B2019', highlight:'#5C422D', track:'#4A372A', border:'#8A6346', stripe:'#E6BE98',
    filled:'#D7AA7F',
  },
} as const;
