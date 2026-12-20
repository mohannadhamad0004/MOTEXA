import {assertionAt,evidenceClauses,type Assertion,type EvidenceClause} from './evidence-language.js';
import type {Cue} from './knowledge-cues.js';

export const vehicleVibration=/\b(?:puls\w*|flutter\w*|throb\w*|tremors?|trembl\w*|kick(?:s|ing)? back|shak\w*|shiver\w*|vibrat\w*|judder\w*|shudder\w*)\b|(?<!\p{L})(?:نبض\p{L}*|ينبض|تنبض|بنبض|بتنبض|بتدق|يدق|ارتعاش|يرتعش|ترتعش|(?:ب(?:ال)?|ال)?رجف[هة]|رج[هة]|اهتزاز|بيتهز|بيرج|برج|اهتز|(?:ب[يت]?)?هتز|بتهتز|بتتهز|يهتز|يهز|بهز|بتهز|بتترجرج|ترتعش|ترتج|ترتجف|بترج|بيهز|بيهتز)(?!\p{L})/u;

// Language forms map to a shared concept before any diagnostic relationship is evaluated.
const forms = {
  thermalReading:/\b(?:coolant|temperature|thermometer|heat (?:gauge|needle)|(?:gauge|needle) for (?:coolant|temperature)|temp (?:gauge|needle))\b|(?:عداد|مؤشر|قراء[هة]) (?:ال)?(?:حرار[هة]|سخون[هة])|حرار[هة] (?:الماتور|الموتور|المحرك|السيار[هة])|(?:ابر[هة]|مؤشر) (?:ال)?(?:الحرار[هة]|السخون[هة])|سائل التبريد/u,
  rising:/\b(?:ris(?:e|es|ing)|grow(?:s|ing)? (?:hotter|warmer)|(?:creep|drift)(?:s|ing)? (?:up(?:ward)?|higher|above)|moves? (?:up|higher)|edg(?:e|es|ing) (?:up|higher)|go(?:es)? (?:higher|up)|gets? (?:hotter|warmer)|increas\w*|climb\w*)\b|(?:بتعل[اىي]|بعلى|بترتفع|ترتفع|يرتفع|بترتفع|بتزيد|بيزيد|يزيد|بتسخن|بسخن|بتحمى|بيحمى|يزداد|تزداد|بيطلع|بطلع|بتطلع|يصعد|تصعد|بتزحف (?:لفوق|لاعلي))/u,
  lowSpeed:/\b(?:queu\w*|idling|idles?|standstill|stationary|stopped|crawling|inch(?:es|ing)? (?:toward|along|forward)|bumper to bumper|(?:in|at|through) (?:slow |heavy )?traffic|waiting (?:at|for|in)|at a (?:light|signal))\b|(?:زحم[هة]|ازم[هة]|الدور|عالدور|بالدور|صافف|صاف ع|ن?مشي خطوه خطوه|بنتظر|منتظر[هة]?|انتظار|واق[فف][هة]?|عالواقف|عند الوقوف|ساكن[هة]?|الخمول|عالسلا?نسيه|عالاشار[هة]|عند الاشار[هة])/u,
  moving:/\b(?:moving|underway|rolling|on the move|open roads?|cruising|highway|freeway|motorway|road speed|pick(?:s|ing)? up (?:pace|speed)|mov(?:e|es|ing) off|pul(?:l|ls|led|ling) away)\b|(?:بس امشي|لما امشي|بمشي|يمشي|تمشي|السير|ماشي[هة]?|الحرك[هة]|تتحرك|بتتحرك|الطريق السريع|انفتح الطريق|يفتح الطريق|يفك السير|فك السير|عالسرع[هة])/u,
  speed:/\b(?:steady speed|highway|freeway|motorway|at (?:speed|\d{2,3})|\d{2,3}\s*(?:km\s*\/\s*h|kmh|mph|miles per hour|kilomet(?:er|re)s per hour))\b|(?:عالثمانين|عالستين|عالمئ[هة]|عالسرع[هة]|سرع[هة] ثابت[هة]|(?:عال|ال)?طريق (?:ال)?سريع|علي (?:سرع[هة] )?\d{2,3})/u,
  recovery:/\b(?:return\w* to (?:normal|usual)|(?:goes|went|falls?|drops?|comes?)(?: right)? back(?: (?:down|to (?:normal|usual)))?|reads? normally|settles?|cools? off|eas(?:es|ed|ing) (?:back )?down|back to (?:normal|usual)|(?:drops?|cools?) (?:once|after|when|as|at|while)|disappear\w*|vanish\w*|fades?)\b|(?:بترجع|بيرجع|برجع|يرجع|ترجع|يعود|تعود).{0,30}(?:طبيعي|المعتاد|العادي|قراءته|محل[هه]|مكان[هه])|(?:بتنزل|بنزل|يهبط|تنخفض|يبرد|تبرد|بتروح|بروح|تختفي|بتختفي|بختفي|بتهدا|بتعود لطبيعتها)/u,
  battery:/\b(?:battery|accumulator)\b|بطاري[هة]/u,
  discharged:/\b(?:dead|flat|empty|discharg\w*|drain\w*|no charge|without charge|(?:won't|will not|doesn't) hold (?:a |its )?charge|(?:lost|loses?) (?:its )?charge)\b|(?:فارغ[هة]|فاضي[هة]|بتفض[اي]|تفرغ|ميت[هة]|نفد شحنها|دون شحن|بلا شحن|بطل فيها شحن)/u,
  parked:/\b(?:park(?:ed|ing)|overnight|(?:sat|sitting) unused|in (?:my|the|our) driveway|sits?|sitting|left standing|unused|(?:weekend|days?|nights?) without use)\b|(?:مصفوف[هة]|مركون[هة]|راكن[هة]?|متوقف[هة]|بدون استعمال|دون استعمال|تركتها|ضلت واقف[هة]|طول الليل|طول ليله|قدام الدار|بعد الوقوف)/u,
  brakes:/\b(?:brak(?:e|es|ing)|decelerating|(?:slow(?:ing)?|stopp?ing) down|brake pedal)\b|(?:ال)?(?:بريك|بريكات|المكابح|الفرامل|الفرمله|فرمله|التباطؤ)|(?:بدعس|اكبس|بكبس|دعس).{0,8}(?:بريك|فرامل)/u,
  brakingAction:/\b(?:braking|decelerating|(?:slow(?:ing)?|stopp?ing) down|brake pedal|foot on (?:the )?brake|(?:push\w*|lean\w* on) (?:the |my )?(?:brakes?|pedal)|(?:us(?:e|es|ed|ing)|press\w*|appl(?:y|ies|ied|ying)|squeez\w*) (?:the |my )?brakes?)\b|الفرمله|فرمله|التباطؤ|(?:اخفف|اخفض|اخف) السرع[هة]|(?:عند|مع|اثناء) الكبح|(?:باستعمال|بستعمال|باستخدام|بضغط) (?:ال)?(?:مكابح|فرامل|بريك)|(?:بدعس|ادعس|دعست|اكبس|بكبس|كبست|(?:ب|ا)?ضغط|ضغطت|دعس).{0,14}(?:بريك|فرامل|مكابح|دواس[هة])/u,
  pedal:/\b(?:pedal|foot on the brake)\b|دواس[هة]|بدال/u,
  press:/\b(?:press\w*|squeez\w*|apply\w*|application|pressure on)\b|ضغط|اضغط|دعس|ادعس|بدعس|بكبس|لكبس|اكبس/u,
  released:/\b(?:released?|off (?:the )?pedal|foot off (?:the )?brake|coasting|freewheel\w*|without (?:braking|(?:using|touching|pressing|applying) (?:the |my )?brakes?)|lift(?:ing)? (?:my |the )?foot|let(?:ting)? up|tak(?:e|ing) (?:my |the )?foot off)\b|رفع القدم|(?:ارفع|رفع|بشيل|اشيل) (?:رجلي|اجري)|تحرير الدواس[هة]|ترك الدواس[هة]|(?:عند|بعد) تركها|بشيل اجري|اشيل رجلي|برفع اجري|شلت اجري|(?:من دون|دون|بدون|من غير) (?:(?:لمس|استخدام|استعمال|ضغط|دعس|الضغط علي) )?(?:الكبح|كبح|(?:ال)?(?:فرمل[هة]|فرامل|مكابح|بريك))|(?:مش|مو|ما) (?:كابس|دايس|داعس|لامس|اكبس|ادعس) (?:علي )?(?:ال)?(?:بريك|فرامل|مكابح)/u,
  vibration:vehicleVibration,
  frictionSound:/\b(?:scrap\w*|grind\w*|squeal\w*|squeak\w*)\b|صرير|صوت حك|صوت احتكاك|صفير/u,
  reverseOrDrive:/\b(?:reverse|forward gear|drive gear|shift(?:ing)? into drive|selector|shifter|engag\w*|shift(?:ed|ing)? (?:into|from))\b|(?:وضع الرجوع|وضع السير|غيار الرجوع|الغيار الخلفي|(?:الوضع )?المحايد.{0,24}(?:الرجوع|الخلف)|ناقل الحرك[هة]|الريوس|للريوس|القير|التعشيق|يتعشق|بتعشق|التعشيقه)/u,
  delayed:/\b(?:delay\w*|pause\w*|takes? (?:a moment|a while|.+?seconds?)|wait\w*|lag\w*)\b|(?:تاخر|يتاخر|بتاخر|يمر وقت|يمضي وقت|تاخذ وقت|تستغرق|بستنى|انتظر|ما بمسك دغري)/u,
  climate:/\b(?:air condition(?:ing|er)|a\/?c|climate (?:control|dial)|(?:coolest|coldest) (?:setting|position)|all the way cold)\b|المكيف|التكييف|الكونديشن|ضبط.{0,9}ابرد/u,
  outlet:/\b(?:airflow|air flow|vents?|air stream|outlets?|blower)\b|فتحات|تدفق الهوا[ءه]?|هوا[ءه]?|المنفاخ|مروح[هة]/u,
  warmAir:/\b(?:warm(?:er)?|lukewarm|tepid|room[\s-]+temperature|not cold|no cold air)\b|دافئ|دافي|فاتر|سخن|حراره الغرف[هة]|مش بارد|لا يبرد|ما ببر[دد]/u,
  reduced:/\b(?:barely|weak|little|hardly|faint|(?:only )?a trickle|low flow|reduced)\b|ضعيف|خفيف|قليل|بالكاد|بالعافيه|ضعف/u,
  ignition:/\b(?:crank\w*|turn\w* over|starter motor|starter|spins? (?:the motor|the engine)|spin(?:s|ning)? over|turns? the engine)\b|السلف|المارش|تدوير|دوران المحرك/u,
  noFire:/\b(?:without (?:firing|catching|starting)|(?:won't|wont|never|doesn't|does not|will not|cannot) (?:fire|catch|start))\b|(?:ما (?:بشتغل|بيشتغل|بيمسك|مش ماسك|بيلقط|بتشتغل)|مش ماسك|دون (?:ان )?(?:يشتغل|يبدا|يعمل)|لا (?:يشتغل|يبدا|يعمل)|ما (?:بتقوم|بقوم|بتلقط|بلقط|بمسك))/u,
  slow:/\b(?:slow(?:ly)?|barely|sluggish(?:ly)?|struggl\w* to turn)\b|ببطء|بالعافيه|بالراحه|ثقيل|لفه بطيئ[هة]/u,
  hot:/\b(?:hot (?:engine|motor)|engine (?:is|was) hot|heat soak|still hot|shut off hot|while hot|hot soak|warm restart)\b|وهي (?:حامي[هة]|سخن[هة])|وهو (?:حامي|سخن)|المحرك (?:ساخن|سخن)|بعد ما (?:حميت|سخنت)/u,
  cold:/\b(?:cold start|first start|overnight cold|cold engine|frost|when cold)\b|عالمحرك البارد|وهو بارد|عالبارد|اول تشغيل|الصبح|بارد[هة]/u,
  restart:/\b(?:restart\w*|start(?:ing)? again|after (?:a |the )?(?:short |warm )?stop)\b|اعاد[هة] تشغيل|ارجع اشغل|بعد ما اوقف|لما اطفي|بعد ما اطفي/u,
  engine:/\b(?:engine|motor)\b|المحرك|الموتور|الماتور/u,
  hesitation:/\b(?:hesitat\w*|jerk\w*|stutter\w*|stumble\w*|misfir\w*)\b|تقطيع|يتقطع|بتقطع|ينتفض|بنتع|بتنتع|تردد/u,
  damp:/\b(?:damp|humid\w*|wet weather|wet mornings?|after (?:the )?rain|rainy|night of rain|moisture)\b|رطوب[هة]|رطب[هة]?|بعد المطر|وقت المطر|مع المطر|ليل[هة] مطر/u,
  load:/\b(?:accelerat\w*|under load|uphill|(?:climb\w*|on) (?:an? |the )?(?:hill|incline))\b|التسارع|تحت الحمل|المرتفعات|المرتفع|صعود|(?:طالع|اطلع|بطلع) طلع[هة]|الطلع[هة]|لما ادعس|مع الدعس/u,
  powerLoss:/\b(?:los(?:es?|ing|t) (?:its )?power|loss of (?:power|pull)|power (?:drops?|fades?)|(?:won't|cannot) pull|(?:has|have) no pull|struggl\w* to pull)\b|(?:فقدان|ب?[يت]?فقد) (?:ال)?عزم(?:ها|ه)?|ضعف عزم|بضعف العزم|ما بتسحب|ما بتسحبش|ما فيها عزم/u,
  absSystem:/\babs\b|اي بي اس|مانع انغلاق (?:الفرامل|المكابح)/u,
  steeringWheel:/\b(?:steering(?: wheel| column)?|turning the wheel)\b|(?:المقود|الدركسيون|التوجيه|الطاره|عجل[هة] القياد[هة])/u,
  steeringEffort:/\b(?:stiff(?:er)?|heav(?:y|ier)|hard(?:er)? to turn|(?:more|extra) (?:force|effort))\b|(?:تقيل|ثقيل|اثقل|قاس[يي]|اصعب|جهد (?:اكبر|اكثر)|قوه اضافي[هة])/u,
  indicatorOn:/\b(?:came on|comes on|stays? lit|stayed lit|kept glowing|illuminat\w*|lit up|still lit|remains? on)\b|بقي مضاء|بقيت مضاء[هة]|ظل[ت]? منور[هة]?|اضاء[ت]?|ضوت|مولع[هة]?|مضيء[هة]?/u,
  alternator:/\b(?:charging|alternator|battery (?:light|lamp|symbol|icon))\b|(?:شحن|الشحن|دينمو|الدينمو|شكلها بطاري[هة]|رمز البطاري[هة]|لمب[هة] البطاري[هة])/u,
  lit:/\b(?:warning|lamp|light|symbol|icon|indicator|lit|illuminat\w*|came on|comes on)\b|(?:لمب[هة]|اشار[هة]|تحذير|علام[هة]|منور[هة]|مضوي[هة]|بتضوي|ضوت|ولعت|ظهرت)/u,
} as const;

type Concept = keyof typeof forms;
export type OperatingCondition = 'idle'|'speed'|'parked'|'braking'|'coasting'|'hot'|'cold'|'airConditioning'|'acceleration'|'damp';
const conditions: ReadonlyArray<readonly [OperatingCondition,readonly Concept[]]> = [
  ['idle',['lowSpeed']],['speed',['moving','speed']],['parked',['parked']],
  ['braking',['brakes']],['coasting',['released']],['hot',['hot']],['cold',['cold']],['airConditioning',['climate']],['acceleration',['load']],['damp',['damp']],
];
const compiled = Object.entries(forms).map(([kind,regex])=>[kind as Concept,new RegExp(regex.source,'gu')] as const);
type Mention={concept:Concept;start:number;end:number;assertion:Assertion};
type Frame={id:Cue;subject:readonly Concept[];event:readonly Concept[];requires?:Concept};
const frames:readonly Frame[]=[
  {id:'overheating',subject:['thermalReading'],event:['rising']},
  {id:'flatBattery',subject:['battery'],event:['discharged']},
  {id:'brakeVibration',subject:['brakingAction'],event:['vibration']},
  {id:'brakeVibration',subject:['pedal'],event:['vibration'],requires:'press'},
  {id:'brakeNoise',subject:['brakes'],event:['frictionSound']},
  {id:'roadVibration',subject:['speed'],event:['vibration']},
  {id:'delayedGear',subject:['reverseOrDrive'],event:['delayed']},
  {id:'weakAc',subject:['climate'],event:['warmAir']},
  {id:'weakAirflow',subject:['outlet'],event:['reduced']},
  {id:'crankNoStart',subject:['ignition'],event:['noFire']},
  {id:'slowCrank',subject:['ignition'],event:['slow']},
  {id:'hotRestart',subject:['restart'],event:['hot']},
  {id:'ignitionMoisture',subject:['damp'],event:['hesitation'],requires:'engine'},
  {id:'fuelStarve',subject:['load'],event:['powerLoss']},
  {id:'absLamp',subject:['absSystem'],event:['indicatorOn']},
  {id:'chargingWarning',subject:['alternator'],event:['lit']},
  {id:'heavySteering',subject:['steeringWheel'],event:['steeringEffort']},
];
const topicOnly=/^(?:what does|what is the difference|please explain|explain the difference|(?:شو|ايش|ما) الفرق بين|(?:اشرح|وضح) الفرق بين|ماذا يعني|شو يعني)\b/u;
const hasNarratedState=/\b(?:my|our|noticed|happened|came on|rises|stays lit|keeps|i saw|i feel)\b|سيارتي|لاحظت|عندي|صارت|ضوت|ولعت/u;

function concepts(clause:EvidenceClause){
  return compiled.flatMap(([concept,regex])=>Array.from(clause.normalized.matchAll(regex), match=>({
    concept,start:match.index,end:match.index+match[0].length,
    assertion:assertionAt(clause,match.index,match[0].length,concept==='noFire'||concept==='released'||concept==='powerLoss'||concept==='discharged'&&/\b(?:no charge|without charge|will not|won't|doesn't)\b/u.test(match[0])),
  })));
}

function operatingConditions(matches:readonly Mention[]){
  return conditions.flatMap(([id,options])=>matches.some(mention=>mention.assertion==='PRESENT'&&options.includes(mention.concept))?[id]:[]);
}

/** Parse only diagnostic observations. Safety uses its independent clause evaluator. */
export function interpretSymptoms(clause:EvidenceClause){
  const mentions=concepts(clause);
  const observed=operatingConditions(mentions);
  const recovery=mentions.find(mention=>mention.concept==='recovery'&&mention.assertion==='PRESENT');
  const marker=recovery?Array.from(clause.normalized.slice(0,recovery.start)
    .matchAll(/\b(?:and then|then|but|once)\b|(?:و?بس|ثم|وبعدين|واول ما|اول ما)\s/gu)).at(-1):undefined;
  const releaseContrast=/\b(?:and|but) (?:(?:there (?:is|was) )?(?:none|no (?:shake|pulse|vibration)) (?:when|while)|(?:lifting|releasing|taking) (?:my |the )?(?:foot|pedal))\b|(?:ولا|وما) (?:اشعر|بحس) به عند تركها|(?:ولما|بس لما) (?:اشيل|ارفع) (?:رجلي|اجري)/u.exec(clause.normalized);
  const releaseFrom=Math.min(marker?.index??recovery?.start??clause.normalized.length,releaseContrast?.index??clause.normalized.length);
  const trigger=operatingConditions(mentions.filter(mention=>mention.end<=releaseFrom));
  const relieved=operatingConditions(mentions.filter(mention=>mention.start>=releaseFrom));
  // In "no pulse while coasting", denial scopes the pulse, not the act of coasting.
  if(releaseContrast&&!relieved.includes('coasting')&&forms.released.test(releaseContrast.input.slice(releaseContrast.index))){
    relieved.push('coasting');
  }
  const context={observed,trigger,relieved,releaseFrom,recovery:!!(recovery||releaseContrast)};
  if(topicOnly.test(clause.normalized)&&!hasNarratedState.test(clause.normalized)){
    return {...context,events:[],ventWarmth:false,coolingOutlet:false,contradictoryVentSubject:false};
  }
  const events=frames.flatMap(frame=>{
    const subjects=mentions.filter(mention=>frame.subject.includes(mention.concept));
    const changes=mentions.filter(mention=>frame.event.includes(mention.concept));
    if(frame.id==='brakeVibration'&&frame.subject.includes('brakingAction')&&mentions.some(mention=>mention.concept==='brakes')&&mentions.some(mention=>mention.concept==='press'&&mention.assertion==='PRESENT')){
      subjects.push(...mentions.filter(mention=>mention.concept==='brakes'));
    }
    if(frame.requires&&!mentions.some(mention=>mention.concept===frame.requires&&mention.assertion==='PRESENT'))return [];
    // A reported recovery does not establish a new active symptom at the relieving condition.
    const match=changes.find(change=>change.start<releaseFrom&&subjects.some(subject=>
      subject.start<releaseFrom&&Math.abs(subject.start-change.start)<=66&&
      (subject.assertion!=='ABSENT'||change.assertion==='ABSENT')));
    if(!match)return [];
    return [{id:frame.id,assertion:match.assertion}];
  });
  // A vent temperature can refer back to an explicitly selected cooling mode.
  const present=(concept:Concept)=>mentions.some(mention=>mention.concept===concept&&mention.assertion==='PRESENT');
  return {...context,events,ventWarmth:present('warmAir'),
    coolingOutlet:present('climate')&&present('outlet'),
    contradictoryVentSubject:/\b(?:heater|heated seats?|engine|outdoor|weather|defroster)\b|(?:التدفئه|الدفايه|المحرك|الطقس|برا السياره)/u.test(clause.normalized)};
}

export function linkedOperatingContext(value:string):OperatingCondition[]{
  const [clause,...rest]=evidenceClauses([value]);
  if(!clause||rest.length||clause.attribution==='OTHER_VEHICLE'||clause.hypothetical||clause.timing==='HISTORICAL')return [];
  const normalized=clause.normalized;
  const dependent=/^(?:only|especially|mostly|also|just|when|while|at|after|with|on)\b|^(?:بس|فقط|خصوصا|لما|وقت|عند|وهي|وهو|بعد|عال\S+)(?=\s|$)/u;
  if(!dependent.test(normalized)||/\b(?:code|warning|smoke|oil leak)\b|تحذير|دخان|تسرب/u.test(normalized))return [];
  const parsed=interpretSymptoms(clause);
  return parsed.events.length||parsed.recovery?[]:parsed.observed;
}


export function scopedResolution(clause:EvidenceClause,value:string):OperatingCondition[]{
  const denial=/\b(?:there (?:is|was) no|no (?:more|puls\w*|vibrat\w*|shak\w*|noise|judder\w*)|none|no longer|(?:goes|went) away|(?:is|was) absent|disappear\w*|vanish\w*|stops? (?:shaking|making|vibrating|pulsing)|(?:it|the (?:shake|vibration|pulsing|sound)) stops?)\b|(?:ولا|وما) (?:اشعر|بحس) (?:به|فيه)|(?:ما في|ما فيه|لا يوجد|لا تظهر|لا اشعر|بطلت|ما بترج|ما برجع)|(?:بتختفي|تختفي|بيختفي|يختفي|تزول|بتروح|بروح)/u;
  if(!denial.test(value)||/\b(?:maybe|not sure|possibly|probably)\b|(?:يمكن|مش متاكد|ربما|مش عارف)/u.test(value))return [];
  const qualifiers=value.split(/\b(?:when|while|once|as soon as|after)\s+|(?:^|\s)(?:لما|عند|اثناء|بعد|بمجرد)\s+/u);
  const scoped=[...new Set(qualifiers.flatMap(part=>operatingConditions(concepts({...clause,normalized:part}))))];
  return scoped.includes('coasting')?scoped.filter(condition=>condition!=='braking'):scoped;
}
