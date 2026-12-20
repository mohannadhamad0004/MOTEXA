import {assertedMatches,type EvidenceClause} from './evidence-language.js';

export function normalizeDashboardAbbreviations(message:string) {
  return message.replace(/\b(?:a\s*\.\s*b\s*\.\s*s|a\s+b\s+s)\b(?:\.(?=\s+(?:warn|lamp|light|indicator|and|مع)))?/giu,'ABS');
}

const warningPatterns={
  oil:/\b(?:low (?:engine )?oil pressure|oil pressure (?:(?:warning )?(?:lamps?|lights?|indicators?)|warning|message|alert|is low)|red oil (?:warning|light)|(?:warning|light|indicator|message) (?:for|of) (?:low )?oil pressure)\b|(?:انخفاض ضغط الزيت|ضغط الزيت منخفض|(?:اضاء|ظهر|ضو|ضوء|اشاره|لمبه|تحذير|علامه|رساله) (?:انخفاض )?ضغط الزيت|(?:ضو|لمبه|اشاره) الزيت (?:الاحمر|الحمرا|الحمراء)|(?:ال)?(?:لمب[هة]|مب[هة]|ضو[ءه]?|اشار[هة]|تحذير) (?:الاحمر|الحمرا|الحمراء) (?:ل|لـ|لـ )?ضغط الزيت)/u,
  abs:/\babs (?:warnings?|lamps?|indicators?|lights?|and)\b|\b(?:warning|lamp|indicator|light) (?:for )?abs\b|(?:اي بي اس|ايه بي اس|مانع انغلاق المكابح|قفل العجلات)(?=\s|$)|\babs(?=\s+(?:مع|و|ضو|لمبه|(?:(?:كمان|ايضا)\s+)?(?:مضوي|منور|شغال)))/u,
  redBrake:/\b(?:red (?:brake(?: system)?|braking) (?:warnings?|lamps?|lights?|indicators?)|brake system (?:warnings?|lamps?|lights?|indicators?)|brake warning (?:lights?|lamps?|indicators?))\b|(?:لمبه|ضو|ضوء|تنبيه|تحذير|اشاره) (?:نظام )?(?:الفرامل|المكابح|البريك) (?:الاحمر|الحمرا|الحمراء)|(?:تحذير|خلل) نظام (?:الفرامل|المكابح)/u,
  charging:/\b(?:(?:12 volt |low voltage )?(?:charging|charging system|battery charging) (?:system )?(?:fault|warning|alert|lamp|light|indicator)|battery (?:warning light|warning indicator|light|symbol))\b|(?:خلل نظام الشحن|(?:ضو|ضوء|لمبه|تحذير|اشاره) (?:نظام الشحن|الشحن|البطاريه))/u,
  heat:/\b(?:red (?:engine |coolant )?(?:temperature|overheat(?:ing)?) (?:warning|light|lamp|indicator)|(?:coolant|engine) (?:temperature|overheating) (?:warning|light) (?:is |turned )?red)\b|(?:ضو|لمبه|اشاره|تحذير) (?:حراره|سخونه) (?:المحرك )?(?:الاحمر|الحمرا|الحمراء)/u,
} as const;
type Warning=keyof typeof warningPatterns;
type Mention={kind:Warning;clause:EvidenceClause;checking:boolean};

