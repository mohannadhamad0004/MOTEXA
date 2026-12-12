// Bilingual retrieval vocabulary. It is used for matching reported observations, not diagnosis.
export const cues = {
  crankNoStart: /cranks?.{0,40}(?:no start|not start|won't (?:start|fire)|without starting)|crank.?no.?start|(?:(?:المارش|السلف|محرك التشغيل|المحرك) يدور|يدور (?:المارش|السلف|محرك التشغيل|المحرك)).{0,37}(?:لا (?:يشتغل|يعمل|يبدا)|ما بشتغل|دون تشغيل|دون ان يعمل)/u,
  normalCrank: /(?:crank\w*|turns? over).{0,18}(?:normally|normal speed)|(?:normal|strong) crank|(?:المارش|السلف|المحرك) يدور.{0,18}(?:طبيعي|عادي)/u,
  noFiring: /(?:doesn't|does not|did not|won't|fails to) (?:start|fire)|(?:المحرك|السياره) (?:لا يعمل|لا يشتغل|لا تشتغل|ما بشتغل)/u,
  slowCrank: /slow(?:ly| speed)? crank|crank\w* slow\w*|يدور ببطء|دوران بطيء/u,
  noCrank: /no.?crank|(?:does not|won't|doesn't) (?:crank|turn over)|لا يدور|ما بدور/u,
  extendedCrank: /extended crank|long crank|(?:cranks?|turns over) for (?:a long|several)|يدور لفتره طويله|يطول دوران/u,
  hotRestart: /hot (?:restart|start|engine)|warm (?:restart|start|engine)|heat soak|(?:restart|start).{0,24}(?:when hot|after warming)|(?:المحرك|السياره) ساخن|تكون ساخنه|بعد ان يسخن|وهو ساخن|اعاده تشغيل.{0,20}ساخن/u,
  coldRecovery: /(?:starts?|restarts?|works?) (?:after cool\w*|when cold|once it cools)|(?:يشتغل|يعمل|يبدا).{0,24}(?:بعد ان [يت]برد|عندما [يت]برد|عندما يكون باردا)|بعد ان [يت]برد.{0,20}(?:يشتغل|يعمل)/u,
  zeroRpm: /(?:zero|0) ?rpm|no (?:engine speed|rpm) (?:reading|signal)|قراءه.{0,15}(?:صفر|0).{0,12}(?:دوره|rpm)|سرعه المحرك.{0,12}صفر/u,
  rpmPresent: /(?:rpm|engine speed) (?:(?:is|was) )?(?:present|visible|registered)|ظهرت قراءه سرعه المحرك/u,
  fuelPressure: /fuel pressure|ضغط الوقود|ضغط البنزين/u,
  fuelPressureNormal: /fuel pressure (?:was|is|stayed) (?:normal|within spec)|ضغط (?:الوقود|البنزين).{0,10}طبيعي/u,
  fuelOdor: /(?:fuel|gasoline|petrol) (?:odor|smell)|smell of (?:fuel|gasoline|petrol)|رائحه (?:الوقود|البنزين)/u,
  roughIdle: /rough idle|shakes? at idle|vibrat\w* at idle|rough running|رجفه.{0,20}الخمول|اهتزاز.{0,20}الخمول|خمول غير منتظم|(?:الماتور|الموتور|المحرك) (?:برج|بيهتز|بتهز).{0,22}(?:واقف|سلانسيه|عالواقف)|السياره (?:بترج|بتهز).{0,24}(?:وهي شغاله|عالسلانسيه)/u,
  misfire: /misfire|تقطيع.{0,12}المحرك|اختلال احتراق/u,
  coilUnchanged: /(?:swapped|moved) (?:the )?coils?.{0,90}(?:same cylinder|stayed|did not move)|نقل.{0,25}(?:الكويل|ملف الاشتعال).{0,55}(?:بقي|ظل).{0,18}(?:الرمز|الاسطوانه)/u,
  overheating: /overheat\w*|temperature (?:gauge )?.{0,15}(?:rises|climbs|red)|ارتفاع حراره المحرك|تسخن السياره|حراره المحرك ترتفع/u,
  trafficHeat: /(?:at idle|in traffic|when stationary)|في الزحام|اثناء الوقوف|عند الخمول/u,
  fanInactive: /fan (?:does not|didn't|never|won't) (?:run|turn|come on|start)|(?:المروحه|مروحه التبريد) (?:لا تعمل|لا تدور|لم تعمل)/u,
  warmsSlowly: /takes.{0,16}(?:warm up|reach temperature)|running cold|runs cold|not reaching operating temperature|engine (?:is )?slow to warm|المحرك.{0,15}(?:يبقي باردا|بارد|لا يسخن)|يتاخر.{0,10}ارتفاع الحراره/u,
  normalCabinHeat: /(?:cabin heat|heater) (?:is |was )?(?:normal|fine)|تدفئه المقصوره (?:طبيعيه|تعمل جيدا)/u,
  weakCabinHeat: /(?:no|poor|weak) (?:cabin )?heat|heater.{0,12}(?:cold|weak)|لا توجد تدفئه|تدفئه.{0,18}ضعيفه/u,
  brakeVibration: /(?:vibrat\w*|shak\w*|pulsat\w*|judder).{0,38}(?:when braking|while braking|under braking|brakes are applied)|brake (?:pedal )?(?:judder|pulsat\w*)|(?:المقود|دواسه الفرامل).{0,22}(?:يهتز|تهتز|ينبض|تنبض).{0,24}(?:الفرامل|الفرمله)|اهتزاز عند الفرمله/u,
  noBrakeVibration: /no (?:vibration|shake|pulsation) (?:when|under|while) braking|لا يوجد اهتزاز عند الفرمله/u,
  roadVibration: /(?:vibrat\w*|shak\w*).{0,30}(?:road speed|highway|\d+\s*(?:mph|km))|اهتزاز.{0,30}(?:كم\/س|سرعه)|يهتز.{0,35}(?:كم\/س|سرعه)/u,
  newTyres: /(?:after|since) (?:changing|replacing|fitting|installing) (?:the )?t(?:y|i)res|بعد تغيير الاطارات/u,
  bounce: /(?:keeps? bouncing|bounces? repeatedly|bouncing after a bump)|ترتد.{0,18}(?:مرارا|بعد المطبات)|اهتزاز.{0,15}بعد المطب/u,
  cupping: /cupped t(?:y|i)re|t(?:y|i)re cupping|scalloped wear|تاكل متعرج.{0,15}الاطارات/u,
  heavySteering: /(?:steering.{0,17}(?:heavy|stiff|hard)|increased steering effort|loss of power steering assist)|ثقل (?:المقود|التوجيه)|المقود.{0,12}ثقيل/u,
  steeringWarning: /(?:steering|eps) (?:warning|light)|تحذير التوجيه|لمبه المقود/u,
  chargingWarning: /(?:battery|charging) (?:warning|light|indicator).{0,30}(?:running|driving|on)|(?:battery light|charging warning)|لمبه (?:البطاريه|الشحن)|تحذير الشحن/u,
  flatBattery: /flat battery|battery keeps going flat|battery drains|dead battery|البطاريه تفرغ|بطاريه فارغه/u,
  delayedGear: /delayed engagement|delay.{0,22}(?:reverse|drive|into gear)|(?:drive|reverse).{0,20}takes time|تاخر.{0,28}(?:التعشيق|ناقل الحركه|الرجوع|الامامي)/u,
  afterParking: /overnight|after (?:sitting|parking).{0,15}hours|طوال الليل|بعد الوقوف لساعات|بعد مبيت/u,
  ignitionFault: /misfir\w*.{0,20}(?:under load|accelerat)|تقطيع.{0,12}(?:الدعسه|الحمل)/u,
  fuelStarve: /(?:loss|lack) of power (?:on acceleration|under load)|ضعف العزم عند التسارع/u,
  boostLoss: /(?:low|insufficient) boost|ضغط الشحن منخفض/u,
  weakAc: /(?:a\/?c|air condition\w*).{0,25}(?:blows? warm|does not cool|not cooling)|المكيف.{0,18}(?:لا يبرد|هواء دافئ)/u,
  weakAirflow: /(?:almost no|very little) air.{0,22}vents|(?:weak|low|reduced) airflow|(?:weak|little) air.{0,12}vents|ضعف تدفق الهواء/u,
  absLamp: /\babs\b.{0,18}(?:warning|light)|لمبه.{0,8}(?:abs|اي بي اس)/u,
  coldDiesel: /(?:diesel.{0,20}(?:cold start|hard to start cold))|صعوبه تشغيل الديزل وهو بارد/u,
  coolantReading: /(?:coolant temperature|temperature gauge).{0,20}(?:erratic|jump\w*)|قراءه حراره سائل التبريد متذبذبه/u,
  brakeNoise: /(?:grind\w*|scrap\w*).{0,18}(?:while|when) braking|صوت احتكاك عند الفرمله/u,
  gearDisplay: /wrong (?:selector|gear) (?:display|indicator)|عرض وضع ناقل خاطئ/u,
  fastEngagement: /engages (?:immediately|normally)|التعشيق فوري/u,
} as const;
export type Cue = keyof typeof cues;

export function normalizeSignal(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'")
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0)-0x660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0)-0x6f0));
}
