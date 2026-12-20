import { OwnerEditorial } from "./CustomerType";
import { OwnerStudioScene } from "./OwnerAuthHero";

import { useEffect, useState } from "react";
import { Animated, View, Image, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Text, useReducedMotion } from "./MotexaVisual";
import { useMechanicTheme, MechanicNote } from "./MechanicUI";
import { OwnerField, OwnerButton } from "./OwnerControls";
import { ownerVehicleArt } from "./OwnerVehicleCard";
import OwnerMakeBadge from "./OwnerMakeBadge";
import OwnerCarPhotoPicker from "./OwnerCarPhotoPicker";
import CustomerFuelWheel from "./CustomerFuelWheel";
import Pressable from "./MotionPressable";
import type { OwnerVehicle, OwnerVehicleInput } from "./OwnerTypes";

type Props = {
  initial?: OwnerVehicle;
  personalPhotosOnly?: boolean;
  busy: boolean;
  onSave: (v: OwnerVehicleInput) => Promise<void>;
  onCancel?: () => void;
};

const catalog: Record<string, string[]> = {
  Porsche: ["911 Carrera", "Cayenne", "Macan", "Taycan"],
  Audi: ["RS7 Sportback", "A3", "A4", "A6", "Q5", "Q7"],
  "Range Rover": ["Sport", "Velar", "Evoque"],
  Mercedes: ["C-Class", "C200", "E-Class", "S-Class", "GLC"],
  BMW: ["M8", "3 Series", "5 Series", "X5", "X6"],
  Toyota: ["Corolla", "Camry", "RAV4", "Land Cruiser"],
  Hyundai: ["Sonata", "Tucson", "Elantra"],
  Kia: ["K5", "Sportage", "Sorento"],
  Volkswagen: ["Golf", "Passat", "Tiguan"],
};

const fuels = [
  { key: "PETROL", icon: "flame-outline", en: "Petrol", ar: "بنزين" },
  { key: "DIESEL", icon: "water-outline", en: "Diesel", ar: "ديزل" },
  { key: "HYBRID", icon: "leaf-outline", en: "Hybrid", ar: "هايبرد" },
  { key: "PHEV", icon: "battery-charging-outline", en: "Plug-in hybrid", ar: "هجين قابل للشحن" },
  { key: "ELECTRIC", icon: "flash-outline", en: "Electric", ar: "كهرباء" },
] as const;

const engineOptions=[["TURBO","Turbo","تيربو"],["NATURALLY_ASPIRATED","Naturally aspirated","سحب طبيعي"]] as const;
const transmissionOptions=[["MANUAL","Manual","يدوي"],["AUTOMATIC","Automatic","أوتوماتيك"],["CVT","CVT","CVT"],
  ["DCT","Dual clutch","قابض مزدوج"],["SINGLE_SPEED","Single speed","سرعة واحدة"],["POWER_SPLIT","Power split","تقسيم القدرة"]] as const;
const drivetrainOptions=[["FWD","Front-wheel","أمامي"],["RWD","Rear-wheel","خلفي"],["AWD","All-wheel","كلي"],["4WD","Four-wheel","رباعي"]] as const;