const driving=/\b(?:while (?:i am |we are |i was )?driving|while moving|in motion|on the road|as i (?:drive|drove))\b|(?:وانا (?:بسوق|ماشي|سايق)|اثناء (?:القياده|السير)|والمركبه تسير|خلال القياده)/u;
const engineRunning=/\b(?:with the (?:engine|motor) running|(?:engine|motor) (?:is |was )?(?:running|idling)|after (?:the )?start(?:\s?up|ing the engine) .{0,26}(?:stays|still|remains)|(?:stays?|remains?|still) (?:on|lit|illuminated) after (?:the )?start(?:\s?up|ing))\b|(?:و)?(?:المحرك|الموتور|الماتور) (?:دائر|شغال|يعمل)|بعد التشغيل.{0,25}(?:ضلت|بقيت|ما طفت)/u;
const startup=/\b(?:self\s?(?:test|check)|bulb check|ignition check|ignition (?:is |was )?(?:on|switched on)|(?:switch|switched|turn|turned) (?:the )?ignition on|at (?:ignition|start\s?up)|before (?:the )?(?:engine starts?|start(?:\s?up|ing the engine)))\b|(?:فحص (?:ذاتي|التشغيل|اللمبات)|فتح السويتش|فتح الكونتاكت|قبل تشغيل المحرك|اول (?:ما افتح السويتش|ما افتح الكونتاكت))/u;
const remained=/\b(?:stayed|stays?|still|remained?|keeps?|persist(?:s|ed)?|doesn.t go out)\b|(?:ضلت|ظل|بقيت|ما طفت|لساتها|ما زال)/u;
const warningNotActive=/^\s*(?:(?:lights?|lamps?|indicators?)\s+)?(?:(?:is|are|was|were)\s+)?(?:not (?:on|lit|illuminated|displayed|active)|off\b|never (?:lit|came on)|(?:(?:did|does|do|has|have) not|didn.t|doesn.t|don.t|hasn.t|haven.t) (?:come on|light up|illuminate|appear|turn on)|(?:stays?|stayed|remains?|went|goes?|turned) (?:out|off)\b)|^\s*(?:(?:ما|مش|مو) (?:ضوت|بتضوي|مضويه|مضاءه|شغاله|منوره|طلعت|ظهرت)|(?:طفت|غير مضاءه|لم تضئ))/u;
const onlyQuestion=/^(?:if|what (?:does|is|would)|why would|what if|what happens if|is it (?:dangerous|normal) if)\b|^(?:ما معنى|شو يعني|ايش يعني|ماذا لو|لو|ماذا يعني)(?=\s)/u;
const referent=/\b(?:same (?:lamp|warning|indicator|light)|it|they|both)\b|(?:نفس (?:اللمبه|الاشاره|التحذير|الضو)|الاثنين|الثنتين|هي نفسها)/u;
const concurrent=/\b(?:too|also|both|alongside|together|at the same time|still)\b|(?:كمان|ايضا|الثنتين|بنفس الوقت|مع بعض|لسه)/u;
const transient=/\b(?:occasionally|sometimes|intermittent\w*|comes? and goes?|goes? (?:out|off)|went (?:out|off)|turned off|disappear\w*|briefly)\b|(?:احيانا|مرات|متقطع|بتطفي|انطف|طفت|اختف\p{L}*|لفتره قصيره)/u;
const parkingReleased=/\b(?:parking brake|handbrake) (?:is |was |fully )?(?:off|released|down)\b|(?:الهاند ?بريك (?:نازل|محلول)|فرامل اليد محرره|فرامل التوقف محرره)/u;
const parkingOnly=/\b(?:parking brake|handbrake) (?:is |was )?(?:on|set|engaged|applied)\b|(?:الهاند ?بريك مرفوع|فرامل اليد مشدوده)/u;

export function dashboardHazards(rawClauses:readonly EvidenceClause[]){
  const clauses=rawClauses.map(clause=>({...clause,normalized:clause.normalized.replace(/[-\u2010-\u2015]+/gu,' ').replace(/\s+/gu,' ').trim()}));
  const mentions:Mention[]=[];
  for(const [index,clause] of clauses.entries()){
    const value=clause.normalized;
    if(clause.hypothetical||onlyQuestion.test(value))continue;
    const prior=clauses[index-1];
    const checking=(startup.test(value)||prior?.message===clause.message&&prior.sentence===clause.sentence-1&&
      startup.test(prior.normalized)&&!engineRunning.test(prior.normalized))&&
      !driving.test(value)&&!engineRunning.test(value);
    for(const [kind,pattern] of Object.entries(warningPatterns) as [Warning,RegExp][]){
      if(assertedMatches(clause,pattern).some(match=>!warningNotActive.test(value.slice(match.index+match[0].length)))){
        mentions.push({kind,clause,checking});
      }
    }
  }
  const close=(a:EvidenceClause,b:EvidenceClause)=>a.message===b.message&&Math.abs(a.sentence-b.sentence)<=1;
  const resumed=(mention:Mention)=>clauses.some(next=>next.message>=mention.clause.message&&
    next.message<=mention.clause.message+1&&next.sentence>=mention.clause.sentence&&next.sentence<=mention.clause.sentence+1&&
    !next.hypothetical&&referent.test(next.normalized)&&remained.test(next.normalized)&&
    (engineRunning.test(next.normalized)||driving.test(next.normalized)));
  const active=mentions.filter(mention=>!mention.checking||resumed(mention));
  const atSpeed=(mention:Mention)=>clauses.some(clause=>close(clause,mention.clause)&&!clause.hypothetical&&
    assertedMatches(clause,driving).length>0);
  const released=(mention:Mention)=>clauses.some(clause=>close(clause,mention.clause)&&!clause.hypothetical&&
    assertedMatches(clause,parkingReleased).length>0);
  const brakes=active.filter(mention=>mention.kind==='redBrake'&&
    (!parkingOnly.test(mention.clause.normalized)||released(mention)));
  const combined=brakes.some(brake=>active.some(abs=>abs.kind==='abs'&&
    (close(abs.clause,brake.clause)||Math.abs(abs.clause.message-brake.clause.message)===1&&
      Math.abs(abs.clause.sentence-brake.clause.sentence)===1&&
      concurrent.test((abs.clause.message>brake.clause.message?abs:brake).clause.normalized))));
  return {
    oil:active.some(mention=>mention.kind==='oil'),
    redBrake:brakes.some(brake=>atSpeed(brake)||released(brake)),
    combined,
    charging:active.some(mention=>mention.kind==='charging'&&atSpeed(mention)&&!transient.test(mention.clause.normalized)&&
      !clauses.some(clause=>close(clause,mention.clause)&&clause.sentence>=mention.clause.sentence&&
        referent.test(clause.normalized)&&transient.test(clause.normalized))),
    heat:active.some(mention=>mention.kind==='heat'),
  };
}

export type DashboardHazards=ReturnType<typeof dashboardHazards>;
