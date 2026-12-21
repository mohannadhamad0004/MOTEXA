import { useRef, useState } from "react";
import { Keyboard, View } from "react-native";
import { Field, GButton, GText, Toggle } from "../../components/garage";
import { findCategory, labelOf } from "../../core/constants/categories";
import { useL } from "../../core/hooks/useL";
import { gType, useGarageTheme } from "../../theme/garage";
import { usePartLabels } from "../catalog/partAttrs";
import { openFields, type DraftFields, type ListingDraft, type ProtectedFields } from "./listingDraft";
import { partsShopService, type ProductInput } from "./partsService";

type Props = {
  product: ProductInput;
  protectedFields: ProtectedFields;
  onApply: (fields: DraftFields, confirmFit: boolean) => void;
};

export function ListingAssistant({ product, protectedFields, onApply }: Props) {
  const { t, isArabic } = useL();
  const { g, align, row } = useGarageTheme();
  const labels = usePartLabels();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<ListingDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmFit, setConfirmFit] = useState(false);
  const [applied, setApplied] = useState(false);
  const requestId = useRef(0);

  function reset() {
    requestId.current++;
    setBusy(false);
    setDraft(null);
    setError("");
    setConfirmFit(false);
  }
  async function preview() {
    Keyboard.dismiss();
    reset();
    const id = requestId.current;
    setBusy(true);
    try {
      const result = await partsShopService.draftListing(text.trim());
      if (id === requestId.current) setDraft(result);
    } catch (e) {
      if (id !== requestId.current) return;
      const status = (e as { status?: number }).status;
      setError(status === 429 ? t("Please wait a minute before trying again.", "انتظر دقيقة قبل المحاولة مجددًا.")
        : t("Couldn’t prepare a draft. Retry or fill in the form below.", "تعذّر تجهيز المسودة. حاول مجددًا أو أكمل النموذج أدناه."));
    } finally {
      if (id === requestId.current) setBusy(false);
    }
  }
  if (!open) return <View style={{ gap: 6 }}>
    <GButton label={t("Fill with AI", "تعبئة بالذكاء الاصطناعي")} icon="sparkles-outline" variant="secondary"
      onPress={() => { setOpen(true); setApplied(false); }} />
    {applied ? <GText accessibilityLiveRegion="polite" style={[gType.bodySm, align, { color: g.accentText }]}>
      {t("Draft applied. Review each step before saving.", "تم تطبيق المسودة. راجع كل خطوة قبل الحفظ.")}
    </GText> : null}
  </View>;

  const fields = openFields(draft?.fields ?? {}, product, protectedFields);
  const fit = fields.fitment;
  const entries = [
    [t("Part name", "اسم القطعة"), fields.name],
    [t("Brand", "العلامة التجارية"), fields.brand],
    [t("Part number", "رقم القطعة"), fields.partNumber],
    [t("Category", "الفئة"), labelOf(findCategory(fields.category), isArabic)],
    [t("Condition", "الحالة"), fields.condition && labels.condition[fields.condition]],
    [t("Type", "النوع"), fields.partType && labels.type[fields.partType]],
    [t("Price", "السعر"), fields.price == null ? "" : "₪ " + fields.price.toFixed(2)],
    [t("Stock", "المخزون"), fields.stock?.toString()],
    [t("Description", "الوصف"), fields.description],
  ].filter(([, value]) => !!value);

  return <View style={{ padding: 14, gap: 10, borderRadius: 18, backgroundColor: g.card, borderWidth: 1, borderColor: g.line }}>
    <GText style={[gType.title, align]}>{t("Listing assistant", "مساعد إضافة القطع")}</GText>
    {!draft ? <>
      <GText soft style={[gType.bodySm, align]}>{t("Include brand, part number, price, quantity and vehicle years. Your entries below are kept.", "اذكر العلامة ورقم القطعة والسعر والكمية وسنوات السيارة. سنحتفظ بما أدخلته أدناه.")}</GText>
      <Field label={t("Describe one part", "صف قطعة واحدة")} value={text} maxLength={600} multiline
        placeholder={t("Bosch brake pads for Toyota Corolla 2014–2019, ₪180, stock 10", "فحمات بريك بوش لتويوتا كورولا من ٢٠١٤ إلى ٢٠١٩، سعرها ١٨٠ شيكل، ١٠ قطع")}
        onChangeText={value => { reset(); setText(value); }} />
      {error ? <GText accessibilityLiveRegion="polite" style={[gType.bodySm, align, { color: g.danger }]}>{error}</GText> : null}
      <GButton label={busy ? t("Preparing draft…", "جارٍ إعداد المسودة…") : t("Preview draft", "معاينة المسودة")} icon="sparkles-outline"
        disabled={text.trim().length < 3 || !/\p{L}/u.test(text)} busy={busy} onPress={() => void preview()} />
    </> : <>
      <GText accessibilityLiveRegion="polite" style={[gType.label, align, { color: g.accentText }]}>
        {draft.source === "local-ai" ? t("Local AI draft", "مسودة بالذكاء الاصطناعي المحلي") : t("Basic extraction only", "استخراج أساسي فقط")}
      </GText>
      {entries.map(([key, value]) => <View key={key} style={[row, { gap: 8, borderBottomWidth: 1, paddingBottom: 7, borderColor: g.line }]}>
        <GText soft style={[gType.bodySm, align, { flex: 2 }]}>{key}</GText>
        <GText style={[gType.label, align, { flex: 3 }]}>{value}</GText>
      </View>)}
      {fit ? <View>
        <GText style={[gType.label, align]}>{fit.make + " " + fit.model + " · " + fit.yearFrom + (fit.yearTo === fit.yearFrom ? "" : "–" + fit.yearTo)}</GText>
        <Toggle label={t("I confirm this fit", "أؤكد توافق القطعة")} value={confirmFit} onChange={setConfirmFit} />
      </View> : null}
      <GText soft style={[gType.bodySm, align]}>
        {entries.length || fit ? t("Review all details before saving. Confirm fit only if verified. Check any OEM claim yourself.", "راجع التفاصيل قبل الحفظ. أكّد التوافق فقط بعد التحقّق منه، وتحقّق من أصالة القطعة بنفسك.")
          : t("No new fields found. Add details or continue manually.", "لم نجد حقولًا جديدة. أضف تفاصيل أو أكمل يدويًا.")}
      </GText>
      {entries.length || fit ? <GButton label={t("Apply draft", "تطبيق المسودة")} icon="checkmark" disabled={!entries.length && !confirmFit}
        onPress={() => { onApply(fields, confirmFit); reset(); setOpen(false); setText(""); setApplied(true); }} /> : null}
      <GButton label={t("Edit text", "تعديل النص")} variant="secondary" onPress={reset} />
    </>}
    <GButton label={t("Cancel", "إلغاء")} variant="ghost" onPress={() => { reset(); setOpen(false); setText(""); }} />
  </View>;
}