function Specification({label,value,onChange,options,disabled}:{
  label:string;value:string|null;onChange:(value:string|null)=>void;
  options:readonly (readonly [string,string,string])[];disabled:boolean;
}){
  const m=useMechanicTheme();
  return <View style={{gap:5}} accessibilityRole="radiogroup" accessibilityLabel={label}>
    <Text style={{color:m.ink,textAlign:m.align}}>{label}</Text>
    <View style={{flexDirection:m.row,flexWrap:"wrap",gap:6}}>
      {([["","Unknown","غير معروف"],...options] as const).map(([id,en,ar])=>{
        const checked=(value??"")===id;
        return <Pressable key={id} accessibilityRole="radio" accessibilityState={{checked,disabled}}
          disabled={disabled} onPress={()=>onChange(id||null)}
          style={{minHeight:44,paddingHorizontal:10,justifyContent:"center",borderWidth:1,borderRadius:12,
            borderColor:checked?m.bronze:m.border,backgroundColor:checked?m.soft:m.surface}}>
          <Text style={{color:m.ink}}>{m.t(en,ar)}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

export default function OwnerVehicleEditor({
  initial,
  busy,
  onSave,
  onCancel,
}: Props) {
  const m = useMechanicTheme();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();

  const [stage, setStage] = useState(0);
  const [make, setMake] = useState(initial?.make || "Porsche");
  const [model, setModel] = useState(initial?.model || "");
  const [year, setYear] = useState(initial ? String(initial.year) : "");
  const [fuel, setFuel] = useState<OwnerVehicle["fuel"] | null>(
    initial?.fuel || null
  );
  const [engineType,setEngineType]=useState(initial?.engineType??null);
  const [transmission,setTransmission]=useState(initial?.transmission??null);
  const [drivetrain,setDrivetrain]=useState(initial?.drivetrain??null);
  const [mileage,setMileage]=useState(initial?.mileageKm==null?"":String(initial.mileageKm));
  const [specificationsOpen,setSpecificationsOpen]=useState(false);
  const [photoBase64, setPhoto] = useState<string>();
  const [photoRemove, setPhotoRemove] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const locked = busy || saving;
  const [reveal] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduced) {
      reveal.setValue(1);
      return;
    }
    reveal.setValue(0.45);
    const animation = Animated.timing(reveal, {
      toValue: 1,
      duration: 280,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [stage, make, model, reveal, reduced]);

  const steps = [
    m.t("Brand", "الشركة"),
    m.t("Model", "الموديل"),
    m.t("Details", "الوقود"),
    m.t("Photo", "الصورة"),
  ];

  const titles = [
    m.t("Add your vehicle.","أضف سيارتك."),
    m.t("Your perfect match.", "حدد موديل سيارتك."),
    m.t("The power within.", "اختر نوع الوقود."),
    m.t("Make it yours.", "أضف لمستك الخاصة."),
  ];

  const examples:Record<string,[string,number]>={Porsche:["911 Carrera",2024],Audi:["RS7 Sportback",2024],"Range Rover":["Sport",2023],Mercedes:["C-Class",2022],BMW:["M8",2023],Toyota:["Corolla",2018],Hyundai:["Sonata",2023],Kia:["K5",2023],Volkswagen:["Golf",2022]}; const example=examples[make]; const previewVehicle = {
    ...initial,
    make: make.trim(),
    model: model.trim() || example?.[0] || "",
    year: Number(year) || example?.[1] || 2024,
    fuel: fuel || "PETROL",
  } as OwnerVehicle;

  const art =
    make.trim()
      ? ownerVehicleArt(previewVehicle)
      : null;

  const photoUri = photoBase64
    ? photoBase64.startsWith("data:")
      ? photoBase64
      : `data:image/jpeg;base64,${photoBase64}`
    : !photoRemove
      ? initial?.photoDataUri
      : undefined;

  const validYear =
    /^\d{4}$/.test(year) &&
    Number(year) >= 1950 &&
    Number(year) <= new Date().getFullYear() + 1;

  function chooseMake(value: string) {
    if (value !== make) {
      setMake(value);
      setModel("");
    }
    setError("");
  }

  function next() {
    setError("");

    if (!make.trim()) {
      setError(m.t("Choose a manufacturer.", "اختر الشركة المصنعة."));
      return;
    }

    if (stage >= 1 && (!model.trim() || !validYear)) {
      setError(m.t("Enter a model and valid year.", "أدخل الموديل وسنة صحيحة."));
      return;
    }

    if (stage >= 2 && !fuel) {
      setError(m.t("Choose the fuel type.", "اختر نوع الوقود."));
      return;
    }

    setStage((v) => Math.min(v + 1, 3));
  }

  async function save() {
    if (locked) return;

    if (!make.trim() || !model.trim() || !validYear || !fuel) {
      setError(m.t("Complete your vehicle details.", "أكمل بيانات السيارة."));
      return;
    }
    const odometer=mileage.trim().replace(/[٠-٩۰-۹]/g,digit=>String(digit.charCodeAt(0)%16));
    if(odometer&&(!/^\d{1,7}$/.test(odometer)||Number(odometer)>5_000_000)){
      setError(m.t("Enter a valid odometer reading in kilometres.","أدخل قراءة عداد صحيحة بالكيلومتر."));
      setStage(2);
      setSpecificationsOpen(true);
      return;
    }

    setSaving(true);
    setError("");

    try {
      await onSave({
        make: make.trim(),
        model: model.trim(),
        year: Number(year),
        fuel,
        engineType:fuel==="ELECTRIC"?null:engineType,
        transmission,drivetrain,mileageKm:odometer?Number(odometer):null,
        ...(photoBase64
          ? { photoBase64 }
          : photoRemove
            ? { photoRemove: true }
            : {}),
      });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : m.t("Could not save vehicle.", "تعذر حفظ السيارة.")
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 8, marginTop: -16, paddingHorizontal: 2, paddingBottom: 100 }}>

      {/* Editorial heading */}
      <View style={{ gap: 2 }}>
        <Text style={{
          color: m.bronze,
          fontSize: 10,
          letterSpacing: m.ar ? 0 : 2,
          textAlign: m.align,
        }}>
          MOTEXA / VEHICLE REGISTRATION
        </Text>

        <OwnerEditorial>{titles[stage]}</OwnerEditorial>
      </View>

      {/* Progress navigation */}
      <View style={{ flexDirection: m.row, gap: 8 }}>
        {steps.map((label, i) => (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityState={{ selected: stage === i }}
            disabled={locked || i > stage}
            onPress={() => { setStage(i); setError(""); }}
            style={{ flex: 1, gap: 5, minHeight: 25 }}
          >
            <View style={{
              height: 3,
              borderRadius: 3,
              backgroundColor: i <= stage ? m.bronze : m.border,
            }} />
            <Text style={{
              fontSize: 10,
              color: i === stage ? m.ink : m.muted,
              textAlign: m.align,
            }}>
              {`0${i + 1} / ${label}`}
            </Text>
          </Pressable>
        ))}
      </View>

      {stage<3&&<OwnerStudioScene key={make} make={make} word={make.toUpperCase()} height={250} facts/>}
{stage===3&&<>{/* Signature showroom */}
      <View style={{
        height: Math.min(235, Math.max(190, width * 0.48)),
        borderRadius: 28,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: m.border,
        backgroundColor: m.surface,
      }}>
        <LinearGradient
          colors={m.dark
            ? ["#30251D", "#171310"]
            : ["#FFFDF8", "#E4D5C2"]}
          style={{ position: "absolute", inset: 0 }}
        />

        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            position: "absolute",
            top: 43,
            left: 12,
            right: 12,
            fontSize: 65,
            fontWeight: "300",
            color: m.dark ? "#FFFFFF12" : "#432D1E12",
            textAlign: "center",
          }}
        >
          {(make || "MOTEXA").toUpperCase()}
        </Text>

        <Animated.View style={{
          position: "absolute",
          top: 35,
          bottom: 26,
          left: 12,
          right: 12,
          alignItems: "center",
          justifyContent: "center",
          opacity: reveal,
        }}>
          {photoUri ? (
            <Image
              source={{ uri: photoUri }}
              resizeMode="contain"
              style={{ width: "100%", height: "100%" }}
            />
          ) : art ? (
            <Image
              source={art.source}
              resizeMode="contain"
              style={{ width: "100%", height: "100%" }}
            />
          ) : make ? (
            <OwnerMakeBadge make={make} size={100} />
          ) : (
            <Ionicons name="car-sport-outline" size={90} color={m.bronze} />
          )}
        </Animated.View>

        <View style={{
          position: "absolute",
          top: 15,
          left: 15,
          right: 15,
          flexDirection: m.row,
          justifyContent: "space-between",
          alignItems: "center",
        }}>
          <Text style={{
            color: m.bronze,
            fontSize: 10,
            letterSpacing: 1,
          }}>
            SIGNATURE / 0{stage + 1}
          </Text>
          {make !== "" && <OwnerMakeBadge make={make} size={36} />}
        </View>

        <View style={{
          position: "absolute",
          bottom: 10,
          left: 16,
          right: 16,
          gap: 3,
        }}>
          <Text style={{
            fontSize: 15,
            color: m.ink,
            textAlign: m.align,
          }}>
            {[make, model].filter(Boolean).join(" ") ||
              m.t("Your next vehicle", "سيارتك القادمة")}
          </Text>
          <Text style={{ fontSize: 10, color: m.muted, textAlign: m.align }}>
            {photoUri
              ? m.t("Your personal photo", "صورتك الشخصية")
              : art
                ? art.credit
                : m.t("Select your vehicle details", "حدد بيانات سيارتك")}
          </Text>
        </View>
      </View>

      </>}
{/* Configuration panel */}
      <View style={{
        padding: 4,borderRadius: 0,backgroundColor: "transparent",gap: 10,
      }}>

        {stage === 0 && (
          <>
            <View style={{
              flexDirection: m.row,
              flexWrap: "wrap",
              gap: 8,
            }}>
              {Object.keys(catalog).map((brand) => (
                <Pressable
                  key={brand}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: make === brand }}
                  onPress={() => chooseMake(brand)}
                  disabled={locked}
                  style={{
                    flexBasis: "29%",
                    flexGrow: 1,
                    minHeight: 78,
                    padding: 9,
                    borderRadius: 14,
                    borderWidth: 0,borderBottomWidth: 2,borderColor: make === brand ? m.bronze : "transparent",
                    backgroundColor: "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 7,
                  }}
                >
                  <OwnerMakeBadge
                    make={brand}
                    size={52} selected={make === brand}
                  />
                  <Text style={{
                    color: m.ink,
                    fontSize: 10,fontWeight: "500",letterSpacing: 1,textAlign: "center",
                  }}>
                    {brand}
                  </Text>
                  
                </Pressable>
              ))}
            </View>

            <OwnerField
              compact
              icon="search-outline"
              label={m.t("Other manufacturer", "شركة أخرى")}
              value={make}
              onChangeText={chooseMake}
              editable={!locked}
              maxLength={50}
              placeholder="e.g. Honda"
            />
          </>
        )}

        {stage === 1 && (
          <>
            <Text style={{ fontSize: 12, color: m.bronze, textAlign: m.align }}>
              {m.t("MODEL COLLECTION", "مجموعة الموديلات")}
            </Text>

            <View style={{ flexDirection: m.row, flexWrap: "wrap", gap: 8 }}>
              {(catalog[make] || []).map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: model === item }}
                  disabled={locked}
                  onPress={() => setModel(item)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 15,
                    borderRadius: 22,
                    borderWidth: 1,
                    borderColor: model === item ? m.bronze : m.border,
                    backgroundColor: model === item ? m.soft : "transparent",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: m.ink, fontSize: 12 }}>{item}</Text>
                </Pressable>
              ))}
            </View>

            <OwnerField
              compact
              label={m.t("Model", "الموديل")}
              value={model}
              onChangeText={setModel}
              editable={!locked}
              maxLength={60}
            />

            <OwnerField
              compact
              icon="calendar-outline"
              label={m.t("Model year", "سنة التصنيع")}
              value={year}
              onChangeText={setYear}
              keyboardType="number-pad"
              maxLength={4}
              editable={!locked}
              placeholder="2024"
            />
          </>
        )}

        {stage === 2 && (
          <>
          <View style={{ flexDirection: m.row, flexWrap: "wrap", gap: 12 }}>
            {fuels.map((item) => (
              <CustomerFuelWheel
                key={item.key}
                label={m.t(item.en, item.ar)}
                icon={item.icon}
                selected={fuel === item.key}
                disabled={locked}
                onPress={() => setFuel(item.key)}
              />
            ))}
          </View>
          <OwnerButton secondary label={m.t("Optional diagnostic details","بيانات تشخيصية اختيارية")}
            onPress={()=>setSpecificationsOpen(open=>!open)} />
          {specificationsOpen&&<View style={{gap:12}}>
            {fuel!=="ELECTRIC"&&<Specification label={m.t("Engine","المحرك")} value={engineType}
              onChange={setEngineType} options={engineOptions} disabled={locked}/>}
            <Specification label={m.t("Transmission","ناقل الحركة")} value={transmission}
              onChange={setTransmission} options={transmissionOptions} disabled={locked}/>
            <Specification label={m.t("Drivetrain","نظام الدفع")} value={drivetrain}
              onChange={setDrivetrain} options={drivetrainOptions} disabled={locked}/>
            <OwnerField label={m.t("Odometer (km)","عداد المسافة (كم)")} keyboardType="number-pad"
              maxLength={7} value={mileage} editable={!locked} onChangeText={setMileage}/>
          </View>}
          </>
        )}

        {stage === 3 && (
          <>
            <Text style={{
              fontSize: 18,
              color: m.ink,
              textAlign: m.align,
            }}>
              {m.t("Your vehicle. Your signature.", "سيارتك. بصمتك.")}
            </Text>

            <OwnerCarPhotoPicker
              vehicle={initial}
              base64={photoBase64}
              removed={photoRemove}
              busy={locked}
              compact
              onChange={(photo, remove) => {
                setPhoto(photo);
                setPhotoRemove(!!remove);
                setError("");
              }}
            />

            <View style={{
              padding: 15,
              gap: 12,
              borderRadius: 18,
              backgroundColor: m.soft,
            }}>
              {[
                [m.t("Manufacturer", "الشركة"), make],
                [m.t("Model", "الموديل"), model],
                [m.t("Year", "السنة"), year],
                [
                  m.t("Details", "الوقود"),
                  fuels.find((f) => f.key === fuel)
                    ? m.t(
                        fuels.find((f) => f.key === fuel)!.en,
                        fuels.find((f) => f.key === fuel)!.ar
                      )
                    : "",
                ],
              ].map(([label, value]) => (
                <View key={label} style={{
                  flexDirection: m.row,
                  justifyContent: "space-between",
                  gap: 10,
                }}>
                  <Text style={{ fontSize: 12, color: m.muted }}>{label}</Text>
                  <Text style={{ fontSize: 13, color: m.ink }}>{value}</Text>
                </View>
              ))}
            </View>
          </>
        )}
      </View>

      {!!error && <MechanicNote error>{error}</MechanicNote>}

      <OwnerButton
        label={
          stage === 3
            ? m.t(initial ? "Save changes" : "Complete my collection",
                initial ? "حفظ التعديلات" : "إضافة إلى مجموعتي")
            : m.t("Continue", "متابعة")
        }
        onPress={() => stage === 3 ? void save() : next()}
        busy={locked}
      />

      {(stage > 0 || onCancel) && (
        <OwnerButton
          secondary
          label={stage > 0
            ? m.t("Previous step", "الخطوة السابقة")
            : m.t("Back to garage", "العودة إلى سياراتي")}
          disabled={locked}
          onPress={() => {
            setError("");
            if (stage > 0) setStage(stage - 1);
            else onCancel?.();
          }}
        />
      )}
    </View>
  );
}
